import dotenv from 'dotenv';
import { Connection, Client } from '@temporalio/client';
import { getTemporalClientOptions } from './utils';
import { createExpressApp, startServer } from './server';
import { startWorker } from './worker';

// Load environment variables
dotenv.config();

async function initializeTemporalClient(): Promise<Client> {
  try {
    const connection = await Connection.connect(getTemporalClientOptions());
    const client = new Client({
      connection,
      namespace: process.env.TEMPORAL_NAMESPACE,
    });
    console.log('✅ Temporal client initialized successfully');
    return client;
  } catch (error) {
    console.error('❌ Failed to initialize Temporal client:', error);
    throw error;
  }
}

async function startApplication() {
  console.log('🚀 Starting Temporal AI Financial Tools...');
  console.log(`⚡ Temporal namespace: ${process.env.TEMPORAL_NAMESPACE || 'default'}`);
  
  try {
    // Initialize Temporal client
    const temporalClient = await initializeTemporalClient();

    // Create Express app
    const app = createExpressApp(temporalClient);
    const port = parseInt(process.env.PORT || '3000', 10);

    // Start both server and worker concurrently
    const [serverResult] = await Promise.allSettled([
      startServer(app, port),
      startWorker()
    ]);

    // Check if server started successfully
    if (serverResult.status === 'rejected') {
      console.error('❌ Failed to start server:', serverResult.reason);
      process.exit(1);
    }

    console.log('✅ Application started successfully!');
    console.log('📡 Both HTTP server and Temporal worker are running');

  } catch (error) {
    console.error('❌ Failed to start application:', error);
    process.exit(1);
  }
}

// Handle graceful shutdown
let isShuttingDown = false;

async function gracefulShutdown(signal: string) {
  if (isShuttingDown) {
    console.log('🔄 Shutdown already in progress...');
    return;
  }
  
  isShuttingDown = true;
  console.log(`\n🛑 Received ${signal}, shutting down gracefully...`);
  
  // Give processes some time to finish current work
  setTimeout(() => {
    console.log('💤 Shutdown complete');
    process.exit(0);
  }, 2000);
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('💥 Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('💥 Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Start the application
startApplication().catch((error) => {
  console.error('💥 Unexpected error starting application:', error);
  process.exit(1);
});
