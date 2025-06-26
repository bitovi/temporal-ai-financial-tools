import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { OpenAIEmbeddings } from '@langchain/openai';
import { QdrantClient } from '@qdrant/js-client-rest';
import { NormalizedSECCompanyFiling } from './utils';
import { v4 as uuidv4 } from 'uuid';

const { OPENAI_API_KEY, QDRANT_URL } = process.env;

interface SECSubmission {
  filings: SECCompanyFilings;
}

interface SECCompanyFilings {
  recent: {
    accessionNumber: string[];
    filingDate: string[];
    reportDate: string[];
    acceptanceDateTime: string[];
    act: string[];
    form: string[];
    fileNumber: string[];
    filmNumber: string[];
    items: string[];
    size: number[];
    isXBRL: number[];
    isInlineXBRL: number[];
    primaryDocument: string[];
    primaryDocDescription: string[];
  };
}

interface CompanyTicker {
  cik_str: string;
  title: string;
  ticker: string;
}

export async function getCIKFromCompanyName(companyName: string): Promise<string | null> {
  try {
    // SEC company tickers JSON endpoint
    const response = await fetch('https://www.sec.gov/files/company_tickers.json', {
      headers: {
        'User-Agent': 'Bitovi fin-tools@bitovi.com',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch company tickers: ${response.statusText}`);
    }

    const data = await response.json();

    // Search for company by name (case insensitive)
    const companyEntry = Object.values(data as CompanyTicker[]).find((entry: any) =>
      entry.title.toLowerCase().includes(companyName.toLowerCase())
    );

    if (companyEntry) {
      // CIK needs to be padded to 10 digits with leading zeros
      return (companyEntry as any).cik_str.toString().padStart(10, '0');
    }

    return null;
  } catch (error) {
    console.error('Error fetching CIK:', error);
    return null;
  }
}

export async function fetchSECSubmissions(
  cik: string,
  year: number,
  formType: string
): Promise<NormalizedSECCompanyFiling[]> {
  try {
    const response = await fetch(`https://data.sec.gov/submissions/CIK${cik}.json`, {
      headers: {
        'User-Agent': 'Bitovi fin-tools@bitovi.com',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch filings: ${response.statusText}`);
    }

    const data = await response.json();
    const filings: SECCompanyFilings = (data as SECSubmission).filings;
    const normalizedSECCompanyFilings: NormalizedSECCompanyFiling[] = [];
    const recentFilings = filings.recent;

    for (let i = 0; i < recentFilings.form.length; i++) {
      if (
        recentFilings.form[i] === (formType ?? '10-K') &&
        new Date(recentFilings.filingDate[i]).getFullYear() === year
      ) {
        normalizedSECCompanyFilings.push({
          accessionNumber: recentFilings.accessionNumber[i],
          filingDate: recentFilings.filingDate[i],
          reportDate: recentFilings.reportDate[i],
          acceptanceDateTime: recentFilings.acceptanceDateTime[i],
          act: recentFilings.act[i],
          form: recentFilings.form[i],
          fileNumber: recentFilings.fileNumber[i],
          filmNumber: recentFilings.filmNumber[i],
          items: recentFilings.items[i],
          size: recentFilings.size[i],
          isXBRL: recentFilings.isXBRL[i],
          isInlineXBRL: recentFilings.isInlineXBRL[i],
          primaryDocument: recentFilings.primaryDocument[i],
          primaryDocDescription: recentFilings.primaryDocDescription[i],
        });
      }
    }

    return normalizedSECCompanyFilings;
  } catch (error) {
    console.error(`Error fetching ${formType} filings:`, error);
    return [];
  }
}

export async function fetchSECFilingDocument(
  cik: string,
  accessionNumber: string,
  primaryDocument: string
): Promise<string> {
  try {
    // Remove dashes from accession number for URL
    const accessionNumberNoDashes = accessionNumber.replace(/-/g, '');

    const url = `https://www.sec.gov/Archives/edgar/data/${cik}/${accessionNumberNoDashes}/${primaryDocument}`;

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Bitovi fin-tools@bitovi.com',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch SEC filing document: ${response.statusText}`);
    }

    const content = await response.text();

    // Extract text content from HTML/XBRL if needed
    // This is a basic extraction - you might want to use a proper HTML parser
    const textContent = content
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    return textContent;
  } catch (error) {
    console.error('Error fetching SEC filing document:', error);
    throw error;
  }
}

export async function splitText(
  text: string,
  chunkSize: number = 1000,
  chunkOverlap: number = 200
): Promise<string[]> {
  const textSplitter = new RecursiveCharacterTextSplitter({
    chunkSize,
    chunkOverlap,
  });
  const chunks = await textSplitter.createDocuments([text]);
  return chunks.map((chunk) => chunk.pageContent);
}

function createMemoizedEmbeddedAI(modelName: string = 'text-embedding-3-small') {
  let embeddingsInstance: OpenAIEmbeddings | null = null;
  return () => {
    if (!embeddingsInstance) {
      embeddingsInstance = new OpenAIEmbeddings({
        openAIApiKey: OPENAI_API_KEY,
        model: modelName,
      });
    }
    return embeddingsInstance;
  };
}
const getEmbeddedInstance = createMemoizedEmbeddedAI();

export async function fetchEmbedding(text: string): Promise<number[]> {
  const gptModel = getEmbeddedInstance();
  const response = await gptModel.embedQuery(text);
  return response;
}

// Initialize Qdrant client
const qdrantClient = new QdrantClient({
  url: QDRANT_URL,
});

// Initialize Qdrant collection if it doesn't exist
async function initializeQdrantCollection(collectionName: string): Promise<void> {
  try {
    // Check if collection exists
    const collections = await qdrantClient.getCollections();
    const collectionExists = collections.collections.some(
      (collection: any) => collection.name === collectionName
    );

    if (!collectionExists) {
      console.log(`Creating Qdrant collection: ${collectionName}`);
      await qdrantClient.createCollection(collectionName, {
        vectors: {
          size: 1536, // OpenAI embedding dimension
          distance: 'Cosine',
        },
      });
      console.log(`✅ Qdrant collection ${collectionName} created successfully`);
    } else {
      console.log(`✅ Qdrant collection ${collectionName} already exists`);
    }
  } catch (error) {
    console.error('Error initializing Qdrant collection:', error);
    throw new Error(`Failed to initialize Qdrant collection: ${(error as Error).message}`);
  }
}

export interface EmbeddingRecord {
  cik: string;
  company_name: string;
  year: number;
  document_type: string;
  accession_number: string;
  primary_document: string;
  embedding: number[];
  content: string;
}

// export async function insertEmbedding
export async function insertEmbedding(collectionName: string, e: EmbeddingRecord): Promise<void> {
  try {
    await initializeQdrantCollection(collectionName);

    const id = uuidv4();
    await qdrantClient.upsert(collectionName, {
      wait: true,
      points: [
        {
          id,
          vector: e.embedding,
          payload: {
            cik: e.cik,
            company_name: e.company_name,
            year: e.year,
            document_type: e.document_type,
            accession_number: e.accession_number,
            primary_document: e.primary_document,
            content: e.content,
          },
        },
      ],
    });

    console.log(`✅ Embedded document inserted: ${id}`);
  } catch (error) {
    console.error('Error inserting embedding:', error);
    throw new Error(`Failed to insert embedding: ${(error as Error).message}`);
  }
}

export async function getRelatedEmbeddings(
  collectionName: string,
  embedding: number[],
  years: number[],
  limit: number
): Promise<EmbeddingRecord[]> {
  try {
    await initializeQdrantCollection(collectionName);

    // Search for similar documents with year filter
    const searchResult = await qdrantClient.search(collectionName, {
      vector: embedding,
      limit: limit,
      with_payload: true,
      filter: {
        must: [
          {
            key: 'year',
            match: {
              any: years,
            },
          },
        ],
      },
    });

    // Convert Qdrant results to EmbeddingRecord format
    const results: EmbeddingRecord[] = searchResult.map((point: any) => ({
      cik: point.payload?.cik as string,
      company_name: point.payload?.company_name as string,
      year: point.payload?.year as number,
      document_type: point.payload?.document_type as string,
      accession_number: point.payload?.accession_number as string,
      primary_document: point.payload?.primary_document as string,
      embedding: embedding, // We don't store embeddings in payload to save space
      content: point.payload?.content as string,
    }));

    return results;
  } catch (error) {
    console.error('Error getting related documents:', error);
    throw new Error(`Failed to get related documents: ${(error as Error).message}`);
  }
}
