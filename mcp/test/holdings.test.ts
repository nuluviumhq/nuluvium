import assert from "node:assert/strict";
import { test } from "node:test";
import { type Holding, planSellTimes, totalHeld } from "../src/holdings.ts";

const START = 1_800_000_000;

test("sell times start at the start, stay in the window, sorted and apart", () => {
  for (let run = 0; run < 200; run++) {
    const times = planSellTimes(5, 600, START);
    assert.equal(times.length, 5);
    assert.equal(times[0], START);
    for (let index = 1; index < times.length; index++) {
      assert.ok(times[index]! - times[index - 1]! >= 30, `gap ${times[index]! - times[index - 1]!}`);
    }
    assert.ok(times.at(-1)! <= START + 600);
  }
});

test("a short window shrinks the gap instead of overflowing", () => {
  const times = planSellTimes(11, 60, START, 30, () => 0.99);
  assert.equal(times.length, 11);
  assert.ok(times.at(-1)! <= START + 60);
});

test("no sells, one sell, and a fixed random source", () => {
  assert.deepEqual(planSellTimes(0, 600, START), []);
  assert.deepEqual(planSellTimes(1, 600, START), [START]);
  assert.deepEqual(planSellTimes(3, 600, START, 30, () => 0), [START, START + 30, START + 60]);
  assert.deepEqual(planSellTimes(3, 600, START, 30, () => 0.999999), [START, START + 30 + 540, START + 60 + 540]);
});

test("totals add one token over the addresses that hold it", () => {
  const holding = (tokens: Record<string, bigint>): Holding => ({ depositIndex: 0n, piece: 0, address: "0x0000000000000000000000000000000000000001", tokens, usdg: 0n });
  const holdings = [holding({ NVDA: 5n, SPY: 1n }), holding({ NVDA: 7n }), holding({})];
  assert.equal(totalHeld(holdings, "NVDA"), 12n);
  assert.equal(totalHeld(holdings, "SPY"), 1n);
  assert.equal(totalHeld(holdings, "TSLA"), 0n);
});
