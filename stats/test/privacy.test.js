import assert from "node:assert/strict";
import { test } from "node:test";
import { countDepositors, withholdDetail } from "../src/privacy.js";
import { addEvent, emptyTotals, summarize } from "../src/totals.js";

const USDG = "0x00000000000000000000000000000000000000Aa";
const NVDA = "0x00000000000000000000000000000000000000Bb";
const NOW = 1_800_000_000;
const context = { usdg: USDG, now: NOW };

function totalsWith(depositors) {
  const totals = emptyTotals(0n);
  depositors.forEach((depositor, index) => {
    addEvent(totals, { type: "deposit", label: BigInt(index + 1), depositor, value: 5_000_000n }, context);
  });
  addEvent(totals, { type: "swap", tokenIn: USDG, tokenOut: NVDA, amountIn: 3_000_000n, amountOut: 1n, fee: 100_000n, time: NOW - 60 }, context);
  return totals;
}

test("depositors are counted once per address, in any letter case", () => {
  const totals = totalsWith(["0x1111111111111111111111111111111111111111", "0x1111111111111111111111111111111111111111", "0xABCDEF0000000000000000000000000000000000"]);
  assert.equal(countDepositors(totals), 2);
});

test("below the threshold: windows, token split and piece sizes are withheld, all-time totals stay", () => {
  const totals = totalsWith(["0x1111111111111111111111111111111111111111"]);
  const summary = summarize(totals, { symbols: { [NVDA.toLowerCase()]: "NVDA" }, approvedSet: null, now: NOW });
  const shown = withholdDetail(summary, { depositors: countDepositors(totals), minDepositors: 5 });
  assert.deepEqual(shown.detail, { shown: false, minDepositors: 5 });
  assert.equal(shown.routed["24h"], null);
  assert.equal(shown.routed["7d"], null);
  assert.equal(shown.routed.all.byToken, null);
  assert.equal(shown.pieceSizes, null);
  assert.equal(shown.routed.all.pieces, 1);
  assert.equal(shown.routed.all.usdg, 3_000_000n);
  assert.equal(shown.flows.deposited, 5_000_000n);
  // the input is not changed
  assert.equal(summary.routed["24h"].pieces, 1);
  assert.equal(JSON.stringify(shown, (_key, value) => (typeof value === "bigint" ? value.toString() : value)).includes("0x1111"), false);
});

test("at the threshold (and with no threshold) everything is shown", () => {
  const totals = totalsWith(["0x1111111111111111111111111111111111111111", "0x2222222222222222222222222222222222222222"]);
  const summary = summarize(totals, { symbols: {}, approvedSet: null, now: NOW });
  assert.deepEqual(withholdDetail(summary, { depositors: 2, minDepositors: 2 }), { ...summary, detail: { shown: true, minDepositors: 2 } });
  assert.equal(withholdDetail(summary, { depositors: 0, minDepositors: 0 }).detail.shown, true);
});
