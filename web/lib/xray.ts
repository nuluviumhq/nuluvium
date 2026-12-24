// Wallet X-ray: what anyone can work out about an address from public transfers. Pure functions, no
// network and no storage (the reads are in lib/xrayRead.ts).
//
// Rules this file keeps:
// - Tokens are matched by contract address, never by symbol: the chain has fake "NVDA", "USDG" and "ETH".
// - No address is ever labelled as belonging to Nuluvium, neither its contracts nor fresh addresses. A
//   label would point at the people using it and shrink everyone's crowd.
// - A shared link and its image carry the grade and nothing else. Even a shortened address next to a
//   trade count is enough to find one wallet on a public chain.

/** One transfer as alchemy_getAssetTransfers returns it (the fields we use). */
export interface RawTransfer {
  uniqueId: string;
  hash: string;
  from: string;
  to: string | null;
  asset: string | null;
  category: string;
  rawContract: { value: string | null; address: string | null; decimal: string | null };
  metadata: { blockTimestamp: string };
}

export interface KnownToken { symbol: string; name: string; address: string; decimals: number }
export interface Holding { symbol: string; name: string; amount: number; kind: "cash" | "stock" | "other" }
export interface Trade {
  /** Unix seconds. */
  time: number;
  side: "buy" | "sell";
  symbol: string;
  kind: "stock" | "other";
  amount: number;
  /** What it was paid with, or sold for. */
  /** Null when the router paid from its own contract, so the wallet shows only the token. */
  pay: { symbol: string; amount: number } | null;
}
export type Grade = "A" | "B" | "C" | "D" | "F";
export interface Funding { from: string; symbol: string; amount: number; time: number; fromContract: boolean }
export interface Xray {
  address: string;
  isContract: boolean;
  /** False when the wallet has more history than one lookup reads. */
  complete: boolean;
  holdings: Holding[];
  /** Newest first. */
  trades: Trade[];
  tradeCount: number;
  /** Plain-language reads of the history. */
  patterns: string[];
  funding: Funding | null;
  grade: Grade;
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
export const isAddress = (value: unknown): value is string => typeof value === "string" && ADDRESS.test(value);
/** "0x12ab…89ef", for the page itself. */
export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** Symbols come from anyone's contract: keep printable characters only and cut them short. */
export function cleanSymbol(symbol: string | null): string {
  const clean = (symbol ?? "").normalize("NFKC").replace(/[^\p{L}\p{N}$.\-+ ]/gu, "").trim();
  return clean ? Array.from(clean).slice(0, 12).join("") : "Unnamed";
}

const seconds = (transfer: RawTransfer) => Math.floor(Date.parse(transfer.metadata.blockTimestamp) / 1000);
const NATIVE = "native";

interface Asset { key: string; symbol: string; name: string; kind: Holding["kind"]; /** Reuses an official ticker. */ copy?: boolean }

export interface Book {
  usdg: string;
  weth: string;
  stocks: KnownToken[];
}

function assetOf(transfer: RawTransfer, book: Book): Asset | null {
  const contract = transfer.rawContract.address?.toLowerCase();
  if (transfer.category !== "erc20") return { key: NATIVE, symbol: "ETH", name: "Ether", kind: "cash" };
  if (!contract) return null;
  if (contract === book.usdg.toLowerCase()) return { key: contract, symbol: "USDG", name: "Global Dollar", kind: "cash" };
  if (contract === book.weth.toLowerCase()) return { key: contract, symbol: "WETH", name: "Wrapped Ether", kind: "cash" };
  const stock = book.stocks.find((token) => token.address.toLowerCase() === contract);
  if (stock) return { key: contract, symbol: stock.symbol, name: stock.name, kind: "stock" };
  let symbol = cleanSymbol(transfer.asset);
  // A clone that reuses an official ticker must not read as the real stock.
  const copy = ["USDG", "WETH", "ETH", ...book.stocks.map((token) => token.symbol)].includes(symbol.toUpperCase());
  if (copy) symbol = `${symbol} (copy)`;
  return { key: contract, symbol, name: "", kind: "other", copy };
}

/** Token units as a number for display; null when the contract gave no usable amount. */
function amountOf(transfer: RawTransfer): number | null {
  const { value, decimal } = transfer.rawContract;
  if (!value || !decimal) return null;
  const decimals = Number(decimal);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) return null;
  const amount = Number(BigInt(value)) / 10 ** decimals;
  return Number.isFinite(amount) ? amount : null;
}

interface NetMove { time: number; net: Map<string, { asset: Asset; amount: number }> }

