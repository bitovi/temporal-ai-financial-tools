import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import { Connection, Client } from '@temporalio/client';
import { getTemporalClientOptions } from './utils';
import { fetch10KWorkflow, Fetch10KInput, Fetch10KOutput } from './workflows';
import { v4 as uuidv4 } from 'uuid';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Initialize Temporal client
let temporalClient: Client;

async function initializeTemporalClient() {
  try {
    const connection = await Connection.connect(getTemporalClientOptions());
    temporalClient = new Client({
      connection,
      namespace: process.env.TEMPORAL_NAMESPACE,
    });
    console.log('Temporal client initialized successfully');
  } catch (error) {
    console.error('Failed to initialize Temporal client:', error);
    process.exit(1);
  }
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'temporal-ai-financial-tools',
  });
});

// Fetch 10K workflow endpoint
app.get('/fetch-10ks', async (req, res) => {
  try {
    const company = req.query.company as string;
    const yearsParam = req.query.years;

    // Validate company
    if (!company) {
      res.status(400).json({
        error: 'Missing required fields',
        message: 'Query parameter "company" is required',
        example: '/fetch-10ks?company=Apple%20Inc&years=2023,2022',
      });
      return;
    }

    // Validate years
    if (!yearsParam) {
      res.status(400).json({
        error: 'Missing required fields',
        message: 'Query parameter "years" is required',
        example: '/fetch-10ks?company=Apple%20Inc&years=2023,2022',
      });
      return;
    }

    // Parse years from query param (comma-separated string)
    const years =
      typeof yearsParam === 'string'
        ? yearsParam.split(',').map((y) => Number(y.trim()))
        : Array.isArray(yearsParam)
          ? yearsParam.map((y) => Number(y))
          : [];

    if (!Array.isArray(years) || years.length === 0 || years.some(isNaN)) {
      res.status(400).json({
        error: 'Invalid years format',
        message: 'Years must be a non-empty comma-separated list of numbers',
        example: '/fetch-10ks?company=Apple%20Inc&years=2023,2022',
      });
      return;
    }

    // Validate year values
    const currentYear = new Date().getFullYear();
    const invalidYears = years.filter(
      (year) => typeof year !== 'number' || year < 1993 || year > currentYear
    );

    if (invalidYears.length > 0) {
      res.status(400).json({
        error: 'Invalid year values',
        message: `Years must be numbers between 1993 and ${currentYear}`,
        invalidYears,
      });
      return;
    }

    console.log(`Received request to fetch 10Ks for ${company} for years: ${years.join(', ')}`);

    const input: Fetch10KInput = {
      company: company.trim(),
      years: years,
    };

    const workflowId = `fetch-10k-${company.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}-${Date.now()}`;

    const workflowOptions = {
      taskQueue: 'ai-financial-tueues-queue',
      workflowId: workflowId,
    };

    console.log('Starting workflow with ID:', workflowId);

    // Start the workflow
    const handle = await temporalClient.workflow.start(fetch10KWorkflow, {
      args: [input],
      ...workflowOptions,
    });

    console.log('Workflow started with ID:', handle.workflowId);

    // Wait for the workflow to complete
    const result: Fetch10KOutput = await handle.result();

    console.log(`Workflow completed successfully for ${company}`);

    // Return the results
    res.json({
      success: true,
      workflowId: handle.workflowId,
      company: company,
      requestedYears: years,
      results: result.results,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Error processing 10K fetch request:', error);

    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message || 'An unexpected error occurred',
      timestamp: new Date().toISOString(),
    });
  }
});

// Start server
async function startServer() {
  try {
    // Initialize Temporal client first
    await initializeTemporalClient();

    // Start Express server
    app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`📊 Health check: http://localhost:${PORT}/health`);
      console.log(
        `📈 Fetch 10Ks: GET http://localhost:${PORT}/fetch-10ks?company=apple&years=2023,2024`
      );
      console.log(`⚡ Temporal namespace: ${process.env.TEMPORAL_NAMESPACE || 'default'}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Received SIGINT, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Received SIGTERM, shutting down gracefully...');
  process.exit(0);
});

// Start the server
startServer().catch((error) => {
  console.error('Unexpected error starting server:', error);
  process.exit(1);
});
