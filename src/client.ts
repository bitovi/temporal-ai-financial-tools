import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import dotenv from 'dotenv';
import { Connection, Client } from '@temporalio/client';
import { getTemporalClientOptions, cleanRepository } from './utils';
import { fetch10KWorkflow, Fetch10KInput, Fetch10KOutput } from './workflows';
import { v4 as uuidv4 } from 'uuid';

dotenv.config();

interface Args {
  company: string;
  years: string;
}

const argv = yargs(hideBin(process.argv))
  .usage('Usage: $0 <company name> <years>')
  .command('$0 <company> <years>', 'Fetch 10K reports', (yargs) => {
    return yargs
      .positional('company', {
        describe: 'Name of the company to fetch 10K reports for',
        type: 'string',
        demandOption: true,
      })
      .positional('years', {
        describe: 'Years to fetch 10K reports for (comma-separated)',
        type: 'string',
        demandOption: true,
      });
  })
  .help()
  .alias('help', 'h')
  .parseSync() as unknown as Args;

async function main() {
  const { company, years } = argv;

  console.log('Fetching 10Ks for %s for the years: %s', company, years);

  const connection = await Connection.connect(getTemporalClientOptions());

  const client = new Client({
    connection,
    namespace: process.env.TEMPORAL_NAMESPACE,
  });

  const input: Fetch10KInput = {
    company: company,
    years: years.split(',').map((year) => parseInt(year.trim(), 10)),
  };

  const workflowID = uuidv4();

  const workflowOptions = {
    taskQueue: 'ai-financial-tueues-queue',
    workflowId: workflowID,
  };

  console.log('Workflow options:', workflowOptions, 'input', input);

  try {
    const handle = await client.workflow.start(fetch10KWorkflow, {
      args: [input],
      ...workflowOptions,
    });

    console.log('Workflow started with ID: %s', handle.workflowId);

    const result: Fetch10KOutput = await handle.result();

    console.log(`Response:\n${JSON.stringify(result.results, null, 2)}`);
  } catch (error: any) {
    console.error('Error executing workflow:', error);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Unexpected error:', error);
  process.exit(1);
});
