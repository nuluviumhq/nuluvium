// Whether the listed stock tokens can trade right now (paused by the issuer, price feed paused, a
// split on its way). Read for every token at once, straight from the chain, never per order: the
// read must not show which token someone is about to trade.

import type { TokenStatus } from "@nuluvium/sdk";
import { browserConfig, sdk } from "./chain";
import { tradableTokens } from "./tokens";

export type { TokenStatus };

/** Status by lowercase token address; null when it cannot be read (then nothing is blocked: the relayer still refuses what would fail). */
export async function readListedTokenStatus(): Promise<Map<string, TokenStatus> | null> {
  try {
    const { publicClientFor, readTokenStatus } = await sdk();
    return await readTokenStatus(publicClientFor(await browserConfig()), tradableTokens().map((token) => token.address));
  } catch {
    return null;
  }
}

/** Throws the reason, for the person, when `symbol` cannot be traded right now. */
export async function requireTradable(symbol: string): Promise<void> {
  const [{ tokenNotices }, status] = await Promise.all([sdk(), readListedTokenStatus()]);
  const token = tradableTokens().find((item) => item.symbol === symbol);
  if (!status || !token) return;
  const blocked = tokenNotices(symbol, status.get(token.address.toLowerCase()), 0).find((notice) => notice.level === "blocked");
  if (blocked) throw new Error(blocked.message);
}
