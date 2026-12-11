import assert from "node:assert/strict";
import { test } from "node:test";
import { crowdReport } from "../src/crowd.ts";

const own = "0x00000000000000000000000000000000000000aa";
const other = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;

test("unknown while the approved set is not read yet", () => {
  assert.deepEqual(crowdReport([{ label: 1n, depositor: own }], null, own), { approvedDepositors: "unknown", level: "unknown" });
});

test("alone in the pool: a warning that names the agent", () => {
  const report = crowdReport([{ label: 1n, depositor: own }], { labels: [1n], rejected: [] }, own);
  assert.equal(report.approvedDepositors, 1);
  assert.equal(report.level, "thin");
  assert.match(report.warning ?? "", /only wallet/);
});

test("a large crowd carries no warning", () => {
  const deposits = Array.from({ length: 25 }, (_, index) => ({ label: BigInt(index + 1), depositor: other(index + 1) }));
  const report = crowdReport(deposits, { labels: deposits.map((deposit) => deposit.label), rejected: [] }, own);
  assert.equal(report.level, "fine");
  assert.equal("warning" in report, false);
});
