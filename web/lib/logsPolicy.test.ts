import assert from "node:assert/strict";
import { test } from "node:test";
import { TESTNET_LOGS_API, logsUpstream } from "./logsPolicy.ts";

const POOL = "0x2B38bF53acc21a51603E68f5BC3bC8943B01fD4a";
const query = (fields: Record<string, string>) =>
  new URLSearchParams({ module: "logs", action: "getLogs", address: POOL, fromBlock: "153603397", toBlock: "160000000", page: "1", offset: "1000", ...fields });

test("a pool query is forwarded with only the checked fields", () => {
  const result = logsUpstream(new URLSearchParams(`${query({}).toString()}&apikey=x&topic0=0x1`), POOL);
  assert.ok("url" in result);
  const url = new URL(result.url);
  assert.equal(`${url.origin}${url.pathname}`, TESTNET_LOGS_API);
  assert.deepEqual([...url.searchParams.keys()].sort(), ["action", "address", "fromBlock", "module", "offset", "page", "toBlock"]);
  assert.equal(url.searchParams.get("fromBlock"), "153603397");
});

test("other addresses, modules and odd numbers are refused", () => {
  const refused = (fields: Record<string, string>) => "refusal" in logsUpstream(query(fields), POOL);
  assert.ok(refused({ address: "0x0000000000000000000000000000000000000001" }));
  assert.ok(refused({ module: "account" }));
  assert.ok(refused({ action: "txlist" }));
  assert.ok(refused({ fromBlock: "0x10" }));
  assert.ok(refused({ fromBlock: "200", toBlock: "100" }));
  assert.ok(refused({ page: "0" }));
  assert.ok(refused({ page: "21" }));
  assert.ok(refused({ offset: "5000" }));
  assert.ok(!refused({ address: POOL.toLowerCase() }));
});
