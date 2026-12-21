// Tool annotations: clients such as Hermes (with the server marked untrusted) and the Claude
// directory read readOnlyHint to decide which calls need the user's approval. Starts the server
// over stdio with the public BIP-39 test mnemonic on testnet and checks tools/list.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const TEST_MNEMONIC = "test test test test test test test test test test test junk";
const READ_ONLY = ["get_balance", "get_orders", "get_fills", "get_holdings"];
const SPENDS = ["deposit", "route_order", "sell"];
const CANCELS = ["cancel_order", "cancel_sell"];

interface ListedTool {
  name: string;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean };
}

async function listTools(): Promise<ListedTool[]> {
  const home = mkdtempSync(join(tmpdir(), "nuluvium-annotations-"));
  const server = spawn(process.execPath, [fileURLToPath(new URL("../src/server.ts", import.meta.url))], {
    env: { ...process.env, NULUVIUM_HOME: home, NULUVIUM_NETWORK: "robinhood-testnet", NULUVIUM_MNEMONIC: TEST_MNEMONIC },
    stdio: ["pipe", "pipe", "ignore"],
  });
  try {
    const reply = new Promise<ListedTool[]>((resolve, reject) => {
      let buffer = "";
      server.stdout.on("data", (chunk: Buffer) => {
        buffer += chunk.toString();
        for (const line of buffer.split("\n")) {
          if (!line.includes('"id":2')) continue;
          resolve((JSON.parse(line) as { result: { tools: ListedTool[] } }).result.tools);
        }
      });
      server.on("exit", (code) => reject(new Error(`server exited with ${code}`)));
    });
    const send = (message: object) => server.stdin.write(`${JSON.stringify(message)}\n`);
    send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    return await reply;
  } finally {
    server.kill();
    rmSync(home, { recursive: true, force: true });
  }
}

test("every tool says whether it only reads or can spend", { timeout: 60_000 }, async () => {
  const tools = await listTools();
  const byName = new Map(tools.map((tool) => [tool.name, tool.annotations]));
  assert.equal(tools.length, READ_ONLY.length + SPENDS.length + CANCELS.length);
  for (const name of READ_ONLY) assert.equal(byName.get(name)?.readOnlyHint, true, `${name} is read-only`);
  for (const name of SPENDS) {
    assert.equal(byName.get(name)?.readOnlyHint, false, `${name} is not read-only`);
    assert.equal(byName.get(name)?.destructiveHint, true, `${name} can spend`);
  }
  for (const name of CANCELS) {
    assert.equal(byName.get(name)?.readOnlyHint, false, `${name} is not read-only`);
    assert.equal(byName.get(name)?.destructiveHint, false, `${name} only cancels`);
  }
});