/** What each transaction added to and took from the wallet, by transaction hash. */
function netMoves(address: string, transfers: RawTransfer[], book: Book): Map<string, NetMove> {
  const me = address.toLowerCase();
  const seen = new Set<string>();
  const byHash = new Map<string, NetMove>();
  for (const transfer of transfers) {
    if (seen.has(transfer.uniqueId)) continue; // a transfer to oneself is in both lists
    seen.add(transfer.uniqueId);
    const asset = assetOf(transfer, book);
    const amount = amountOf(transfer);
    if (!asset || !amount) continue;
    const entry = byHash.get(transfer.hash) ?? { time: seconds(transfer), net: new Map() };
    byHash.set(transfer.hash, entry);
    const line = entry.net.get(asset.key) ?? { asset, amount: 0 };
    if (transfer.to?.toLowerCase() === me) line.amount += amount;
    if (transfer.from.toLowerCase() === me) line.amount -= amount;
    entry.net.set(asset.key, line);
  }
  return byHash;
}

/** A transaction the wallet sent itself. */
export interface SentTx { hash: string; to: string | null }

/**
 * Some routers pay from a shared contract, so a swap shows only the token coming in or going out. These
 * are the wallet's own transactions that look like that, newest first by contract called. The caller
 * checks a receipt per contract for a swap: a claim or a deposit moves one token too.
 */
export function oneSided(address: string, transfers: RawTransfer[], sent: SentTx[], book: Book): Map<string, string[]> {
  const moves = netMoves(address, transfers, book);
  const byContract = new Map<string, string[]>();
  for (const { hash, to } of sent) {
    const lines = [...(moves.get(hash)?.net.values() ?? [])].filter((line) => line.amount !== 0);
    const contract = to?.toLowerCase();
    if (!contract || lines.length !== 1 || lines[0].asset.kind === "cash" || lines[0].asset.copy) continue;
    if (lines[0].asset.key === contract) continue; // a plain transfer calls the token itself
    byContract.set(contract, [...(byContract.get(contract) ?? []), hash]);
  }
  return byContract;
}

/**
 * Buys and sells: transactions where one token came in and another went out. A token that only arrives
 * (an airdrop, a gift) is not a trade, unless the transaction is in `swaps` (see oneSided). Newest
 * first; `traded` holds the contracts that were traded.
 */
export function readTrades(address: string, transfers: RawTransfer[], book: Book, swaps: ReadonlySet<string> = new Set()): { trades: Trade[]; traded: Map<string, Asset> } {
  const trades: Trade[] = [];
  const traded = new Map<string, Asset>();
  for (const [hash, { time, net }] of netMoves(address, transfers, book)) {
    const lines = [...net.values()].filter((line) => line.amount !== 0);
    const largest = (list: typeof lines) => list.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))[0];
    const tokensIn = lines.filter((line) => line.amount > 0 && line.asset.kind !== "cash");
    // Scam tokens fake a "USDG" payment from the wallet next to a speck of a real token; a clone pays for nothing.
    const tokensOut = lines.filter((line) => line.amount < 0 && line.asset.kind !== "cash" && !line.asset.copy);
    const cashIn = largest(lines.filter((line) => line.amount > 0 && line.asset.kind === "cash"));
    const cashOut = largest(lines.filter((line) => line.amount < 0 && line.asset.kind === "cash"));
    // Token for token reads as a buy of what came in.
    const buy = largest(tokensIn);
    const sell = largest(tokensOut);
    const paid = cashOut ?? sell;
    const unseen = swaps.has(hash) ? null : undefined;
    const line = buy ? { side: "buy" as const, token: buy, pay: paid ?? unseen } : sell ? { side: "sell" as const, token: sell, pay: cashIn ?? unseen } : null;
    if (!line || line.pay === undefined) continue;
    traded.set(line.token.asset.key, line.token.asset);
    if (line.pay && line.pay.asset.kind !== "cash") traded.set(line.pay.asset.key, line.pay.asset);
    trades.push({
      time,
      side: line.side,
      symbol: line.token.asset.symbol,
      kind: line.token.asset.kind === "stock" ? "stock" : "other",
      amount: Math.abs(line.token.amount),
      pay: line.pay && { symbol: line.pay.asset.symbol, amount: Math.abs(line.pay.amount) },
    });
  }
  return { trades: trades.sort((a, b) => b.time - a.time), traded };
}

const HOUR = 3600;
const DAY = 86400;
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** Start of each trading session, oldest first: trades within an hour of the last one count once. */
export function sessions(times: number[]): number[] {
  const starts: number[] = [];
  let last = Number.NEGATIVE_INFINITY;
  for (const time of [...times].sort((a, b) => a - b)) {
    if (time - last > HOUR) starts.push(time);
    last = time;
  }
  return starts;
}

