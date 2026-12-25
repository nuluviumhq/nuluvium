// Sends one piece of an order at most once, whatever fails around it (used by the web app and the
// MCP server).
//
// A piece can land on chain while its sender hears nothing back: the relayer answers too late, the
// RPC fails right after, the tab closes. Rebuilding the note then gives the next change note, and
// sending from that one would buy a second time. Two things prevent it:
//   - the nonce of a piece's signed order comes from the user's keys, the order and the piece number,
//     so every try of a piece carries the same nonce and the Router's Swapped event shows it. Before
//     every send, and before giving up, the withdrawals of the deposit are checked for it. This needs
//     nothing saved: it also works after a restart, in a second tab, or from a restored backup;
//   - a send that has not shown up yet used the current note, and so does the next try. The pool
//     accepts a note once, so only one of them can land.

import { encodePacked, keccak256, parseAbi, parseEventLogs, type Address, type Hex, type TransactionReceipt } from "viem";
import type { NetworkConfig } from "./config.ts";
import type { UserKeys } from "./keys.ts";
import { recoverNotes } from "./notes.ts";
import { quotedBuy } from "./quote.ts";
import { executePiece, type RoutingContext } from "./routing.ts";
import { readTokenStatus } from "./token-status.ts";

export interface PieceToSend {
  orderId: string;
  number: number;
  /** USDG units. */
  amount: bigint;
  depositIndex: bigint;
  token: Address;
  slippageBps: number;
  /** Left mid-send by a version that used random nonces: also accept a match by amount and token. */
  sentWithRandomNonce?: boolean;
}

export interface LandedPiece {
  tx: Hex;
  fresh: Address;
  /** Relayer gas fee, USDG units. */
  fee: bigint;
  protocolFee: bigint;
  /** Token units bought. */
  received: bigint;
}

export type PieceOutcome =
  | ({ type: "done" } & LandedPiece)
  /** The token is paused by its issuer: nothing was sent, try again later. */
  | { type: "held" }
  | { type: "failed"; error: string }
  /** `stopped()` said so before a send. */
  | { type: "stopped" };

/**
 * The 64-bit order nonce of a piece. Public on chain, so it is derived from a secret: from the order
 * id alone, which is short, anyone could compute the nonces and link the pieces of an order.
 */
export function pieceNonce(keys: UserKeys, piece: Pick<PieceToSend, "orderId" | "number" | "depositIndex">): bigint {
  // Stays on the version 1 note keys, which every login has, so the nonce never changes for an order.
  const secret = keys.legacyMasterKeys.masterNullifier;
  const hash = keccak256(
    encodePacked(["string", "uint256", "uint256", "uint256", "string"], ["nuluvium-piece-nonce-v1", secret, piece.depositIndex, BigInt(piece.number), piece.orderId]),
  );
  return BigInt(hash) >> 192n;
}

const swappedV1Abi = parseAbi([
  "event Swapped(address indexed owner, uint256 indexed nonce, address tokenIn, address tokenOut, uint256 amountIn, uint256 amountOut, uint256 fee, address feeRecipient)",
]);
const swappedV2Abi = parseAbi([
  "event Swapped(address indexed owner, uint256 indexed nonce, address tokenIn, address tokenOut, uint256 amountIn, uint256 amountOut, uint256 fee, uint256 protocolFee, address indexed relayer)",
]);

export interface Swap {
  owner: Address;
  nonce: bigint;
  tokenOut: Address;
  amountOut: bigint;
  fee: bigint;
  protocolFee: bigint;
}

/** The Router swap in a transaction (Router v1 or v2, also of an earlier Router); undefined when there is none. */
export function swapIn(receipt: Pick<TransactionReceipt, "logs">, config: Pick<NetworkConfig, "router" | "previousRouters">): Swap | undefined {
  const routers = new Set([config.router, ...config.previousRouters].map((address) => address.toLowerCase()));
  const logs = receipt.logs.filter((log) => routers.has(log.address.toLowerCase()));
  const [v2] = parseEventLogs({ abi: swappedV2Abi, logs });
  if (v2) return v2.args;
  const [v1] = parseEventLogs({ abi: swappedV1Abi, logs });
  return v1 && { ...v1.args, protocolFee: 0n };
}

const landed = (tx: Hex, swap: Swap): PieceOutcome => ({
  type: "done",
  tx,
  fresh: swap.owner,
  fee: swap.fee,
  protocolFee: swap.protocolFee,
  received: swap.amountOut,
});

