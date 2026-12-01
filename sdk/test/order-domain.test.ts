// The order signature must match the Router's EIP-712 domain: version "2" on testnet (Router v2),
// "1" on mainnet phase C (Router v1). A wrong version would make every piece revert.
import assert from "node:assert/strict";
import { test } from "node:test";
import { recoverTypedDataAddress } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { ROBINHOOD_MAINNET, ROBINHOOD_TESTNET } from "../src/config.ts";
import { signOrder } from "../src/relayer.ts";

const account = mnemonicToAccount("test test test test test test test test test test test junk");
const order = {
  owner: account.address,
  tokenIn: ROBINHOOD_MAINNET.usdg,
  tokenOut: "0x0000000000000000000000000000000000000001" as const,
  amountIn: 10_000_000n,
  minAmountOut: 1n,
  maxFee: 100_000n,
  nonce: 7n,
  deadline: 2_000_000_000n,
};
const types = {
  Order: [
    { name: "owner", type: "address" },
    { name: "tokenIn", type: "address" },
    { name: "tokenOut", type: "address" },
    { name: "amountIn", type: "uint256" },
    { name: "minAmountOut", type: "uint256" },
    { name: "maxFee", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

for (const [config, version] of [[ROBINHOOD_TESTNET, "2"], [ROBINHOOD_MAINNET, "1"]] as const) {
  test(`order signed for chain ${config.chainId} uses Router domain version ${version}`, async () => {
    const signature = await signOrder(account, config, order);
    const domain = { name: "Nuluvium Router", version, chainId: config.chainId, verifyingContract: config.router };
    const signer = await recoverTypedDataAddress({ domain, types, primaryType: "Order", message: order, signature });
    assert.equal(signer, account.address);
  });
}
