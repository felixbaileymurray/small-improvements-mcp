#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createClient, SiError } from './client.js';
import { createTools, runTool } from './tools.js';

const VERSION = '0.1.0';

async function main() {
  const token = process.env.SI_API_TOKEN;
  const region = process.env.SI_REGION;
  delete process.env.SI_API_TOKEN;

  let client;
  try {
    client = createClient({ token, region });
  } catch (err) {
    console.error(`[small-improvements] ${err instanceof SiError ? err.message : 'Failed to start.'}`);
    process.exit(1);
  }

  const tools = createTools(client);
  const server = new McpServer({ name: 'small-improvements', version: VERSION });

  for (const [name, tool] of Object.entries(tools)) {
    server.registerTool(
      name,
      { description: tool.description, inputSchema: tool.inputSchema, annotations: { readOnlyHint: true, openWorldHint: true } },
      (args) => runTool(tools, name, args, client.redact),
    );
  }

  await server.connect(new StdioServerTransport());
  console.error(`[small-improvements] v${VERSION} running on stdio (host: ${client.host})`);
}

main().catch(() => {
  console.error('[small-improvements] Fatal error during startup.');
  process.exit(1);
});
