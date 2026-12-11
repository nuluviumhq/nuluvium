// How big the crowd is that a piece hides in. A piece is paid from an approved deposit, so a reader of
// the chain can only narrow it down to the wallets with approved deposits in the pool. With few of
// them, privacy is weak no matter how the order is split; the app and the MCP server say so before an
// order is routed. Warning only: an order is never blocked for it.
// No dependencies, so the web app can import it without the rest of the SDK.

/** One deposit as the pool's Deposited event names it. */
export interface PoolDeposit {
  label: bigint;
  depositor: string;
}

export interface Crowd {
  /** Approved deposits in the pool (the ones a piece can be paid from). */
  approvedDeposits: number;
  /** Distinct wallets behind them. One person can use several wallets, so this is an upper bound on people. */
  approvedDepositors: number;
  /** True when one of the caller's own depositing wallets is among them. */
  includesYou: boolean;
}

export type CrowdLevel = "none" | "thin" | "growing" | "fine";

/** Below this many approved depositors the crowd is thin (the stats page hides its detail below it too). */
export const CROWD_THIN_BELOW = 5;
/** From this many approved depositors on, no warning is shown. */
export const CROWD_FINE_FROM = 20;

export interface CrowdAdvice {
  level: CrowdLevel;
  /** Plain-words warning to show before routing; null when the crowd is large enough. */
  message: string | null;
}

/** Counts the approved deposits and their distinct wallets. Addresses are compared case-insensitively. */
export function crowdOf(deposits: readonly PoolDeposit[], approvedLabels: readonly bigint[], ownDepositors: readonly string[] = []): Crowd {
  const approved = new Set(approvedLabels);
  const wallets = new Set<string>();
  let approvedDeposits = 0;
  for (const deposit of deposits) {
    if (!approved.has(deposit.label)) continue;
    approvedDeposits += 1;
    wallets.add(deposit.depositor.toLowerCase());
  }
  const includesYou = ownDepositors.some((address) => wallets.has(address.toLowerCase()));
  return { approvedDeposits, approvedDepositors: wallets.size, includesYou };
}

/** The warning for a crowd of this size. */
export function crowdAdvice(crowd: Crowd): CrowdAdvice {
  const count = crowd.approvedDepositors;
  if (count === 0) {
    return { level: "none", message: "No wallet has an approved deposit in this pool yet, so there is no crowd to hide in." };
  }
  if (count < CROWD_THIN_BELOW) {
    if (count === 1 && crowd.includesYou) {
      return {
        level: "thin",
        message: "You are the only wallet with an approved deposit in this pool. Anyone reading the chain can tell these pieces come from you. Privacy starts once others use the pool.",
      };
    }
    if (count === 1) {
      return { level: "thin", message: "Only one wallet has an approved deposit in this pool so far. Privacy is weak until more people use it." };
    }
    return {
      level: "thin",
      message: `Only ${count} wallets have approved deposits in this pool. A reader of the chain can narrow your pieces down to one of them. Privacy is weak until more people use it.`,
    };
  }
  if (count < CROWD_FINE_FROM) {
    return { level: "growing", message: `${count} wallets have approved deposits in this pool. The more people use it, the harder your pieces are to trace.` };
  }
  return { level: "fine", message: null };
}
