# Temporal AI Financial Tools

A Model Context Protocol (MCP) server that provides AI agents with secure access to SEC 10-K financial filings through Temporal workflows.

## 🚀 Features

- **fetch_10k_filings**: Fetch SEC 10-K filings for any public company
- Built on Temporal for reliable, scalable workflow execution
- Real-time access to SEC EDGAR database
- Model Context Protocol (MCP) integration for AI agents

## 📋 Prerequisites

1. **Temporal Server**: Make sure you have a Temporal server running
2. **Environment Variables**: Configure your `.env` file
3. **Node.js**: Version 18 or higher

## ⚙️ Setup

1. **Install dependencies**:

   ```bash
   npm install
   ```

2. **Configure environment** (`.env`):

   ```env
   TEMPORAL_HOST_PORT="your-temporal-host:7233"
   TEMPORAL_NAMESPACE="your-namespace"
   TEMPORAL_CERT="your-certificate-if-using-temporal-cloud"
   ```

3. **Start the application**:

   **Option A: Local Development**

   ```bash
   # Start both MCP server and Temporal worker
   npm start
   ```

   **Option B: Docker Deployment**

   ```bash
   # Start with Docker Compose
   docker-compose up -d
   ```

   **Option C: Separate Components**

   ```bash
   # Start only the MCP server
   npm run mcp

   # Start only the Temporal worker
   npm run worker
   ```

## 🧪 Testing

### Testing MCP Server with JSON-RPC

MCP servers communicate via **stdio using JSON-RPC**, not HTTP/curl. Here's how to test the server directly:

1. **Start the server**:

   ```bash
   npm run mcp
   ```

2. **Test the list_tools method** (in another terminal):

   ```bash
   echo '{"jsonrpc": "2.0", "id": 1, "method": "tools/list"}' | npm run mcp
   ```

3. **Test the fetch_10k_filings tool** :

   ```bash
   echo '{
     "jsonrpc": "2.0",
     "id": 2,
     "method": "tools/call",
     "params": {
       "name": "fetch_10k_filings",
       "arguments": {
         "company": "Apple Inc",
         "years": [2023]
       }
     }
   }' | npm run mcp
   ```

4. **Interactive testing with node**:

   ```bash
   # Start an interactive test session
   node -e "
   const { spawn } = require('child_process');
   const mcp = spawn('npm', ['run', 'mcp'], { stdio: ['pipe', 'pipe', 'inherit'] });

   // Test list tools
   mcp.stdin.write(JSON.stringify({
     jsonrpc: '2.0',
     id: 1,
     method: 'tools/list'
   }) + '\n');

   // Test fetch tool
   mcp.stdin.write(JSON.stringify({
     jsonrpc: '2.0',
     id: 2,
     method: 'tools/call',
     params: {
       name: 'fetch_10k_filings',
       arguments: {
         company: 'Apple Inc',
         years: [2023]
       }
     }
   }) + '\n');

   mcp.stdout.on('data', data => {
     console.log('Response:', data.toString());
   });
   "
   ```

### Testing with AI Agents

1. **Configure Claude Desktop** (see AI Agent Integration section)
2. **Test with natural language**:
   > "Use the fetch_10k_filings tool to get Apple's 2023 10-K filing"
   > "Fetch Tesla's 10-K filings for 2022 and 2023"

### Server Monitoring

Monitor server activity in real-time:

```bash
# Start server with log file
npm run mcp 2>mcp-server.log &

# Watch logs in real-time
tail -f mcp-server.log

# Filter for specific events
tail -f mcp-server.log | grep "🔍\|⚡\|✅\|❌"
```

### Testing Temporal Workflows Directly

For testing the underlying Temporal workflows without MCP:

```bash
# Start the Temporal worker only
npm run worker

# The worker will process workflows triggered by the MCP server
# Check Temporal Web UI for workflow execution details
```

## 🤖 AI Agent Integration

### Claude Desktop Configuration

Add this to your Claude Desktop configuration:

```json
{
  "mcpServers": {
    "temporal-ai-financial-tools": {
      "command": "node",
      "args": [
        "--loader",
        "ts-node/esm",
        "./src/mcp.ts"
      ],
      "cwd": "/path/to/your/temporal-ai-financial-tools"
    }
  }
}
```

### Available Tools

#### fetch_10k_filings

Fetch SEC 10-K filings for a company.

**Parameters:**

- `company` (string): Company name (e.g., "Apple Inc", "Microsoft", "Tesla")
- `years` (array): Years to fetch (e.g., [2023, 2022]) - must be between 1993 and current year

**Example:**

```json
{
  "company": "Apple Inc",
  "years": [2023, 2022]
}
```

## 📊 Example Usage

Once connected to an AI agent, you can ask:

> "Fetch the 10-K filing for Apple Inc for 2023"

> "Get me Tesla's 10-K filings for 2022 and 2023"

> "Analyze Microsoft's 10-K filing from 2023"

## � Docker Deployment

For production deployments or isolated environments, use Docker Compose:

### Quick Start

```bash
# Build and start services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Services

- **`mcp-server`**: Handles AI agent requests via MCP protocol
- **`worker`**: Processes Temporal workflows for SEC data fetching

### Docker Commands

```bash
# Development mode with live reloading
docker-compose -f docker-compose.yml -f docker-compose.override.yml up -d

# Production deployment
docker-compose up -d

# Scale worker instances
docker-compose up -d --scale worker=3

# View service status
docker-compose ps

# Execute shell in container
docker-compose exec mcp-server sh
```

📋 **See [DOCKER.md](./DOCKER.md) for detailed Docker deployment guide.**

## �🛠️ Development

### Project Structure

```
src/
├── mcp.ts           # MCP server implementation and entry point
├── activities.ts    # SEC API activities
├── workflows.ts     # Temporal workflow definitions
├── worker.ts        # Temporal worker entry point
└── utils.ts         # Utility functions
```

### Available Scripts

- `npm start` - Start both MCP server and Temporal worker (using concurrently)
- `npm run mcp` - Start only the MCP server
- `npm run worker` - Start only the Temporal worker
- `npm run build` - Build TypeScript
- `npm run format` - Format code

## 🔧 Troubleshooting

1. **Connection Issues**: Ensure Temporal server is running and accessible
2. **Worker Not Running**: Make sure to start the worker before using MCP tools
3. **SEC API Errors**: Check network connectivity and respect SEC API rate limits

## 🔒 Security

- Secure communication via Model Context Protocol
- No HTTP endpoints exposed (MCP-only interface)

## 📝 Notes

- All logging goes to stderr to avoid interfering with MCP communication
- The server uses stdio transport for MCP communication
- Workflows are executed asynchronously through Temporal
- SEC API calls are rate-limited and respect their terms of service
- Uses official SEC EDGAR API with proper User-Agent identification

## 🌐 SEC Data Source

This tool fetches data from the official SEC EDGAR database:

- Real-time access to public company filings
- 10-K forms contain comprehensive annual financial information
- Data available from 1993 to current year
- Respects SEC API guidelines and rate limiting
