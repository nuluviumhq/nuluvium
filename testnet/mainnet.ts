// Owner-only mainnet run (phase C, docs/phase-c-plan.md): drives the Nuluvium MCP server on Robinhood
// Chain MAINNET with the agent secret in ../.dev.vars (MAINNET_AGENT_MNEMONIC, never printed), the same
// way an agent's MCP client would. One tool call per run. For route_order the process stays up and
// polls get_orders until every piece is sent or failed, because pieces only go out while the server
// runs. The order schedule lives in ~/.nuluvium (NULUVIUM_HOME default), so a later run resumes it.
//
// Usage (from testnet/):
//   node mainnet.ts get_balance
//   node mainnet.ts deposit '{"usdgAmount":10}'
//   node mainnet.ts route_order '{"token":"NVDA","usdgAmount":10,"pieces":2,"windowMinutes":5}'
//   node mainnet.ts get_orders
//   node mainnet.ts get_fills
//   node mainnet.ts resume          (keeps the server up until open orders finish)

import { fileURLToPath } from "node:url";
import { Client } from "../mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js";
import { StdioClientTransport } from "../mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js";
import { devVar } from "./recover.ts";

const [tool = "get_balance", rawArgs = "{}"] = process.argv.slice(2);
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL("../mcp/src/server.ts", import.meta.url))],
  env: {
    ...process.env,
    NULUVIUM_NETWORK: "robinhood-mainnet",
    NULUVIUM_MNEMONIC: devVar("MAINNET_AGENT_MNEMONIC"),
    NULUVIUM_RPC_URL: devVar("MAINNET_RPC_URL"),
  } as Record<string, string>,
  stderr: "inherit",
});
const client = new Client({ name: "nuluvium-mainnet-owner", version: "0.1.0" });
await client.connect(transport);

async function call(name: string, args: Record<string, unknown> = {}) {
  const result = (await client.callTool({ name, arguments: args })) as { content: Array<{ text: string }>; isError?: boolean };
  const text = result.content[0]?.text ?? "";
  if (result.isError) throw new Error(`${name}: ${text}`);
  return JSON.parse(text);
}

type Piece = { status: string };
type OrderRow = { id: string; status: string; pieces: Piece[] };
const openOrders = async (): Promise<OrderRow[]> => {
  const { orders } = (await call("get_orders", { onlyOpen: true })) as { orders: OrderRow[] };
  return orders ?? [];
};

try {
  if (tool !== "resume") console.log(JSON.stringify(await call(tool, JSON.parse(rawArgs)), null, 2));
  if (tool === "route_order" || tool === "resume") {
    // Keep the server running while pieces wait for their time; report once a minute.
    for (;;) {
      const open = await openOrders();
      if (open.length === 0) break;
      const waiting = open.flatMap((order) => order.pieces).filter((piece) => !["done", "failed", "cancelled"].includes(piece.status)).length;
      console.log(`${new Date().toISOString()}  ${open.length} open order(s), ${waiting} piece(s) still to send`);
      await new Promise((resolve) => setTimeout(resolve, 60_000));
    }
    console.log(JSON.stringify(await call("get_fills"), null, 2));
  }
} finally {
  await client.close();
}
