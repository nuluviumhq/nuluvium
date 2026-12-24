import type { BuildActionCallsContext } from "@spicenet-io/spiceflow-ui";
import { encodeFunctionData, erc20Abi, isAddressEqual, parseEventLogs, type Address, type TransactionReceipt } from "viem";

type Usdg = { chainId: number; address: Address };

// The only destination call is a transfer to the public login wallet. Nuluvium owns the later deposit.
export function delivery(usdg: Usdg, recipient: Address, expected: bigint, amount: bigint, context: BuildActionCallsContext) {
  if (amount <= 0n || amount !== expected || context.chainId !== usdg.chainId ||
      !isAddressEqual(context.destinationToken, usdg.address) || !context.beneficiary ||
      !isAddressEqual(context.beneficiary, recipient)) {
    throw new Error("Review the receiving wallet and USDG amount again.");
  }
  return [{
    to: usdg.address,
    value: 0n,
    data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [recipient, amount] }),
  }];
}

export function receivedUsdg(usdg: Usdg, receipt: Pick<TransactionReceipt, "status" | "logs">, recipient: Address, amount: bigint) {
  if (receipt.status !== "success") return false;
  const transfers = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs });
  return transfers.some(({ address, args }) =>
    isAddressEqual(address, usdg.address) && isAddressEqual(args.to, recipient) &&
    !isAddressEqual(args.from, recipient) && args.value === amount);
}
