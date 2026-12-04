#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createClient, SiError } from './client.js';
import { createTools, runTool } from './tools.js';
import { loadToken } from './token.js';

const VERSION = '0.2.1';

async function main() {
  const region = process.env.SI_REGION;
  let client;
  try {
    const token = await loadToken(process.env);
    delete process.env.SI_API_TOKEN;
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
