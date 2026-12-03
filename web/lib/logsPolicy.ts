// What /api/logs forwards to the testnet explorer's logs API (Blockscout, Etherscan-compatible),
// and why. The app reads the pool's older history there in practice mode: the testnet RPC serves
// only 10,000 blocks per log query (lib/rpcPolicy.ts), so a full scan took about 700 requests.
// Only our pool's logs, in pages of at most 1,000; explorer data is public, nothing is stored.

/** The testnet explorer's API (Blockscout). Reached from the Worker, so it works where *.robinhood.com is blocked. */
export const TESTNET_LOGS_API = "https://explorer.testnet.chain.robinhood.com/api";

const MAX_OFFSET = 1000;
const MAX_PAGE = 20;
const BLOCK = /^\d{1,12}$/;
const SMALL = /^\d{1,4}$/;

/**
 * The upstream URL for a request's query, or the reason it is refused. `pool` is the only address
 * whose logs are served.
 */
export function logsUpstream(query: URLSearchParams, pool: string): { url: string } | { refusal: string } {
  if (query.get("module") !== "logs" || query.get("action") !== "getLogs") return { refusal: "only module=logs&action=getLogs" };
  if (query.get("address")?.toLowerCase() !== pool.toLowerCase()) return { refusal: "logs are only served for the Nuluvium pool" };
  const fromBlock = query.get("fromBlock") ?? "";
  const toBlock = query.get("toBlock") ?? "";
  if (!BLOCK.test(fromBlock) || !BLOCK.test(toBlock) || BigInt(fromBlock) > BigInt(toBlock)) return { refusal: "fromBlock and toBlock must be block numbers, in order" };
  const page = query.get("page") ?? "1";
  const offset = query.get("offset") ?? String(MAX_OFFSET);
  if (!SMALL.test(page) || Number(page) < 1 || Number(page) > MAX_PAGE) return { refusal: `page must be 1 to ${MAX_PAGE}` };
  if (!SMALL.test(offset) || Number(offset) < 1 || Number(offset) > MAX_OFFSET) return { refusal: `offset must be 1 to ${MAX_OFFSET}` };

  // Rebuilt from the checked values only: nothing else from the visitor's query reaches the explorer.
  const url = new URL(TESTNET_LOGS_API);
  for (const [key, value] of Object.entries({ module: "logs", action: "getLogs", address: pool, fromBlock, toBlock, page, offset })) {
    url.searchParams.set(key, value);
  }
  return { url: url.toString() };
}
