// Run: node --test lib/xray.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type Book, buildXray, cleanSymbol, firstFunding, gradeOf, isAddress, isContractCode, oneSided, type RawTransfer, type Reads, readPatterns, readTrades, rhythm, shortNumber, type Trade, usualHours } from "./xray.ts";

const ME = `0x${"11".repeat(20)}`;
const POOL = `0x${"22".repeat(20)}`;
const FRIEND = `0x${"33".repeat(20)}`;
const MEME = `0x${"44".repeat(20)}`;
const FAKE = `0x${"55".repeat(20)}`;
const book: Book = {
  usdg: `0x${"aa".repeat(20)}`,
  weth: `0x${"bb".repeat(20)}`,
  stocks: [{ symbol: "NVDA", name: "NVIDIA", address: `0x${"CC".repeat(20)}`, decimals: 18 }],
};
const NVDA = book.stocks[0].address.toLowerCase();
const DAY = 86400;
const START = Date.UTC(2026, 10, 2, 14) / 1000; // Monday 2 Nov 2026, 14:00 UTC

let id = 0;
function move(hash: string, from: string, to: string, contract: string | null, amount: number, time = START, symbol = "X"): RawTransfer {
  const decimals = contract === book.usdg ? 6 : 18;
  return {
    uniqueId: `${hash}:${id++}`, hash, from, to, asset: symbol, category: contract ? "erc20" : "external",
    rawContract: { value: `0x${BigInt(Math.round(amount * 1e6)) * 10n ** BigInt(decimals - 6) === 0n ? "0" : (BigInt(Math.round(amount * 1e6)) * 10n ** BigInt(decimals - 6)).toString(16)}`, address: contract, decimal: `0x${decimals.toString(16)}` },
    metadata: { blockTimestamp: new Date(time * 1000).toISOString() },
  };
}
const buyNvda = (hash: string, time: number, usdg = 120) => [move(hash, ME, POOL, book.usdg, usdg, time), move(hash, POOL, ME, NVDA, 1, time)];
const trade = (time: number, extra: Partial<Trade> = {}): Trade => ({ time, side: "buy", symbol: "NVDA", kind: "stock", amount: 1, pay: { symbol: "USDG", amount: 100 }, ...extra });
const reads = (extra: Partial<Reads> = {}): Reads => ({ address: ME, incoming: [], outgoing: [], moreIn: false, moreOut: false, swaps: new Set(), nativeWei: 0n, balances: new Map(), isContract: false, funding: null, ...extra });

test("reads buys and sells, paid in USDG or ETH", () => {
  const { trades } = readTrades(ME, [
    ...buyNvda("0x1", START),
    move("0x2", ME, POOL, NVDA, 1, START + 60), move("0x2", POOL, ME, null, 0.05, START + 60),
  ], book);
  assert.deepEqual(trades.map((entry) => [entry.side, entry.symbol, entry.pay?.symbol, entry.pay?.amount]), [["sell", "NVDA", "ETH", 0.05], ["buy", "NVDA", "USDG", 120]]);
});

test("change returned in the same transaction is taken off the price", () => {
  const { trades } = readTrades(ME, [...buyNvda("0x1", START, 100), move("0x1", POOL, ME, book.usdg, 10)], book);
  assert.equal(trades[0].pay?.amount, 90);
});

test("airdrops and plain payments are not trades", () => {
  const { trades } = readTrades(ME, [move("0x1", FRIEND, ME, MEME, 1000), move("0x2", ME, FRIEND, book.usdg, 50)], book);
  assert.equal(trades.length, 0);
});

test("a swap paid from the router's own contract counts, a plain transfer or an airdrop does not", () => {
  const ROUTER = `0x${"66".repeat(20)}`;
  const moves = [move("0x1", POOL, ME, MEME, 1000), move("0x2", ME, POOL, MEME, 400, START + 60), move("0x3", ME, FRIEND, MEME, 5), move("0x4", FRIEND, ME, MEME, 7), ...buyNvda("0x5", START)];
  const sent = [{ hash: "0x5", to: ROUTER }, { hash: "0x3", to: MEME }, { hash: "0x2", to: ROUTER }, { hash: "0x1", to: ROUTER }];
  const found = oneSided(ME, moves, sent, book);
  assert.deepEqual([...found], [[ROUTER, ["0x2", "0x1"]]]);
  const { trades } = readTrades(ME, moves, book, new Set(found.get(ROUTER)));
  assert.deepEqual(trades.map((entry) => [entry.side, entry.symbol, entry.pay?.symbol]), [["sell", "X", undefined], ["buy", "X", undefined], ["buy", "NVDA", "USDG"]]);
  assert.equal(readTrades(ME, moves, book).trades.length, 1);
});

test("a clone of an official ticker is marked, whatever its symbol says", () => {
  const { trades } = readTrades(ME, [move("0x1", ME, POOL, book.usdg, 5), move("0x1", POOL, ME, FAKE, 1, START, "N\u206FV\u206FDA")], book);
  assert.equal(trades[0].symbol, "NVDA (copy)");
  assert.equal(trades[0].kind, "other");
  // A fake USDG is not money.
  assert.equal(readTrades(ME, [move("0x2", ME, POOL, FAKE, 5, START, "USDG")], book).trades.length, 0);
});

test("a faked payment in a cloned USDG is not a trade", () => {
  const { trades } = readTrades(ME, [move("0x1", ME, FRIEND, FAKE, 6660, START, "USDG"), move("0x1", FRIEND, ME, NVDA, 0.00004)], book);
  assert.equal(trades.length, 0);
});

