import { proxyActivities } from '@temporalio/workflow';
import * as activities from './activities';

const { fetch10kContent } = proxyActivities<typeof activities>({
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

export interface Fetch10KOutput {
  content: string;
}

export async function fetch10KWorkflow(input: Fetch10KInput): Promise<Fetch10KOutput> {
  const content = await fetch10kContent(input.company, input.years);
  return { content };
}