/** The usual gap between sessions, when at least four sessions are evenly spaced; null otherwise. */
export function rhythm(times: number[]): number | null {
  const starts = sessions(times);
  if (starts.length < 4) return null;
  const gaps = starts.slice(1).map((start, index) => start - starts[index]);
  const usual = median(gaps);
  const spread = median(gaps.map((gap) => Math.abs(gap - usual)));
  return spread <= usual * 0.35 ? usual : null;
}

/** The four hours of the day (UTC) that hold at least 60% of the sessions; null when spread out. */
export function usualHours(times: number[]): [number, number] | null {
  const starts = sessions(times);
  // On at least three different days: a few busy hours are not a habit.
  if (starts.length < 5 || new Set(starts.map((start) => Math.floor(start / DAY))).size < 3) return null;
  const hours = starts.map((start) => Math.floor((start % DAY) / HOUR));
  let best = { from: 0, share: 0 };
  for (let from = 0; from < 24; from++) {
    const share = hours.filter((hour) => (hour - from + 24) % 24 < 4).length / hours.length;
    if (share > best.share) best = { from, share };
  }
  return best.share >= 0.6 ? [best.from, (best.from + 4) % 24] : null;
}

/** 1234.5 → "1,230"; 0.012345 → "0.0123": enough to read, no false precision. */
export function shortNumber(value: number): string {
  if (value >= 1e15) return value.toExponential(1);
  if (value > 0 && value < 0.000001) return "under 0.000001";
  return value.toLocaleString("en-US", { maximumSignificantDigits: 3 });
}

const every = (gap: number) => {
  const days = Math.round(gap / DAY);
  const hours = Math.round(gap / HOUR);
  if (hours < 36 && hours >= 20) return "about once a day";
  return hours < 20 ? `about every ${Math.max(hours, 2)} hours` : `about every ${days} days`;
};
const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

export function readPatterns(trades: Trade[], now: number): string[] {
  const lines: string[] = [];
  const buys = new Map<string, number[]>();
  for (const trade of trades) if (trade.side === "buy") buys.set(trade.symbol, [...(buys.get(trade.symbol) ?? []), trade.time]);
  const regular = [...buys]
    .map(([symbol, times]) => ({ symbol, times, gap: rhythm(times) }))
    .filter((entry) => entry.gap !== null)
    .sort((a, b) => b.times.length - a.times.length)[0];
  if (regular?.gap) {
    lines.push(`Buys ${regular.symbol} ${every(regular.gap)}`);
    const next = Math.max(...regular.times) + regular.gap;
    if (next > now && regular.gap >= DAY) {
      const day = new Date(next * 1000).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
      lines.push(`Next ${regular.symbol} buy likely around ${day}`);
    }
  } else if (trades.length >= 3) {
    const counts = new Map<string, number>();
    for (const trade of trades) counts.set(trade.symbol, (counts.get(trade.symbol) ?? 0) + 1);
    const [symbol, count] = [...counts].sort((a, b) => b[1] - a[1])[0];
    if (count >= 3 && count / trades.length >= 0.2) lines.push(`Trades ${symbol} the most: ${count} of ${trades.length} trades`);
  }
  const hours = usualHours(trades.map((trade) => trade.time));
  if (hours) lines.push(`Usually trades between ${clock(hours[0])} and ${clock(hours[1])} UTC`);
  for (const symbol of ["USDG", "ETH"]) {
    const sizes = trades.flatMap((trade) => (trade.pay?.symbol === symbol ? [trade.pay.amount] : []));
    if (sizes.length >= 3 && sizes.length >= trades.length / 2) lines.push(`Typical trade: about ${shortNumber(median(sizes))} ${symbol}`);
  }
  return lines;
}

/** Wallets have no code, or a short EIP-7702 delegation (0xef0100…). */
export const isContractCode = (code: string | null | undefined) => Boolean(code && code !== "0x" && !code.toLowerCase().startsWith("0xef0100"));

/**
 * How easy the wallet is to follow. Points: number of trades (up to 45), a steady rhythm (20), usual
 * hours (15), a visible funding wallet (10), holdings anyone can list (10). F is an open book.
 */
