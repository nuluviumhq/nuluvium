import { createPublicClient, createWalletClient, defineChain, http, parseAbi, parseEventLogs, type AbiEvent, type Account, type PublicClient, type WalletClient } from "viem";
import type { NetworkConfig } from "./config.ts";

export const poolAbi = parseAbi([
  "event Deposited(address indexed _depositor, uint256 _commitment, uint256 _label, uint256 _value, uint256 _precommitmentHash)",
  "event Withdrawn(address indexed _processooor, uint256 _value, uint256 _spentNullifier, uint256 _newCommitment)",
  "event Ragequit(address indexed _ragequitter, uint256 _commitment, uint256 _label, uint256 _value)",
  "event LeafInserted(uint256 _index, uint256 _leaf, uint256 _root)",
  "function currentRoot() view returns (uint256)",
]);

export const entrypointAbi = parseAbi([
  "function deposit(address asset, uint256 value, uint256 precommitment) returns (uint256)",
  "function latestRoot() view returns (uint256)",
  "event RootUpdated(uint256 _root, string _ipfsCID, uint256 _timestamp)",
]);

export const erc20Abi = parseAbi([
  "function balanceOf(address owner) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function nonces(address owner) view returns (uint256)",
  "function eip712Domain() view returns (bytes1 fields, string name, string version, uint256 chainId, address verifyingContract, bytes32 salt, uint256[] extensions)",
  "function name() view returns (string)",
  "function version() view returns (string)",
  "function DOMAIN_SEPARATOR() view returns (bytes32)",
]);

export function chainFor(config: NetworkConfig) {
  return defineChain({
    id: config.chainId,
    name: "Robinhood Chain",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [config.rpcUrl] } },
  });
}

export function publicClientFor(config: NetworkConfig): PublicClient {
  return createPublicClient({ chain: chainFor(config), transport: http(config.rpcUrl, { timeout: 30_000, retryCount: 2 }) });
}

/** A wallet client that signs locally with `account` and sends through the network's RPC. */
export function walletClientFor(config: NetworkConfig, account: Account): WalletClient {
  return createWalletClient({ account, chain: chainFor(config), transport: http(config.rpcUrl, { timeout: 30_000, retryCount: 2 }) });
}

type PoolEventName = "Deposited" | "Withdrawn" | "Ragequit" | "LeafInserted";

export interface PoolLog {
  eventName: PoolEventName;
  args: Record<string, bigint | `0x${string}`>;
  blockNumber: bigint;
  logIndex: number;
  transactionHash: `0x${string}`;
}

/** Parallel requests per scan: fast enough in a browser, gentle on the RPC. */
const SCAN_CONCURRENCY = 4;

/** With a logs API, the newest blocks still come from the RPC, so an explorer running behind the chain misses nothing. */
const RPC_TAIL_CHUNKS = 3n;
/** Logs per page of an Etherscan-compatible logs API (its maximum). */
const API_PAGE_SIZE = 1000;
/** Pages read before giving up on the API (and falling back to the RPC). */
const API_MAX_PAGES = 20;

type Hex = `0x${string}`;

interface ApiLog {
  address: Hex;
  topics: Array<Hex | null>;
  data: Hex;
  blockNumber: string;
  logIndex: string;
  transactionHash: Hex;
  transactionIndex: string;
}

/** A hex ("0x2") or decimal ("2") number from an explorer API. */
const apiNumber = (value: string): bigint => BigInt(value === "0x" || value === "" ? "0" : value);

/**
 * The pool's logs of `events` in [fromBlock, toBlock] from an Etherscan-compatible logs API
 * (config.logsApiUrl), decoded like viem's getLogs. Throws when the API fails or answers oddly.
 */
