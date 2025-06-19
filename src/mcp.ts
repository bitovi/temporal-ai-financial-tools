#!/usr/bin/env node
import dotenv from 'dotenv';
import { Connection, Client } from '@temporalio/client';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { getTemporalClientOptions } from './utils';
import { fetch10KWorkflow, Fetch10KInput, Fetch10KOutput } from './workflows';

// Load environment variables
dotenv.config();

function createMCPServer(temporalClient: Client) {
  // Get valid token from environment variable
  const validToken = process.env.API_TOKEN;

  if (!validToken) {
    throw new Error(
      'API_TOKEN environment variable is not set. Please set it to a valid Bearer token.'
    );
  }

  // Authentication function
  const authenticateToken = (token: string): boolean => {
    if (!token) {
      return false;
    }
    return token === validToken;
  };

  const server = new Server(
    {
      name: 'temporal-ai-financial-tools',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // Tool to fetch 10-K filings
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: 'fetch_10k_filings',
          description:
            'Fetch SEC 10-K filings for a company for specified years. Returns the complete filing content. Requires authentication.',
          inputSchema: {
            type: 'object',
            properties: {
              token: {
                type: 'string',
                description: 'Bearer token for authentication (API_TOKEN from environment)',
              },
              company: {
                type: 'string',
                description:
                  'Name of the company to fetch 10-K filings for (e.g., "Apple Inc", "Microsoft", "Tesla")',
              },
              years: {
                type: 'array',
                items: {
                  type: 'number',
                },
                description:
                  'Array of years to fetch 10-K filings for (e.g., [2023, 2022]). Years must be between 1993 and current year.',
              },
            },
            required: ['token', 'company', 'years'],
          },
        },
      ],
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      switch (name) {
        case 'fetch_10k_filings': {
          const { token, company, years } = args as {
            token: string;
            company: string;
            years: number[];
          };

          // Authenticate token
          if (!authenticateToken(token)) {
            throw new Error('Authentication failed. Invalid or missing Bearer token.');
          }

          // Validate inputs
          if (!company || typeof company !== 'string') {
            throw new Error('Company name is required and must be a string');
          }

          if (!Array.isArray(years) || years.length === 0) {
            throw new Error('Years must be a non-empty array of numbers');
          }

          // Validate year values
          const currentYear = new Date().getFullYear();
          const invalidYears = years.filter(
            (year) => typeof year !== 'number' || year < 1993 || year > currentYear
          );

          if (invalidYears.length > 0) {
            throw new Error(
              `Invalid years: ${invalidYears.join(', ')}. Years must be between 1993 and ${currentYear}`
            );
          }

          console.error(`🔍 Fetching 10-K filings for ${company} for years: ${years.join(', ')}`);

          const input: Fetch10KInput = {
            company: company.trim(),
            years: years,
          };

          const workflowId = `fetch-10k-${company.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}-${years.join('-')}-${Date.now()}`;

          const workflowOptions = {
            taskQueue: 'ai-financial-tueues-queue',
            workflowId: workflowId,
          };

          console.error(`⚡ Starting workflow with ID: ${workflowId}`);

          // Start the workflow
          const handle = await temporalClient.workflow.start(fetch10KWorkflow, {
            args: [input],
            ...workflowOptions,
          });

          console.error(`✅ Workflow started: ${handle.workflowId}`);

          // Wait for the workflow to complete
          const result: Fetch10KOutput = await handle.result();

          console.error(`🎉 Workflow completed successfully for ${company}`);

          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    success: true,
                    workflowId: handle.workflowId,
                    company: company,
                    requestedYears: years,
                    results: result.results,
                    summary: `Successfully fetched ${result.results.length} 10-K filing(s) for ${company}`,
                    timestamp: new Date().toISOString(),
                  },
                  null,
                  2
                ),
              },
            ],
          };
        }

        default:
          throw new Error(`Unknown tool: ${name}`);
      }
    } catch (error: any) {
      console.error(`❌ Error in tool ${name}:`, error);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                success: false,
                error: error.message || 'An unexpected error occurred',
                tool: name,
                timestamp: new Date().toISOString(),
              },
              null,
              2
            ),
          },
        ],
        isError: true,
      };
    }
  });

  return server;
}

async function startMCPServer(server: Server) {
  const transport = new StdioServerTransport();

  console.error('🚀 Starting MCP server...');
  console.error('📡 Server name: temporal-ai-financial-tools');
  console.error('🔧 Available tools: fetch_10k_filings');
  console.error('⚡ Transport: stdio');

  await server.connect(transport);

  console.error('✅ MCP server started successfully!');
  console.error('🤖 Ready to serve AI agents via Model Context Protocol');
}

async function initializeTemporalClient(): Promise<Client> {
  try {
    const connection = await Connection.connect(getTemporalClientOptions());
    const client = new Client({
      connection,
      namespace: process.env.TEMPORAL_NAMESPACE,
    });
    console.error('✅ Temporal client initialized successfully');
    return client;
  } catch (error) {
    console.error('❌ Failed to initialize Temporal client:', error);
    throw error;
  }
}

async function main() {
  try {
    console.error('🚀 Starting MCP server for Temporal AI Financial Tools...');
    console.error(`⚡ Temporal namespace: ${process.env.TEMPORAL_NAMESPACE || 'default'}`);

    // Initialize Temporal client
    const temporalClient = await initializeTemporalClient();

    // Create and start MCP server
    const mcpServer = createMCPServer(temporalClient);
    await startMCPServer(mcpServer);
  } catch (error) {
    console.error('❌ Failed to start MCP server:', error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.error('\n🛑 Received SIGINT, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.error('\n🛑 Received SIGTERM, shutting down gracefully...');
  process.exit(0);
});

// Start the MCP server
main().catch((error) => {
  console.error('💥 Unexpected error starting MCP server:', error);
  process.exit(1);
});
