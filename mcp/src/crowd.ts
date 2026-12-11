// The crowd an order hides in, as the MCP tools report it: how many wallets have approved deposits
// in the pool, and a warning while that number is small. Agents are asked to pass the warning on to
// their owner. It never blocks an order.

import { crowdAdvice, crowdOf, type CrowdLevel, type PoolDeposit } from "../../sdk/src/index.ts";
import type { ApprovalSet } from "./approval.ts";

export interface CrowdReport {
  approvedDepositors: number | "unknown";
  level: CrowdLevel | "unknown";
  /** Present while the crowd is small: tell the owner before routing. */
  warning?: string;
}

/** `ownWallet` is the agent's deposit wallet, so a pool of one can say "only you". */
export function crowdReport(deposits: readonly PoolDeposit[], set: ApprovalSet | null, ownWallet: string): CrowdReport {
  if (!set) return { approvedDepositors: "unknown", level: "unknown" };
  const crowd = crowdOf(deposits, set.labels, [ownWallet]);
  const advice = crowdAdvice(crowd);
  return { approvedDepositors: crowd.approvedDepositors, level: advice.level, ...(advice.message ? { warning: advice.message } : {}) };
}
