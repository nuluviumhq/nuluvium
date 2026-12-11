import assert from "node:assert/strict";
import { test } from "node:test";
import { CROWD_FINE_FROM, CROWD_THIN_BELOW, crowdAdvice, crowdOf, type PoolDeposit } from "../src/crowd.ts";

const wallet = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;
const deposits = (count: number, wallets = count): PoolDeposit[] =>
  Array.from({ length: count }, (_, index) => ({ label: BigInt(index + 1), depositor: wallet((index % wallets) + 1) }));
const labels = (count: number) => Array.from({ length: count }, (_, index) => BigInt(index + 1));

test("only approved deposits count, and each wallet once", () => {
  const all: PoolDeposit[] = [
    { label: 1n, depositor: wallet(1) },
    { label: 2n, depositor: wallet(1).toUpperCase().replace("0X", "0x") },
    { label: 3n, depositor: wallet(2) },
    { label: 4n, depositor: wallet(3) },
  ];
  assert.deepEqual(crowdOf(all, [1n, 2n, 3n]), { approvedDeposits: 3, approvedDepositors: 2, includesYou: false });
});

test("includesYou looks at the caller's own depositing wallets, any case", () => {
  assert.equal(crowdOf(deposits(3), labels(3), [wallet(2).toUpperCase().replace("0X", "0x")]).includesYou, true);
  assert.equal(crowdOf(deposits(3), labels(2), [wallet(3)]).includesYou, false);
});

test("no approved deposit: level none", () => {
  const advice = crowdAdvice(crowdOf(deposits(2), []));
  assert.equal(advice.level, "none");
  assert.match(advice.message ?? "", /no crowd/);
});

test("alone in the pool: says the pieces can be traced to you", () => {
  const advice = crowdAdvice(crowdOf(deposits(2, 1), labels(2), [wallet(1)]));
  assert.equal(advice.level, "thin");
  assert.match(advice.message ?? "", /only wallet/);
});

test("one wallet that is not yours: singular wording", () => {
  const advice = crowdAdvice(crowdOf(deposits(1), labels(1), [wallet(9)]));
  assert.equal(advice.level, "thin");
  assert.match(advice.message ?? "", /^Only one wallet has/);
});

test("a few wallets: thin, with the count", () => {
  const advice = crowdAdvice(crowdOf(deposits(CROWD_THIN_BELOW - 1), labels(CROWD_THIN_BELOW - 1)));
  assert.equal(advice.level, "thin");
  assert.match(advice.message ?? "", new RegExp(`Only ${CROWD_THIN_BELOW - 1} wallets`));
});

test("growing from the thin threshold, no warning from the fine threshold", () => {
  assert.equal(crowdAdvice(crowdOf(deposits(CROWD_THIN_BELOW), labels(CROWD_THIN_BELOW))).level, "growing");
  assert.equal(crowdAdvice(crowdOf(deposits(CROWD_FINE_FROM - 1), labels(CROWD_FINE_FROM - 1))).level, "growing");
  const fine = crowdAdvice(crowdOf(deposits(CROWD_FINE_FROM), labels(CROWD_FINE_FROM)));
  assert.equal(fine.level, "fine");
  assert.equal(fine.message, null);
});
