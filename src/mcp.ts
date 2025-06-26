import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { z } from 'zod';
import dotenv from 'dotenv';
import { Connection, Client } from '@temporalio/client';
import { getTemporalClientOptions } from './utils';
import { querySECFilingsWorkflow, QuerySECFilingsInput, QuerySECFilingsResult } from './workflows';

dotenv.config();

let temporalClient: Client;
async function initializeTemporalClient(): Promise<Client> {
  if (temporalClient == null) {
    try {
      const connection = await Connection.connect(getTemporalClientOptions());
      temporalClient = new Client({
        connection,
        namespace: process.env.TEMPORAL_NAMESPACE,
      });
      console.error('✅ Temporal client initialized successfully');
    } catch (error) {
      console.error('❌ Failed to initialize Temporal client:', error);
      throw error;
    }
  }
  return temporalClient;
}

const authenticate = (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void => {
  const authHeader = req.headers.authorization;
  const validToken = process.env.API_TOKEN;

  if (!validToken) {
    res.status(500).json({ error: 'Server configuration error: API_TOKEN not set' });
    return;
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentication required',
      message: 'Please provide Bearer token in Authorization header',
    });
    return;
  }

  const token = authHeader.slice(7);
  if (token !== validToken) {
    res.status(401).json({ error: 'Invalid token' });
    return;
  }

  next();
};

function getServer(): McpServer {
  const server = new McpServer({
    name: 'Financial Tools MCP Server',
    version: '1.0.0',
  });

  server.registerTool(
    'query_sec_filings_documents',
    {
      title: 'Query SEC Filings Documents',
      description:
        'Fetch SEC filings documents for a company for specified years. Returns sections of the filings related to the query.',
      inputSchema: {
        companyName: z
          .string()
          .describe(
            'Name of the company to fetch filings for (e.g., "Apple", "Microsoft", "Tesla")'
          ),
        years: z
          .array(z.number().int().min(1993).max(new Date().getFullYear()))
          .describe(
            'Array of years to fetch filings for (e.g, [2023, 2022]). Years must be between 1993 and current year.'
          ),
        formType: z
          .string()
          .describe('Type of SEC filing to fetch (e.g., "10-K", "10-Q"). Defaults to "10-K".')
          .default('10-K'),
        query: z
          .string()
          .describe('Query to filter or search within the filings. Can be a keyword or phrase.'),
      },
    },
    async ({ companyName, years, formType, query }) => {
      const temporalClient = await initializeTemporalClient();

      const input: QuerySECFilingsInput = {
        company: companyName.trim(),
        years: years,
        formType: formType,
        query: query,
      };

      const workflowId = `fetch-10k-${companyName.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}-${years.join('-')}-${Date.now()}`;

      const workflowOptions = {
        taskQueue: 'ai-financial-tueues-queue',
        workflowId: workflowId,
      };

      console.error(`⚡ Starting workflow with ID: ${workflowId}`);

      const handle = await temporalClient.workflow.start(querySECFilingsWorkflow, {
        args: [workflowId, input],
        ...workflowOptions,
      });

      const results: QuerySECFilingsResult[] = await handle.result();

      console.error(`🎉 Workflow completed successfully for ${companyName}`);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(results, null, 2),
          },
        ],
      };
    }
  );

  return server;
}

const server = getServer();

const app = express();
app.use(express.json());

const transports = {
  sse: {} as Record<string, SSEServerTransport>,
};

app.get('/sse', authenticate, async (req, res) => {
  const transport = new SSEServerTransport('/messages', res);
  transports.sse[transport.sessionId] = transport;

  res.on('close', () => {
    delete transports.sse[transport.sessionId];
  });

  await server.connect(transport);
});

app.post('/messages', async (req, res) => {
  const sessionId = req.query.sessionId as string;
  const transport = transports.sse[sessionId];
  if (transport) {
    await transport.handlePostMessage(req, res, req.body);
  } else {
    res.status(400).send('No transport found for sessionId');
  }
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`MCP HTTP Server listening on port ${PORT}`);
});