test("symbols from strangers are cleaned and cut", () => {
  assert.equal(cleanSymbol("<b>visit evil.com/claim</b>").length <= 12, true);
  assert.equal(/[<>/]/.test(cleanSymbol("<b>x</b>")), false);
  assert.equal(cleanSymbol(null), "Unnamed");
});

test("rhythm needs four evenly spaced sessions", () => {
  assert.equal(rhythm([0, 3, 6, 9].map((days) => START + days * DAY)), 3 * DAY);
  assert.equal(rhythm([0, 3, 6].map((days) => START + days * DAY)), null);
  assert.equal(rhythm([0, 1, 9, 11, 30].map((days) => START + days * DAY)), null);
  // Four trades in one sitting are one session, not a rhythm.
  assert.equal(rhythm([0, 60, 120, 180].map((offset) => START + offset)), null);
});

test("usual hours, also across midnight", () => {
  assert.deepEqual(usualHours([0, 1, 2, 3, 4].map((days) => START + days * DAY)), [11, 15]);
  const late = Date.UTC(2026, 10, 2, 23) / 1000;
  const hours = usualHours([late, late + DAY + 2 * 3600, late + 2 * DAY, late + 3 * DAY + 2 * 3600, late + 4 * DAY]);
  assert.deepEqual(hours, [22, 2]);
  // Busy for six hours on one day only.
  assert.equal(usualHours([0, 1, 2, 3, 4].map((hour) => START + hour * 3700)), null);
  assert.equal(usualHours([0, 5, 10, 15, 20].map((hour, index) => START + index * DAY + hour * 3600)), null);
});

test("patterns in plain words, and no prediction once the date has passed", () => {
  const trades = [0, 3, 6, 9, 12].map((days) => trade(START + days * DAY));
  const lines = readPatterns(trades, START + 13 * DAY);
  assert.ok(lines.includes("Buys NVDA about every 3 days"), lines.join("|"));
  assert.ok(lines.includes("Next NVDA buy likely around Tuesday 17 Nov"), lines.join("|"));
  assert.ok(lines.includes("Typical trade: about 100 USDG"));
  assert.equal(readPatterns(trades, START + 60 * DAY).some((line) => line.startsWith("Next")), false);
  assert.deepEqual(readPatterns([trade(START)], START), []);
});

test("grades run from nothing to read (A) to an open book (F)", () => {
  const stock = [{ symbol: "NVDA", name: "NVIDIA", amount: 1, kind: "stock" as const }];
  const funding = { from: FRIEND, symbol: "USDG", amount: 100, time: START, fromContract: false };
  assert.equal(gradeOf({ trades: [], holdings: [], funding: null }), "A");
  assert.equal(gradeOf({ trades: [], holdings: stock, funding: null }), "A");
  assert.equal(gradeOf({ trades: [trade(START), trade(START + DAY)], holdings: [], funding }), "B");
  assert.equal(gradeOf({ trades: Array.from({ length: 12 }, (_, index) => trade(START + index * 3 * DAY)), holdings: stock, funding }), "F");
});

test("the first funding skips dust and fake tokens", () => {
  const found = firstFunding(ME, [move("0x1", FAKE, ME, book.usdg, 0.00004), move("0x2", FAKE, ME, FAKE, 500, START, "USDG"), move("0x3", FRIEND, ME, book.usdg, 200)], book);
  assert.equal(found?.from, FRIEND);
});

test("a cut-off history drops the part where only one direction was read", () => {
  const old = buyNvda("0x1", START);
  const recent = buyNvda("0x2", START + 10 * DAY);
  const xray = buildXray(reads({ incoming: [recent[1]], outgoing: [recent[0], old[0], move("0x3", ME, FRIEND, book.usdg, 1, START - DAY)], moreOut: true }), book, START);
  assert.equal(xray.complete, false);
  assert.equal(xray.tradeCount, 1);
});

test("spam a wallet never traded is not listed as a holding", () => {
  const xray = buildXray(reads({ incoming: [move("0x1", FRIEND, ME, MEME, 1000)], balances: new Map([[MEME, 10n ** 21n], [NVDA, 2n * 10n ** 18n]]) }), book, START);
  assert.deepEqual(xray.holdings.map((holding) => holding.symbol), ["NVDA"]);
});

test("a wallet with an EIP-7702 delegation is still a wallet", () => {
  assert.equal(isContractCode("0x"), false);
  assert.equal(isContractCode(`0xef0100${"12".repeat(20)}`), false);
  assert.equal(isContractCode("0x6080"), true);
});

test("addresses and numbers", () => {
  assert.equal(isAddress(ME), true);
  for (const bad of ["", "0x12", `${ME}0`, null, 5, ME.replace("0x", "")]) assert.equal(isAddress(bad), false);
  assert.equal(shortNumber(1234.5), "1,230");
  assert.equal(shortNumber(0.0123456), "0.0123");
});

// Hard rule: a Nuluvium address looks like any other wallet, so no X-ray file may know our contracts.
test("no X-ray file names a Nuluvium contract", () => {
  const files = ["./xray.ts", "./xrayRead.ts", "../components/WalletXray.tsx", "../app/(site)/x-ray/read/route.ts"];
  for (const file of files) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.equal(/ROBINHOOD_MAINNET\.(router|pool|entrypoint|previousRouters)|OWNER_SAFE|routed (through|by|with) Nuluvium|_CONTRACTS/i.test(source), false, file);
  }
});
