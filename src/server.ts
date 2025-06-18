import express, { Request, Response, NextFunction } from 'express';
import { Client } from '@temporalio/client';
import { fetch10KWorkflow, Fetch10KInput, Fetch10KOutput } from './workflows';
import { v4 as uuidv4 } from 'uuid';

export function createExpressApp(temporalClient: Client) {
  const app = express();

  // Middleware
  app.use(express.json());

	// Get valid token from environment variable
	const validToken = process.env.API_TOKEN

	if (!validToken) {
		throw new Error('API_TOKEN environment variable is not set. Please set it to a valid Bearer token.');
	}

  // Bearer Token Auth middleware
  const bearerAuth = (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'Authentication required',
        message: 'Please provide a valid Bearer token in the Authorization header',
        example: 'Authorization: Bearer your-token-here'
      });
      return;
    }

    try {
      // Extract the token from the header
      const token = authHeader.split(' ')[1];

      if (!token) {
        res.status(401).json({
          error: 'Invalid token format',
          message: 'Bearer token is missing'
        });
        return;
      }

      if (token === validToken) {
        next(); // Authentication successful
      } else {
        res.status(401).json({
          error: 'Invalid token',
          message: 'The provided Bearer token is invalid'
        });
        return;
      }
    } catch (error) {
      res.status(401).json({
        error: 'Invalid authorization header',
        message: 'Authorization header format is invalid'
      });
      return;
    }
  };

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      service: 'temporal-ai-financial-tools',
    });
  });

  // Fetch 10K workflow endpoint
  app.get('/fetch-10ks', bearerAuth, async (req, res) => {
    try {
      const company = req.query.company as string;
      const yearsParam = req.query.years;

      // Validate company
      if (!company) {
        res.status(400).json({
          error: 'Missing required parameter: company',
          message: 'Please provide a company name',
          example: '/fetch-10ks?company=apple&years=2023,2024',
        });
        return;
      }

      // Parse and validate years
      let years: number[] = [];
      if (yearsParam) {
        const yearStrings = (yearsParam as string).split(',');
        years = yearStrings.map((year) => parseInt(year.trim(), 10));

        // Validate year values
        const currentYear = new Date().getFullYear();
        const invalidYears = years.filter(
          (year) => isNaN(year) || year < 1993 || year > currentYear
        );

        if (invalidYears.length > 0) {
          res.status(400).json({
            error: 'Invalid year values',
            message: `Years must be numbers between 1993 and ${currentYear}`,
            invalidYears,
          });
          return;
        }
      } else {
        // Default to current year if no years specified
        years = [new Date().getFullYear()];
      }

      console.log(`Received request to fetch 10Ks for ${company} for years: ${years.join(', ')}`);

      const input: Fetch10KInput = {
        company: company.trim(),
        years: years,
      };

      const workflowId = `fetch-10k-${company.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}-${years.join('-')}`;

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

  return app;
}

export async function startServer(app: express.Application, port: number = 3000) {
  return new Promise<void>((resolve, reject) => {
    try {
      app.listen(port, () => {
        console.log(`🚀 Server running on port ${port}`);
        console.log(`📊 Health check: http://localhost:${port}/health`);
        console.log(
          `📈 Fetch 10Ks: GET http://localhost:${port}/fetch-10ks?company=apple&years=2023,2024`
        );
        resolve();
      });
    } catch (error) {
      reject(error);
    }
  });
}
