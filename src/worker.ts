import { NativeConnection, Worker } from '@temporalio/worker';
import * as activities from './activities';
import { getTemporalClientOptions } from './utils';

export async function createWorker() {
  const temporalClientOptions = getTemporalClientOptions();
  const connection = await NativeConnection.connect(temporalClientOptions);

  const worker = await Worker.create({
    connection,
    namespace: process.env.TEMPORAL_NAMESPACE,
    taskQueue: 'ai-financial-tueues-queue',
    workflowsPath: require.resolve('./workflows'),
    activities,
  });

  return worker;
}

export async function startWorker() {
  console.log('🔧 Initializing Temporal worker...');
  
  const worker = await createWorker();
  
  console.log('⚡ Temporal worker started successfully');
  console.log(`📋 Task queue: ai-financial-tueues-queue`);
  console.log(`🌐 Namespace: ${process.env.TEMPORAL_NAMESPACE || 'default'}`);
  
  // Start the worker (this will run indefinitely)
  await worker.run();
}
