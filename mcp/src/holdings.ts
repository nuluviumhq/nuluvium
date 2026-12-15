// Holdings and sells. Every buy piece lands on its own fresh address, so a position is spread over
// many addresses. Deposit i's k-th private withdrawal went to freshAccount(keys, i, k): the list of
// addresses comes from the notes on chain alone (also pieces sent from the web app with the same keys).
//
// A sell is done per address: each fresh address sells its own tokens for USDG through the relayer
// (gasless, the relayer takes its fee from the USDG), and the USDG stays on that address. Sells of
// one request go out at random times inside a window, so they do not land together and link the
// addresses to each other.

import { parseAbi, type Address, type PublicClient } from "viem";
import { freshAccount, recoverNotes, type NetworkConfig, type UserKeys } from "../../sdk/src/index.ts";
import type { TradableToken } from "./networks.ts";

/** Multicall3, at the same address on every chain that has it (Robinhood Chain mainnet and testnet do). */
const MULTICALL3: Address = "0xcA11bde05977b3631167028862bE2a173976CA11";
const balanceAbi = parseAbi(["function balanceOf(address owner) view returns (uint256)"]);

export interface Holding {
  depositIndex: bigint;
  /** The k-th private withdrawal of the deposit went to this address. */
  piece: number;
  address: Address;
  /** Stock token balances by symbol, in token units (zero balances left out). */
  tokens: Record<string, bigint>;
  /** USDG left on the address (from sells), in USDG units. */
  usdg: bigint;
}

/** Every fresh address of these keys that holds a tradable token or USDG. */
export async function readHoldings(
  client: PublicClient,
  config: NetworkConfig,
  keys: UserKeys,
  tokens: TradableToken[],
): Promise<{ holdings: Holding[]; emptyAddresses: number }> {
  const { spendable, spent } = await recoverNotes(client, config, keys);
  const places = [...spendable, ...spent].flatMap((note) =>
    Array.from({ length: note.withdrawals }, (_, piece) => ({
      depositIndex: note.depositIndex,
      piece,
      address: freshAccount(keys, note.depositIndex, piece).address,
    })),
  );
  if (places.length === 0) return { holdings: [], emptyAddresses: 0 };

  // One multicall: every token plus USDG for every address.
  const assets = [...tokens.map((token) => token.address), config.usdg];
  const results = (await client.multicall({
    multicallAddress: MULTICALL3,
    allowFailure: false,
    contracts: places.flatMap((place) =>
      assets.map((asset) => ({ address: asset, abi: balanceAbi, functionName: "balanceOf" as const, args: [place.address] as const })),
    ),
  })) as bigint[];

  const holdings = places.map((place, index) => {
    const row = results.slice(index * assets.length, (index + 1) * assets.length);
    const held = tokens.flatMap((token, column) => (row[column]! > 0n ? [[token.symbol, row[column]!] as const] : []));
    return { ...place, tokens: Object.fromEntries(held), usdg: row[assets.length - 1]! };
  });
  const withSomething = holdings.filter((holding) => holding.usdg > 0n || Object.keys(holding.tokens).length > 0);
  return { holdings: withSomething, emptyAddresses: holdings.length - withSomething.length };
}

/** Total of one token over all holdings. */
export function totalHeld(holdings: Holding[], symbol: string): bigint {
  return holdings.reduce((sum, holding) => sum + (holding.tokens[symbol] ?? 0n), 0n);
}

/**
 * Unix times for `count` sells spread at random over `windowSeconds` from `start`, sorted, at least
 * `minGapSeconds` apart where the window allows. One sell goes at `start`.
 */
export function planSellTimes(
  count: number,
  windowSeconds: number,
  start: number,
  minGapSeconds = 30,
  random: () => number = Math.random,
): number[] {
  if (count <= 0) return [];
  if (count === 1) return [start];
  const gap = Math.min(minGapSeconds, Math.floor(windowSeconds / (count - 1)));
  // Spread the free time (window less the fixed gaps) at random between the sells.
  const free = Math.max(0, windowSeconds - gap * (count - 1));
  const cuts = Array.from({ length: count - 1 }, () => Math.floor(random() * (free + 1))).sort((a, b) => a - b);
  return Array.from({ length: count }, (_, index) => (index === 0 ? start : start + cuts[index - 1]! + gap * index));
}