export function gradeOf(input: { trades: Trade[]; holdings: Holding[]; funding: Funding | null }): Grade {
  const times = input.trades.map((trade) => trade.time);
  const symbols = new Set(input.trades.filter((trade) => trade.side === "buy").map((trade) => trade.symbol));
  const steady = [...symbols].some((symbol) => rhythm(input.trades.filter((trade) => trade.side === "buy" && trade.symbol === symbol).map((trade) => trade.time)) !== null);
  const points =
    Math.min(45, Math.round(Math.log2(input.trades.length + 1) * 9)) +
    (steady ? 20 : 0) +
    (usualHours(times) ? 15 : 0) +
    (input.funding && !input.funding.fromContract ? 10 : 0) +
    (input.holdings.some((holding) => holding.kind !== "cash") ? 10 : 0);
  return points >= 65 ? "F" : points >= 50 ? "D" : points >= 35 ? "C" : points >= 20 ? "B" : "A";
}

export const GRADES: Record<Grade, { title: string; line: string }> = {
  A: { title: "Almost nothing to read", line: "Little here for a stranger to follow." },
  B: { title: "Hard to follow", line: "A few traces, no clear habit." },
  C: { title: "Readable with some work", line: "Enough history to start guessing." },
  D: { title: "Easy to follow", line: "Trades and habits are in plain view." },
  F: { title: "An open book", line: "Anyone can follow, copy or front-run this wallet." },
};

const MIN_FUNDING: Record<string, number> = { USDG: 1, ETH: 0.0005, WETH: 0.0005 };

/** The first real money in. Dust is skipped: scammers send tiny amounts to plant an address in a history. */
export function firstFunding(address: string, oldestFirst: RawTransfer[], book: Book): Omit<Funding, "fromContract"> | null {
  for (const transfer of oldestFirst) {
    const asset = assetOf(transfer, book);
    const amount = amountOf(transfer);
    if (!asset || asset.kind !== "cash" || !amount || amount < MIN_FUNDING[asset.symbol]) continue;
    if (transfer.from.toLowerCase() === address.toLowerCase()) continue;
    return { from: transfer.from, symbol: asset.symbol, amount, time: seconds(transfer) };
  }
  return null;
}

export interface Reads {
  address: string;
  incoming: RawTransfer[];
  outgoing: RawTransfer[];
  /** True when older transfers exist beyond the ones read, per direction. */
  moreIn: boolean;
  moreOut: boolean;
  /** Hashes of the wallet's own swaps that show one side only (see oneSided). */
  swaps: ReadonlySet<string>;
  nativeWei: bigint;
  /** Contract (lowercase) → raw balance. */
  balances: Map<string, bigint>;
  isContract: boolean;
  funding: Funding | null;
}

export function buildXray(reads: Reads, book: Book, now: number): Xray {
  const { address, incoming, outgoing } = reads;
  // With a cut-off history, one direction reaches further back than the other. Trades need both, so
  // everything older than the shorter one is left out.
  const oldest = (list: RawTransfer[], more: boolean) => (more && list.length ? Math.min(...list.map(seconds)) + 1 : 0);
  const since = Math.max(oldest(incoming, reads.moreIn), oldest(outgoing, reads.moreOut));
  const { trades, traded } = readTrades(address, [...incoming, ...outgoing].filter((transfer) => seconds(transfer) >= since), book, reads.swaps);

  const holdings: Holding[] = [];
  const add = (asset: Pick<Asset, "symbol" | "name" | "kind">, raw: bigint | undefined, decimals: number) => {
    const amount = Number(raw ?? 0n) / 10 ** decimals;
    if (amount >= 0.000001) holdings.push({ symbol: asset.symbol, name: asset.name, kind: asset.kind, amount });
  };
  for (const token of book.stocks) add({ symbol: token.symbol, name: token.name, kind: "stock" }, reads.balances.get(token.address.toLowerCase()), token.decimals);
  add({ symbol: "USDG", name: "Global Dollar", kind: "cash" }, reads.balances.get(book.usdg.toLowerCase()), 6);
  add({ symbol: "ETH", name: "Ether", kind: "cash" }, reads.nativeWei, 18);
  add({ symbol: "WETH", name: "Wrapped Ether", kind: "cash" }, reads.balances.get(book.weth.toLowerCase()), 18);
  // Other tokens only if the wallet traded them: anyone can send a wallet spam it never asked for.
  const decimals = new Map([...incoming, ...outgoing].map((transfer) => [transfer.rawContract.address?.toLowerCase(), Number(transfer.rawContract.decimal)]));
  for (const [contract, asset] of traded) if (asset.kind === "other") add(asset, reads.balances.get(contract), decimals.get(contract) || 18);

  return {
    address,
    isContract: reads.isContract,
    complete: !reads.moreIn && !reads.moreOut,
    holdings,
    trades: trades.slice(0, 12),
    tradeCount: trades.length,
    patterns: readPatterns(trades, now),
    funding: reads.funding,
    grade: gradeOf({ trades, holdings, funding: reads.funding }),
  };
}