/** The short reason of an error: viem's full message carries the RPC URL (and its key). */
const reasonOf = (error: unknown): string =>
  (error as { shortMessage?: string }).shortMessage ?? (error instanceof Error ? error.message : String(error));

/** Last looks at the chain after the last send, before a piece is called failed. */
const FINAL_LOOKS = 3;
const RECEIPT_TIMEOUT_MS = 60_000;

const DEFAULTS = {
  maxAttempts: 3,
  retryDelayMs: 20_000,
  sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  // Replaced in tests only.
  steps: { recoverNotes, executePiece, readTokenStatus },
};

/** Sends one piece, or finds that it already landed. Never throws. */
export async function sendPieceOnce(
  ctx: RoutingContext,
  piece: PieceToSend,
  options: {
    /** Every listed token: the status is read for all of them, so the read does not show which one is bought. */
    listedTokens: readonly Address[];
    /** Awaited before every send (the MCP server downloads its circuit files here). */
    prepare?: () => Promise<void>;
    /** Transactions already counted for other pieces (only used with `sentWithRandomNonce`). */
    claimed?: () => Iterable<string>;
    stopped?: () => boolean;
    onRetry?: (attempt: number, reason: string) => void;
  } & Partial<typeof DEFAULTS>,
): Promise<PieceOutcome> {
  const { listedTokens, prepare = async () => {}, claimed = () => [], stopped = () => false, onRetry = () => {}, maxAttempts, retryDelayMs, sleep, steps } = { ...DEFAULTS, ...options };
  const { client, config, keys } = ctx;
  const nonce = pieceNonce(keys, piece);
  let lastReason = "";
  /** A send was started, so the piece may have landed even though it reported an error. */
  let maybeSent = piece.sentWithRandomNonce ?? false;

  for (let attempt = 1; ; attempt++) {
    // After the last try, a few more rounds only look: the piece may have landed all the same.
    const mayStillSend = attempt <= maxAttempts;
    try {
      const { spendable, spent, withdrawals } = await steps.recoverNotes(client, config, keys);

      // 1. Did it land already?
      const taken = new Set(piece.sentWithRandomNonce ? claimed() : []);
      let lookalike: PieceOutcome | undefined;
      for (const { depositIndex, amount, tx } of withdrawals) {
        if (depositIndex !== piece.depositIndex || amount !== piece.amount) continue;
        const swap = swapIn(await client.getTransactionReceipt({ hash: tx }), config);
        if (swap?.nonce === nonce) return landed(tx, swap);
        if (piece.sentWithRandomNonce && swap?.tokenOut.toLowerCase() === piece.token.toLowerCase() && !taken.has(tx)) lookalike ??= landed(tx, swap);
      }
      if (lookalike) return lookalike;

      // 2. May it be sent now? A status that cannot be read is no reason to stop: the relayer
      // simulates every piece and refuses one that would fail.
      const status = await steps.readTokenStatus(client, listedTokens).catch(() => undefined);
      if (stopped()) return { type: "stopped" };
      if (status?.get(piece.token.toLowerCase())?.paused) return { type: "held" };
      if (!mayStillSend) return { type: "failed", error: lastReason };

      const note = [...spendable, ...spent].find((item) => item.depositIndex === piece.depositIndex);
      if (!note || note.ragequitTx || note.value === 0n) throw new Error("The deposit that pays for this order has nothing left.");
      if (piece.amount > note.value) throw new Error("The deposit that pays for this order holds less than this piece.");

      // 3. Send, from the current note and with the piece's own nonce.
      await prepare();
      if (stopped()) return { type: "stopped" };
      const target = quotedBuy(client, config, piece.token, piece.slippageBps);
      maybeSent = true;
      const { result } = await steps.executePiece(ctx, note, piece.number, piece.amount, target, { nonce });
      const receipt = await client.waitForTransactionReceipt({ hash: result.tx, timeout: RECEIPT_TIMEOUT_MS });
      const swap = swapIn(receipt, config);
      if (swap?.nonce !== nonce) throw new Error("The relayer's transaction does not hold this piece.");
      return landed(result.tx, swap);
    } catch (error) {
      if (attempt >= maxAttempts + FINAL_LOOKS) {
        return {
          type: "failed",
          error: maybeSent ? "Could not read the chain to see whether this piece went out. Check your holdings before ordering again." : reasonOf(error),
        };
      }
      // Keep the reason of the last send, not of a failed look after it.
      if (mayStillSend) lastReason = reasonOf(error);
      if (stopped()) return { type: "stopped" };
      onRetry(attempt, reasonOf(error));
      await sleep(retryDelayMs);
    }
  }
}
