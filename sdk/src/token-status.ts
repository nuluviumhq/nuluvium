// Whether stock tokens can move right now, read from the tokens themselves.
//
// A Robinhood stock token can be paused by its issuer (alone or all tokens at once); every transfer
// and approval then reverts, so neither buys nor sells can go through. Its price oracle can be paused
// on its own, and a share split or dividend is applied by changing a multiplier at a set time.
//
// Always read all listed tokens in one call: a read of a single token would show the RPC provider
// which one is about to be traded.

import { parseAbi, type Address, type PublicClient } from "viem";

/** Multicall3, at the same address on every chain that has it (Robinhood Chain mainnet and testnet do). */
const MULTICALL3: Address = "0xcA11bde05977b3631167028862bE2a173976CA11";

const stockTokenAbi = parseAbi([
  "function paused() view returns (bool)",
  "function oraclePaused() view returns (bool)",
  "function uiMultiplier() view returns (uint256)",
  "function newUIMultiplier() view returns (uint256)",
  "function effectiveAt() view returns (uint256)",
]);
const READS = ["paused", "oraclePaused", "uiMultiplier", "newUIMultiplier", "effectiveAt"] as const;

export interface TokenStatus {
  /** Transfers are stopped (this token, or every stock token at once). */
  paused: boolean;
  /** The issuer's price feed is paused; the token still trades on Uniswap. */
  oraclePaused: boolean;
  /** A split or dividend adjustment that has not taken effect yet (unix seconds; multipliers have 18 decimals). */
  multiplierChange?: { from: bigint; to: bigint; at: number };
}

/**
 * Status by lowercase token address. A read a token does not answer (the testnet mock stock has none
 * of these functions) counts as "not paused". Throws when the call itself fails.
 */
export async function readTokenStatus(client: PublicClient, tokens: readonly Address[], now = Math.floor(Date.now() / 1000)): Promise<Map<string, TokenStatus>> {
  const results = await client.multicall({
    multicallAddress: MULTICALL3,
    allowFailure: true,
    batchSize: 0, // one eth_call for everything
    contracts: tokens.flatMap((address) => READS.map((functionName) => ({ address, abi: stockTokenAbi, functionName }) as const)),
  });
  // With allowFailure, viem reports a failed RPC request as a failure of every read: tell it apart.
  const requestFailed = results.find((result) => result.status === "failure" && /HttpRequest|Timeout|RpcRequest/.test(nameChain(result.error)));
  if (requestFailed) throw requestFailed.error;

  return new Map(
    tokens.map((address, index) => {
      const [paused, oraclePaused, from, to, effectiveAt] = results.slice(index * READS.length, (index + 1) * READS.length).map((result) => result.result);
      const status: TokenStatus = { paused: paused === true, oraclePaused: oraclePaused === true };
      if (typeof from === "bigint" && typeof to === "bigint" && typeof effectiveAt === "bigint" && to !== from && effectiveAt > BigInt(now)) {
        status.multiplierChange = { from, to, at: Number(effectiveAt) };
      }
      return [address.toLowerCase(), status] as const;
    }),
  );
}

/** Names of an error and its causes. */
function nameChain(error: unknown): string {
  const names: string[] = [];
  for (let current = error as { name?: string; cause?: unknown } | undefined; current && names.length < 10; current = current.cause as typeof current) names.push(current.name ?? "");
  return names.join(" ");
}

export interface TokenNotice {
  /** `blocked`: cannot be traded now. `warning` and `info` never stop an order. */
  level: "blocked" | "warning" | "info";
  message: string;
}

const clock = (at: number) => `${new Date(at * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`;

/** What to tell someone who trades `symbol` between now and `until` (unix seconds). */
export function tokenNotices(symbol: string, status: TokenStatus | undefined, until: number): TokenNotice[] {
  if (!status) return [];
  if (status.paused) return [{ level: "blocked", message: `${symbol} is paused by its issuer right now, so nobody can buy, sell or move it. Try again once it is unpaused.` }];
  const notices: TokenNotice[] = [];
  if (status.oraclePaused) {
    notices.push({ level: "warning", message: `The issuer has paused the price feed of ${symbol}. It still trades on Uniswap, where the price may be off.` });
  }
  const change = status.multiplierChange;
  if (change && change.at <= until) {
    notices.push({
      level: "info",
      message: `A split or dividend adjustment of ${symbol} takes effect at ${clock(change.at)}, during this order. The price per token may jump; the value you hold does not change by it.`,
    });
  }
  return notices;
}
