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

export interface NormalizedSECCompanyFiling {
  accessionNumber: string;
  filingDate: string;
  reportDate: string;
  acceptanceDateTime: string;
  act: string;
  form: string;
  fileNumber: string;
  filmNumber: string;
  items: string;
  size: number;
  isXBRL: number;
  isInlineXBRL: number;
  primaryDocument: string;
  primaryDocDescription: string;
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

export async function get10KFilings(
  cik: string,
  year: number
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

    // filter recent filings for 10-K forms in the specified year
    for (let i = 0; i < recentFilings.form.length; i++) {
      if (
        recentFilings.form[i] === '10-K' &&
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
    console.error('Error fetching 10-K filings:', error);
    return [];
  }
}

export async function fetch10KDocument(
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
      throw new Error(`Failed to fetch 10-K document: ${response.statusText}`);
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
    console.error('Error fetching 10-K document:', error);
    throw error;
  }
}
