import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpRequestError, type Address, type PublicClient } from "viem";
import { readTokenStatus, tokenNotices } from "../src/token-status.ts";

const NVDA: Address = "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC";
const MOCK: Address = "0xf2a0289ec25994dC7d22461Afd1dF3B818A0E088";
const ONE = 10n ** 18n;
const NOW = 1_800_000_000;

const ok = (...values: unknown[]) => values.map((result) => ({ status: "success", result }));
const failed = (error: Error) => Array.from({ length: 5 }, () => ({ status: "failure", error }));
const clientWith = (rows: unknown[]) => {
  const calls: Array<{ contracts: Array<{ address: Address }>; batchSize: number }> = [];
  const multicall = async (call: (typeof calls)[number]) => {
    calls.push(call);
    return rows;
  };
  return { calls, client: { multicall } as unknown as PublicClient };
};

test("reads every token in one call; a token without these functions counts as not paused", async () => {
  const { client, calls } = clientWith([...ok(true, false, ONE, ONE, 0n), ...failed(new Error("reverted"))]);
  const status = await readTokenStatus(client, [NVDA, MOCK], NOW);
  assert.deepEqual(status.get(NVDA.toLowerCase()), { paused: true, oraclePaused: false });
  assert.deepEqual(status.get(MOCK.toLowerCase()), { paused: false, oraclePaused: false });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.batchSize, 0);
  assert.equal(new Set(calls[0]!.contracts.map((contract) => contract.address)).size, 2);
});

test("only a multiplier change still to come is reported", async () => {
  const read = async (effectiveAt: number) =>
    (await readTokenStatus(clientWith(ok(false, false, ONE, 10n * ONE, BigInt(effectiveAt))).client, [NVDA], NOW)).get(NVDA.toLowerCase())!.multiplierChange;
  assert.deepEqual(await read(NOW + 60), { from: ONE, to: 10n * ONE, at: NOW + 60 });
  assert.equal(await read(NOW - 60), undefined);
});

test("a failed request is an error, not 'nothing is paused'", async () => {
  const error = new Error("wrapped", { cause: new HttpRequestError({ url: "http://rpc" }) });
  await assert.rejects(readTokenStatus(clientWith(failed(error)).client, [NVDA], NOW));
});

test("notices: a pause blocks, the price feed warns, a split is told only when it falls inside the order", () => {
  const levels = (status: Parameters<typeof tokenNotices>[1]) => tokenNotices("NVDA", status, NOW + 600).map((notice) => notice.level);
  const change = (at: number) => ({ from: ONE, to: 10n * ONE, at });
  assert.deepEqual(levels(undefined), []);
  assert.deepEqual(levels({ paused: false, oraclePaused: false }), []);
  assert.deepEqual(levels({ paused: true, oraclePaused: true }), ["blocked"]);
  assert.deepEqual(levels({ paused: false, oraclePaused: true, multiplierChange: change(NOW + 60) }), ["warning", "info"]);
  assert.deepEqual(levels({ paused: false, oraclePaused: false, multiplierChange: change(NOW + 6_000) }), []);
});
