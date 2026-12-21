// Nuluvium read-only remote MCP server: Streamable HTTP at https://mcp.nuluvium.com/mcp.
// Stateless: every POST gets a fresh server and transport, so nothing is kept between requests
// (no sessions, no logs). Public data only; trading stays in the local server (npx @nuluvium/mcp).

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { type Env, registerTools } from "./tools.ts";

const VERSION = "0.1.0";

const INSTRUCTIONS =
  "Nuluvium is the privacy layer for stock tokens on Robinhood Chain: orders are split into pieces bought from fresh addresses and paid from a shielded USDG balance, so trades do not trace back to the buyer's wallet for other readers of the chain (not private from Robinhood). This server is read-only: list markets, quote an order, check the crowd size and contracts. To trade, the agent runs the local server; how_to_trade has the setup.";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers": "content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id",
  "access-control-expose-headers": "mcp-session-id, mcp-protocol-version",
};

const withCors = (response: Response) => {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(CORS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
};

const json = (value: unknown, status = 200) => withCors(new Response(JSON.stringify(value, null, 2), { status, headers: { "content-type": "application/json" } }));

async function handleMcp(request: Request, env: Env): Promise<Response> {
  const server = new McpServer({ name: "nuluvium", title: "Nuluvium (read-only)", version: VERSION, websiteUrl: "https://nuluvium.com" }, { instructions: INSTRUCTIONS });
  registerTools(server, env);
  // No session ids and plain JSON replies: each request stands alone, which suits a Worker.
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return withCors(await transport.handleRequest(request));
  } finally {
    // The JSON reply is complete once handleRequest returns.
    await server.close();
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (request.method === "OPTIONS") return withCors(new Response(null, { status: 204 }));

    if (pathname === "/mcp") {
      // Stateless servers have no stream to open with GET and no session to end with DELETE.
      if (request.method !== "POST") return json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed: POST JSON-RPC to /mcp" }, id: null }, 405);
      return handleMcp(request, env);
    }

    if (pathname === "/" && request.method === "GET") {
      return json({
        name: "Nuluvium read-only MCP server",
        version: VERSION,
        endpoint: "https://mcp.nuluvium.com/mcp",
        transport: "Streamable HTTP, no auth",
        tools: ["list_markets", "quote_order", "deposit_size_advice", "get_crowd", "get_contracts", "how_to_trade"],
        trading: "npx @nuluvium/mcp (local; keys stay on the agent's machine)",
        docs: "https://nuluvium.com/docs/agents",
      });
    }

    return json({ error: "not found" }, 404);
  },
};
