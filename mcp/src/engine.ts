// Runs orders in the background: each piece at its time, pieces of one order one after another.
// Before every piece the note is rebuilt from the chain, and the piece itself is looked for there, so
// a restart or a lost answer never buys twice (sdk/src/piece.ts). A piece of a token its issuer has
// paused is not failed: it waits and is tried again later.

import type { PublicClient } from "viem";
import {
  fetchApprovedSet,
  publicClientFor,
  readTokenStatus,
  recoverNotes,
  sendPieceOnce,
  type Note,
  type PoolDeposit,
  type RoutingContext,
  type TokenStatus,
  type UserKeys,
} from "../../sdk/src/index.ts";
import { createFolderProver } from "../../sdk/src/node.ts";
import type { ApprovalSet } from "./approval.ts";
import type { Network } from "./networks.ts";
import type { OrderStore, StoredOrder } from "./store.ts";

/** A held piece is tried again after 5 to 15 minutes; random, so held pieces do not all go out at the same moment. */
export const holdSeconds = (): number => 300 + Math.floor(Math.random() * 600);

export class Engine {
  readonly ctx: RoutingContext;
  readonly network: Network;
  readonly store: OrderStore;
  private readonly timers = new Map<string, NodeJS.Timeout>();
  /** One promise chain per note (deposit index): pieces spending the same note never overlap. */
  private readonly lanes = new Map<string, Promise<void>>();

  /** Resolves once the circuit files are on disk; called before every proof (retries a failed download). */
  private readonly prepareProver: () => Promise<void>;

  constructor(network: Network, keys: UserKeys, store: OrderStore, artifactFolder: string, prepareProver: () => Promise<void>) {
    this.network = network;
    this.store = store;
    this.prepareProver = prepareProver;
    const client: PublicClient = publicClientFor(network.config);
    this.ctx = { config: network.config, keys, client, prover: createFolderProver(artifactFolder) };
  }

  async notes(): Promise<Note[]> {
    return (await this.pool()).notes;
  }

  /** The agent's spendable notes and every deposit in the pool (for the crowd count), from one scan. */
  async pool(): Promise<{ notes: Note[]; deposits: PoolDeposit[] }> {
    const { spendable, deposits } = await recoverNotes(this.ctx.client, this.ctx.config, this.ctx.keys);
    return { notes: spendable, deposits };
  }

  /** Status of every listed token (paused, price feed, pending split). Null when it cannot be read. */
  async tokenStatus(): Promise<Map<string, TokenStatus> | null> {
    const tokens = Object.values(this.network.tokens).map((token) => token.address);
    return readTokenStatus(this.ctx.client, tokens).catch(() => null);
  }

  /** The last approved set that matched the root on chain. */
  private lastApprovedSet: ApprovalSet | null = null;

  /**
   * The ASP's approved set, checked against its CID and the root on chain. After the ASP posts a
   * new root, its status can point at the previous set for up to about a minute (Cloudflare KV
   * spreads writes slowly), so a fresh read may not match. Then the last matching set is used: it
   * can only miss the newest approvals, which then show as waiting. Null when no set has matched
   * yet in this run.
   */
  async approvedSet(): Promise<ApprovalSet | null> {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        this.lastApprovedSet = await fetchApprovedSet(this.ctx.client, this.ctx.config);
        return this.lastApprovedSet;
      } catch {
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 3_000));
      }
    }
    return this.lastApprovedSet;
  }

  /** Arms timers for every piece still scheduled (new orders and orders left from a restart). */
  resumeAll(): void {
    for (const order of this.store.all()) {
      for (const piece of order.pieces) {
        // A piece caught mid-send by a restart is checked again: sendPieceOnce looks for it on chain first.
        if (piece.status === "scheduled" || piece.status === "sending") this.arm(order, piece.number);
      }
    }
  }

  arm(order: StoredOrder, number: number): void {
    const piece = order.pieces.find((item) => item.number === number)!;
    const key = `${order.id}:${number}`;
    if (this.timers.has(key)) return;
    const delay = Math.max(0, piece.at * 1000 - Date.now());
    this.timers.set(
      key,
      setTimeout(() => {
        this.timers.delete(key);
        const lane = this.lanes.get(order.depositIndex) ?? Promise.resolve();
        const next = lane.then(() => this.runPiece(order.id, number));
        this.lanes.set(order.depositIndex, next.catch(() => {}));
      }, delay),
    );
  }

  /** Stops pieces not sent yet. Returns how many were cancelled. */
  cancel(order: StoredOrder): number {
    let cancelled = 0;
    for (const piece of order.pieces) {
      if (piece.status !== "scheduled") continue;
      const key = `${order.id}:${piece.number}`;
      clearTimeout(this.timers.get(key));
      this.timers.delete(key);
      this.store.updatePiece(order.id, piece.number, { status: "cancelled" });
      cancelled += 1;
    }
    return cancelled;
  }

  private async runPiece(orderId: string, number: number): Promise<void> {
    const order = this.store.get(orderId);
    const piece = order?.pieces.find((item) => item.number === number);
    if (!order || !piece || piece.status === "cancelled" || piece.status === "done") return;
    const token = this.network.tokens[order.token]!;
    // Left mid-send by a version before 0.6.3, which gave pieces random nonces.
    const sentWithRandomNonce = piece.status === "sending" && !piece.marked;
    this.store.updatePiece(orderId, number, { status: "sending", held: undefined, ...(sentWithRandomNonce ? {} : { marked: true }) });

    const executed = await sendPieceOnce(
      this.ctx,
      {
        orderId,
        number,
        amount: BigInt(piece.amount),
        depositIndex: BigInt(order.depositIndex),
        token: token.address,
        slippageBps: order.slippageBps,
        sentWithRandomNonce,
      },
      {
        listedTokens: Object.values(this.network.tokens).map((item) => item.address),
        prepare: this.prepareProver,
        claimed: () => this.store.all().flatMap((item) => item.pieces.flatMap((other) => (other.tx ? [other.tx] : []))),
        onRetry: (attempt, reason) => console.error(`[nuluvium] piece ${orderId}:${number} attempt ${attempt} failed: ${reason}; retrying`),
      },
    );

    if (executed.type === "done") {
      this.store.updatePiece(orderId, number, {
        status: "done",
        tx: executed.tx,
        fresh: executed.fresh,
        fee: executed.fee.toString(),
        protocolFee: executed.protocolFee.toString(),
        received: executed.received.toString(),
        sentAt: Math.floor(Date.now() / 1000),
        error: undefined,
      });
    } else if (executed.type === "held") {
      const at = Math.floor(Date.now() / 1000) + holdSeconds();
      this.store.updatePiece(orderId, number, { status: "scheduled", at, held: `${token.symbol} is paused by its issuer; nothing was sent. Tried again at the scheduled time.` });
      this.arm(order, number);
    } else if (executed.type === "failed") {
      this.store.updatePiece(orderId, number, { status: "failed", error: executed.error });
    }
  }
}
