// Smoke test: connects to the server like a remote MCP client and calls every tool.
// Usage: node test/smoke.mjs [endpoint]   (default http://127.0.0.1:8798/mcp, from npm run dev)
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const endpoint = process.argv[2] ?? "http://127.0.0.1:8798/mcp";
const client = new Client({ name: "nuluvium-smoke", version: "0.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(endpoint)));
console.log("server:", client.getServerVersion());

const { tools } = await client.listTools();
console.log("tools:", tools.map((tool) => tool.name).join(", "));

const calls = [
  ["list_markets", {}],
  ["quote_order", { token: "NVDA", usdgAmount: 100, pieces: 5 }],
  ["quote_order", { token: "XYZ", usdgAmount: 100 }],
  ["deposit_size_advice", { usdgAmount: 137.42 }],
  ["get_crowd", {}],
  ["get_contracts", {}],
  ["how_to_trade", {}],
];
let failed = 0;
for (const [name, args] of calls) {
  const result = await client.callTool({ name, arguments: args });
  const body = result.content?.[0]?.text ?? "";
  console.log(`\n== ${name} ${JSON.stringify(args)}${result.isError ? " (error)" : ""}\n${body.slice(0, 600)}`);
  if (result.isError && name !== "quote_order") failed += 1;
}
await client.close();
if (failed) {
  console.error(`\n${failed} tool call(s) failed`);
  process.exit(1);
}
