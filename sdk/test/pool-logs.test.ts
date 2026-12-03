import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { encodeAbiParameters, encodeEventTopics, type PublicClient } from "viem";
import { poolAbi, poolLogs } from "../src/chain.ts";
import { ROBINHOOD_TESTNET } from "../src/config.ts";

// The pool's history from a logs API, only the newest blocks from the RPC, and the RPC alone when the API fails.

const LATEST = 100_000n;
const config = { ...ROBINHOOD_TESTNET, deployBlock: 1_000n, logChunk: 10_000n, logsApiUrl: "https://logs.example/api" };
const DEPOSITOR = "0x00000000000000000000000000000000000000d1";

/** A Deposited log as an Etherscan-compatible API returns it (hex numbers, raw topics and data). */
function apiDeposit(block: bigint, logIndex: number) {
  const deposited = poolAbi.find((item) => item.type === "event" && item.name === "Deposited")!;
  return {
    address: config.pool.toLowerCase(),
    topics: encodeEventTopics({ abi: [deposited], eventName: "Deposited", args: { _depositor: DEPOSITOR } }),
    data: encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }], [11n, 22n, 1_000_000n, 33n]),
    blockNumber: `0x${block.toString(16)}`,
    logIndex: `0x${logIndex.toString(16)}`,
    transactionHash: `0x${block.toString(16).padStart(64, "0")}`,
    transactionIndex: "0x0",
  };
}

/** A client that answers getBlockNumber and records the getLogs ranges it was asked for. */
function fakeClient(ranges: Array<[bigint, bigint]>) {
  return {
    getBlockNumber: async () => LATEST,
    getLogs: async ({ fromBlock, toBlock }: { fromBlock: bigint; toBlock: bigint }) => {
      ranges.push([fromBlock, toBlock]);
      return toBlock === LATEST ? [{ eventName: "Deposited", args: { _value: 5n }, blockNumber: LATEST, logIndex: 0, transactionHash: "0xbeef" }] : [];
    },
  } as unknown as PublicClient;
}

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("older history comes from the logs API, only the last chunks from the RPC", async () => {
  const urls: URL[] = [];
  globalThis.fetch = (async (input: string | URL) => {
    urls.push(new URL(input));
    return Response.json({ status: "1", message: "OK", result: [apiDeposit(2_000n, 1), apiDeposit(2_000n, 1), apiDeposit(5_000n, 0)] });
  }) as typeof fetch;
  const ranges: Array<[bigint, bigint]> = [];
  const logs = await poolLogs(fakeClient(ranges), config, ["Deposited"]);

  assert.equal(urls.length, 1);
  assert.equal(urls[0]!.searchParams.get("address"), config.pool);
  assert.equal(urls[0]!.searchParams.get("fromBlock"), "1000");
  assert.equal(urls[0]!.searchParams.get("toBlock"), "70000");
  // Three RPC chunks for the newest 30,000 blocks instead of ten for the whole range.
  assert.deepEqual(ranges, [[70_001n, 80_000n], [80_001n, 90_000n], [90_001n, 100_000n]]);
  // The duplicate from overlapping pages is dropped; logs come back in chain order and decoded.
  assert.deepEqual(logs.map((log) => [log.blockNumber, log.logIndex]), [[2_000n, 1], [5_000n, 0], [LATEST, 0]]);
  assert.equal(logs[0]!.eventName, "Deposited");
  assert.equal(logs[0]!.args._value, 1_000_000n);
  assert.equal((logs[0]!.args._depositor as string).toLowerCase(), DEPOSITOR);
});

test("an empty API answer counts as no logs", async () => {
  globalThis.fetch = (async () => Response.json({ status: "0", message: "No records found", result: [] })) as typeof fetch;
  const ranges: Array<[bigint, bigint]> = [];
  const logs = await poolLogs(fakeClient(ranges), config, ["Deposited"]);
  assert.equal(ranges.length, 3);
  assert.equal(logs.length, 1);
});

test("when the API fails, the whole range is scanned from the RPC", async () => {
  globalThis.fetch = (async () => new Response("busy", { status: 503 })) as typeof fetch;
  const ranges: Array<[bigint, bigint]> = [];
  const logs = await poolLogs(fakeClient(ranges), config, ["Deposited"]);
  assert.equal(ranges.length, 10);
  assert.deepEqual(ranges[0], [1_000n, 10_999n]);
  assert.equal(logs.length, 1);
});
