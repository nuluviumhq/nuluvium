import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeFunctionData, encodeAbiParameters, encodeEventTopics, erc20Abi, padHex, zeroHash, type Address, type TransactionReceipt } from "viem";
import { fundingRequest } from "./fundingWindow.ts";
import { delivery, receivedUsdg } from "./usdgFunding.ts";

const usdg = { chainId: 4663, address: "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168" } as const;
const wallet = "0x1111111111111111111111111111111111111111";
const executor = "0x2222222222222222222222222222222222222222";
const context = { userAddress: wallet, beneficiary: wallet, executorAddress: executor, chainId: usdg.chainId, destinationToken: usdg.address } as const;
const amount = 24_000_001n;

test("funding targets the exact shortfall, skips gas-only gaps and lets onboarding suggest an amount", () => {
  assert.equal(fundingRequest(wallet, 999_999n, 25_000_000n, 0n)?.amount, amount);
  assert.equal(fundingRequest(wallet, 25_000_000n, 25_000_000n, 0n), null);
  assert.equal(fundingRequest(wallet, 25_000_001n, 25_000_000n, 0n), null);
  assert.equal(fundingRequest(wallet, 0n, null, 10_000_000n)?.amount, 10_000_000n);
});

test("the only destination call transfers the exact raw USDG amount to the login wallet", () => {
  const calls = delivery(usdg, wallet, amount, amount, context);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].to, usdg.address);
  assert.equal(calls[0].value, 0n);
  assert.deepEqual(decodeFunctionData({ abi: erc20Abi, data: calls[0].data }), { functionName: "transfer", args: [wallet, amount] });
  for (const change of [{ chainId: 46630 }, { destinationToken: executor }, { beneficiary: executor }, { beneficiary: undefined }] as const) {
    assert.throws(() => delivery(usdg, wallet, amount, amount, { ...context, ...change }));
  }
  for (const raw of [amount - 1n, amount + 1n, 0n]) assert.throws(() => delivery(usdg, wallet, amount, raw, context));
});

type ReceiptLog = TransactionReceipt["logs"][number];

function transfer(from: Address, to: Address, value: bigint): ReceiptLog {
  return {
    address: usdg.address,
    topics: [encodeEventTopics({ abi: erc20Abi, eventName: "Transfer" })[0], padHex(from), padHex(to)],
    data: encodeAbiParameters([{ type: "uint256" }], [value]),
    blockHash: zeroHash, blockNumber: 1n, transactionHash: zeroHash, transactionIndex: 0, logIndex: 0, removed: false,
  };
}

test("delivery requires a successful matching USDG Transfer, excluding self-transfers", () => {
  const log = transfer(executor, wallet, amount);
  const paid = (logs: ReceiptLog[]) => receivedUsdg(usdg, { status: "success", logs }, wallet, amount);
  assert.ok(paid([log]));
  assert.equal(receivedUsdg(usdg, { status: "reverted", logs: [log] }, wallet, amount), false);
  assert.equal(paid([]), false);
  assert.equal(paid([{ ...log, address: executor }]), false);
  assert.equal(paid([transfer(wallet, wallet, amount)]), false);
  assert.equal(paid([transfer(wallet, executor, amount)]), false);
  assert.equal(paid([transfer(executor, wallet, amount - 1n)]), false);
});
