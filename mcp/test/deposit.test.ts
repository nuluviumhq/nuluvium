import assert from "node:assert/strict";
import { test } from "node:test";
import { NETWORKS } from "../src/networks.ts";
import { MIN_GAS_WEI, depositProblem, formatUsdg } from "../src/deposit.ts";

const wallet = "0x0000000000000000000000000000000000000001";
const funded = { usdg: 2_000n * 1_000_000n, eth: MIN_GAS_WEI };
const TESTNET_CAP = NETWORKS["robinhood-testnet"]!.depositCap!;

test("a funded deposit inside the caps can go ahead", () => {
  assert.equal(depositProblem(5_000_000n, funded, wallet), null);
  assert.equal(depositProblem(TESTNET_CAP, funded, wallet, { cap: TESTNET_CAP }), null);
});

test("amounts outside the caps are refused", () => {
  assert.match(depositProblem(999_999n, funded, wallet)!, /smallest deposit is 1 USDG/);
  assert.match(depositProblem(TESTNET_CAP + 1n, funded, wallet, { cap: TESTNET_CAP })!, /capped at 1,000 USDG/);
});

test("mainnet has no deposit cap; testnet keeps 1,000 USDG", () => {
  assert.equal(NETWORKS["robinhood-mainnet"]!.depositCap, undefined);
  assert.equal(TESTNET_CAP, 1_000n * 1_000_000n);
  const large = 5_000n * 1_000_000n;
  assert.equal(depositProblem(large, { usdg: large, eth: MIN_GAS_WEI }, wallet, { cap: NETWORKS["robinhood-mainnet"]!.depositCap }), null);
});

test("an underfunded wallet gets told what to send and where", () => {
  const noUsdg = depositProblem(5_000_000n, { usdg: 2_500_000n, eth: MIN_GAS_WEI }, wallet)!;
  assert.match(noUsdg, /holds 2\.5 USDG, less than 5\./);
  assert.ok(noUsdg.includes(wallet));
  const noGas = depositProblem(5_000_000n, { usdg: funded.usdg, eth: 0n }, wallet, { faucet: "https://faucet.example" })!;
  assert.match(noGas, /no ETH for gas/);
  assert.ok(noGas.includes("https://faucet.example"));
});

test("USDG units format without trailing zeros", () => {
  assert.equal(formatUsdg(5_000_000n), "5");
  assert.equal(formatUsdg(2_500_000n), "2.5");
  assert.equal(formatUsdg(1n), "0.000001");
});
