import { proxyActivities } from '@temporalio/workflow';
import { NormalizedSECCompanyFiling } from './activities';
import * as activities from './activities';

const { getCIKFromCompanyName, get10KFilings, fetch10KDocument } = proxyActivities<
  typeof activities
>({
  startToCloseTimeout: '1 minute',
  retry: {
    backoffCoefficient: 1,
    initialInterval: '3 seconds',
  },
});

export interface Fetch10KInput {
  company: string;
  years: number[];
}

export interface Result {
  year: number;
  filingDate: string;
  // url: string;
  content: string;
}

export interface Fetch10KOutput {
  results: Result[];
}

export async function fetch10KWorkflow(input: Fetch10KInput): Promise<Fetch10KOutput> {
  const cik = await getCIKFromCompanyName(input.company);
  if (!cik) {
    return { results: [] };
  }

  const results: Result[] = (
    await Promise.all(
      input.years.map(async (year) => {
        const filings: NormalizedSECCompanyFiling[] = await get10KFilings(cik, year);

        // If no filings found, return empty result for this year
        if (filings.length === 0) {
          return [{ year, filingDate: '', content: '' }];
        }

        // Get the 10K document for each filing in this year
        return Promise.all(
          filings.map(async (filing) => {
            const primaryDocument = filing.primaryDocument;
            const accessionNumber = filing.accessionNumber;
            const content = await fetch10KDocument(cik, accessionNumber, primaryDocument);
            return { year, filingDate: filing.filingDate, content };
          })
        );
      })
    )
  ).flat();

  return { results };
}
