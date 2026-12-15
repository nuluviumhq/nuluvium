// Checks the MCP sell flow on Robinhood Chain testnet, as an agent's MCP client would:
//   1. get_holdings (MSTK spread over fresh addresses)
//   2. sell 50% of the MSTK over 1 minute, then cancel_sell on a second request at once
//   3. poll get_holdings until every sell is done or failed; USDG now sits on the fresh addresses
// Usage (from testnet/): node mcp-sell-check.ts

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "../mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js";
import { StdioClientTransport } from "../mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js";
import { devVar } from "./recover.ts";

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL("../mcp/src/server.ts", import.meta.url))],
  env: {
    ...process.env,
    NULUVIUM_MNEMONIC: devVar("TESTNET_NOTE_MNEMONIC"),
    NULUVIUM_NETWORK: "robinhood-testnet",
    NULUVIUM_RPC_URL: devVar("TESTNET_RPC_URL"),
    NULUVIUM_HOME: mkdtempSync(join(tmpdir(), "nuluvium-sell-")),
  } as Record<string, string>,
  stderr: "inherit",
});
const client = new Client({ name: "nuluvium-sell-check", version: "0.1.0" });
await client.connect(transport);

async function call(name: string, args: Record<string, unknown> = {}) {
  const result = (await client.callTool({ name, arguments: args })) as { content: Array<{ text: string }>; isError?: boolean };
  const text = result.content[0]?.text ?? "";
  if (result.isError) throw new Error(`${name}: ${text}`);
  return JSON.parse(text);
}

const { tools } = await client.listTools();
console.log("tools:", tools.map((tool) => tool.name).join(", "));

const before = await call("get_holdings");
console.log("before:", JSON.stringify({ totals: before.totals, usdgOnFreshAddresses: before.usdgOnFreshAddresses, addresses: before.addresses.length }));

const sold = await call("sell", { token: "MSTK", percent: 50, windowMinutes: 1 });
console.log("sell:", sold.selling, "in", sold.sells.length, "sells");

// A second request finds nothing new to sell (every address already has a pending sell).
try {
  await call("sell", { token: "MSTK" });
  console.log("second sell: unexpectedly accepted");
} catch (error) {
  console.log("second sell refused:", (error as Error).message.slice(0, 80));
}

const deadline = Date.now() + 6 * 60_000;
for (;;) {
  const now = await call("get_holdings");
  const open = now.sells.filter((sell: { status: string }) => sell.status === "scheduled" || sell.status === "sending");
  if (open.length === 0 || Date.now() > deadline) {
    console.log("after:", JSON.stringify({ totals: now.totals, usdgOnFreshAddresses: now.usdgOnFreshAddresses }));
    for (const sell of now.sells) console.log(" ", sell.status, sell.amount, sell.quotedUsdg ?? "", sell.relayerFee ?? "", sell.transaction ?? sell.error ?? "");
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 15_000));
}
await client.close();
