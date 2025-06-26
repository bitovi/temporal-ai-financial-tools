import dotenv from 'dotenv';
import { Connection, Client } from '@temporalio/client';
import { getTemporalClientOptions } from './utils';
import { querySECFilingsWorkflow, QuerySECFilingsInput, QuerySECFilingsResult } from './workflows';
import { v4 as uuidv4 } from 'uuid';

dotenv.config();

async function main() {
  const connection = await Connection.connect(getTemporalClientOptions());

  const client = new Client({
    connection,
    namespace: process.env.TEMPORAL_NAMESPACE,
  });

  const company = 'apple';
  const years = [2022, 2023];
  const formType = '10-K';

  const input: QuerySECFilingsInput = {
    company,
    years,
    formType,
    query: 'what is apples services revenue for 2022 and 2023?',
  };

  const workflowId = `${company}-${years.join('-')}-${uuidv4()}`;

  const workflowOptions = {
    taskQueue: 'ai-financial-tueues-queue',
    workflowId: workflowId,
  };

  console.log('Workflow options:', workflowOptions, 'input', input);

  try {
    const handle = await client.workflow.start(querySECFilingsWorkflow, {
      args: [workflowId, input],
      ...workflowOptions,
    });

    console.log('Workflow started with ID: %s', handle.workflowId);

    const results: QuerySECFilingsResult[] = await handle.result();

    console.log(`Response:\n${JSON.stringify(results, null, 2)}`);
  } catch (error: any) {
    console.error('Error executing workflow:', error);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Unexpected error:', error);
  process.exit(1);
});
