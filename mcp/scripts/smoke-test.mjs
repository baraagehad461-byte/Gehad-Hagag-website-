#!/usr/bin/env node
/**
 * Real MCP client smoke test against a running gehad-mcp service.
 *
 * Usage:
 *   node scripts/smoke-test.mjs <mcp-url-with-token> [toolName] [jsonArgs]
 *
 * Examples:
 *   node scripts/smoke-test.mjs https://HOST/mcp/TOKEN
 *   node scripts/smoke-test.mjs https://HOST/mcp/TOKEN site_overview '{}'
 *   node scripts/smoke-test.mjs https://HOST/mcp/TOKEN list_books '{"limit":5}'
 *
 * It performs: initialize (implicit in connect), tools/list, resources/list,
 * resources/read gehad://owner-guide, then tools/call for the requested tool.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const [, , urlArg, toolName, argsJson] = process.argv;

if (!urlArg) {
  console.error('usage: node scripts/smoke-test.mjs <mcp-url-with-token> [toolName] [jsonArgs]');
  process.exit(2);
}

const client = new Client({ name: 'gehad-mcp-smoke', version: '1.0.0' });
const transport = new StreamableHTTPClientTransport(new URL(urlArg));

try {
  await client.connect(transport);
  console.log('connected:', JSON.stringify(client.getServerVersion()));

  const tools = await client.listTools();
  console.log(`tools: ${tools.tools.length}`);
  for (const tool of tools.tools) {
    const required = tool.inputSchema?.required || [];
    console.log(`  - ${tool.name}${required.length ? ` (required: ${required.join(', ')})` : ''}`);
  }

  const resources = await client.listResources();
  console.log('resources:', resources.resources.map((resource) => resource.uri).join(', ') || '(none)');

  const guide = await client.readResource({ uri: 'gehad://owner-guide' });
  const guideText = guide.contents?.[0]?.text || '';
  console.log(`owner-guide: ${guideText.length} chars, mentions "ممنوع اختراع" = ${guideText.includes('ممنوع اختراع')}`);

  if (toolName) {
    const args = argsJson ? JSON.parse(argsJson) : {};
    const result = await client.callTool({ name: toolName, arguments: args });
    console.log(`\n=== ${toolName} (isError=${Boolean(result.isError)}) ===`);
    for (const item of result.content || []) {
      if (item.type === 'text') console.log(item.text);
    }
  }

  await client.close();
  console.log('\nSMOKE OK');
} catch (error) {
  console.error('SMOKE FAILED:', error?.message || error);
  process.exit(1);
}