export async function poolLogsFromApi(config: NetworkConfig, events: AbiEvent[], fromBlock: bigint, toBlock: bigint): Promise<PoolLog[]> {
  if (!config.logsApiUrl) throw new Error("No logs API configured");
  const raw: ApiLog[] = [];
  for (let page = 1; ; page++) {
    if (page > API_MAX_PAGES) throw new Error("Logs API: too many pages");
    const url = new URL(config.logsApiUrl);
    const query = { module: "logs", action: "getLogs", address: config.pool, fromBlock: fromBlock.toString(), toBlock: toBlock.toString(), page: String(page), offset: String(API_PAGE_SIZE) };
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`Logs API answered ${response.status}`);
    const body = (await response.json()) as { status?: string; message?: string; result?: unknown };
    // Etherscan-style APIs answer an empty range with status "0" and "No records found".
    if (body.status === "0" && /no (records|logs) found/i.test(body.message ?? "")) break;
    if (body.status !== "1" || !Array.isArray(body.result)) throw new Error(`Logs API error: ${body.message ?? "unknown"}`);
    raw.push(...(body.result as ApiLog[]));
    if (body.result.length < API_PAGE_SIZE) break;
  }
  const inRange = raw.filter((log) => {
    const block = apiNumber(log.blockNumber);
    return log.address.toLowerCase() === config.pool.toLowerCase() && block >= fromBlock && block <= toBlock;
  });
  // Pages can overlap when new logs arrive between requests: keep each log once.
  const unique = [...new Map(inRange.map((log) => [`${log.transactionHash}:${apiNumber(log.logIndex)}`, log])).values()];
  const decoded = parseEventLogs({
    abi: events,
    strict: true,
    logs: unique.map((log) => ({
      address: log.address,
      topics: log.topics.filter((topic): topic is Hex => topic !== null) as [Hex, ...Hex[]],
      data: log.data,
      blockNumber: apiNumber(log.blockNumber),
      logIndex: Number(apiNumber(log.logIndex)),
      transactionHash: log.transactionHash,
      transactionIndex: Number(apiNumber(log.transactionIndex)),
      blockHash: null,
      removed: false,
    })),
  });
  return decoded as unknown as PoolLog[];
}

/**
 * Logs of the given pool events since the deployment, in chain order. With config.logsApiUrl the
 * older history comes from that API; the rest of the range is cut into chunks the RPC accepts,
 * fetched a few at a time, all event types in one request each.
 */
export async function poolLogs(client: PublicClient, config: NetworkConfig, eventNames: PoolEventName[]): Promise<PoolLog[]> {
  const events = poolAbi.filter((item) => item.type === "event" && eventNames.includes(item.name as PoolEventName)) as AbiEvent[];
  const latest = await client.getBlockNumber();
  let rpcStart = config.deployBlock;
  let fromApi: PoolLog[] = [];
  const tailStart = latest - RPC_TAIL_CHUNKS * config.logChunk + 1n;
  if (config.logsApiUrl && tailStart > config.deployBlock) {
    try {
      fromApi = await poolLogsFromApi(config, events, config.deployBlock, tailStart - 1n);
      rpcStart = tailStart;
    } catch {
      // API down or odd answer: scan the whole range from the RPC, as without an API.
    }
  }
  const ranges: Array<[bigint, bigint]> = [];
  for (let from = rpcStart; from <= latest; from += config.logChunk) {
    ranges.push([from, from + config.logChunk - 1n < latest ? from + config.logChunk - 1n : latest]);
  }
  const chunks: PoolLog[][] = new Array(ranges.length);
  let next = 0;
  const worker = async () => {
    while (next < ranges.length) {
      const index = next++;
      const [fromBlock, toBlock] = ranges[index]!;
      chunks[index] = (await client.getLogs({ address: config.pool, events, fromBlock, toBlock, strict: true })) as unknown as PoolLog[];
    }
  };
  await Promise.all(Array.from({ length: Math.min(SCAN_CONCURRENCY, ranges.length) }, worker));
  return [...fromApi, ...chunks.flat()].sort((a, b) => (a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1));
}

/** All logs of one pool event since the deployment, in chain order. */
export function poolEvents(client: PublicClient, config: NetworkConfig, eventName: PoolEventName): Promise<PoolLog[]> {
  return poolLogs(client, config, [eventName]);
}
