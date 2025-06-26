import { proxyActivities } from '@temporalio/workflow';
import * as activities from './activities';
import { NormalizedSECCompanyFiling } from './utils';

const {
  getCIKFromCompanyName,
  fetchSECSubmissions,
  fetchSECFilingDocument,
  splitText,
  fetchEmbedding,
  insertEmbedding,
  getRelatedEmbeddings,
} = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
  retry: {
    backoffCoefficient: 1,
    initialInterval: '3 seconds',
  },
});

export interface QuerySECFilingsInput {
  company: string;
  years: number[];
  formType: string;
  query: string;
}

export interface QuerySECFilingsResult {
  year: number;
  content: string;
}

export async function querySECFilingsWorkflow(
  workflowId: string,
  input: QuerySECFilingsInput
): Promise<QuerySECFilingsResult[]> {
  const cik = await getCIKFromCompanyName(input.company);
  if (!cik) {
    return [];
  }

  const results: QuerySECFilingsResult[] = [];

  await Promise.all(
    input.years.map(async (year) => {
      const filings: NormalizedSECCompanyFiling[] = await fetchSECSubmissions(
        cik,
        year,
        input.formType
      );

      await Promise.all(
        filings.map(async (filing) => {
          const primaryDocument = filing.primaryDocument;
          const accessionNumber = filing.accessionNumber;

          const content = await fetchSECFilingDocument(cik, accessionNumber, primaryDocument);
          const chunks = await splitText(content, 3000, 200);

          await Promise.all(
            chunks.map(async (chunk) => {
              const embedding = await fetchEmbedding(chunk);
              await insertEmbedding(workflowId, {
                cik,
                company_name: input.company,
                year,
                document_type: filing.form,
                accession_number: accessionNumber,
                primary_document: primaryDocument,
                content: chunk,
                embedding,
              });
            })
          );
        })
      );

      const queryEmbedding = await fetchEmbedding(input.query);
      // limit to 3 related embeddings per year
      const relatedEmbeddings = await getRelatedEmbeddings(workflowId, queryEmbedding, [year], 3);
      results.push(
        ...relatedEmbeddings.map((e) => ({
          year: e.year,
          content: e.content,
        }))
      );
    })
  );

  return results.sort((a, b) => b.year - a.year);
}
