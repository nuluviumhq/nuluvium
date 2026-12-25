// Sends the pieces of orders from this browser while the tab is open (same rules as the agent MCP
// server, mcp/src/engine.ts): each piece at its time, pieces of one note one after another, the note
// rebuilt from the chain before every piece, up to 3 attempts per piece. The piece itself is looked for
// on chain before every attempt, so a lost answer, a reload or a second tab never buys twice (the
// SDK's piece.ts). After a reload and unlock, pieces still scheduled resume; one whose time has passed
// goes out at once. A piece of a token its issuer has paused waits and is tried again later.

import type { Note, RoutingContext, UserKeys } from "@nuluvium/sdk";
import { browserConfig, sdk } from "./chain";
import { loadOrders, saveOrders, type Order, type Piece } from "./orders";
import { tradableTokens } from "./tokens";

/** A held piece is tried again after 5 to 15 minutes; random, so held pieces do not all go out at the same moment. */
const holdSeconds = () => 300 + Math.floor(Math.random() * 600);

export class OrderEngine {
  orders: Order[] = [];
  private ctx: RoutingContext | null = null;
  private readonly timers = new Map<string, number>();
  private readonly lanes = new Map<string, Promise<void>>();
  private saving: Promise<void> = Promise.resolve();
  private stopped = false;
  readonly address: string;
  readonly keys: UserKeys;
  private readonly onChange: (orders: Order[]) => void;
  /** Called after a piece lands, so balances can refresh. */
  private readonly onPieceDone: () => void;

  constructor(address: string, keys: UserKeys, onChange: (orders: Order[]) => void, onPieceDone: () => void) {
    this.address = address;
    this.keys = keys;
    this.onChange = onChange;
    this.onPieceDone = onPieceDone;
  }

  async start(): Promise<void> {
    this.orders = await loadOrders(this.address, this.keys);
    this.emit();
    for (const order of this.orders) {
      for (const piece of order.pieces) {
        // A piece caught mid-send by a reload is looked for on chain first, then tried again.
        if (piece.status === "scheduled" || piece.status === "sending") this.arm(order.id, piece.number);
      }
    }
  }

  /** Stops timers (on lock or page leave). Pieces stay scheduled and resume after the next unlock. */
  stop(): void {
    this.stopped = true;
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  /** Resolves once any schedule write already started has finished. */
  idle(): Promise<void> {
    return this.saving;
  }

  async notes(): Promise<Note[]> {
    const { recoverNotes } = await sdk();
    const ctx = await this.context();
    return (await recoverNotes(ctx.client, ctx.config, this.keys)).spendable;
  }

  async add(order: Order): Promise<void> {
    this.orders = [order, ...this.orders];
    await this.persist();
    for (const piece of order.pieces) this.arm(order.id, piece.number);
  }

  /** Cancels pieces not sent yet. Returns how many. */
  async cancel(orderId: string): Promise<number> {
    let cancelled = 0;
    for (const piece of this.orders.find((order) => order.id === orderId)?.pieces ?? []) {
      if (piece.status !== "scheduled") continue;
      clearTimeout(this.timers.get(`${orderId}:${piece.number}`));
      this.timers.delete(`${orderId}:${piece.number}`);
      piece.status = "cancelled";
      cancelled += 1;
    }
    await this.persist();
    return cancelled;
  }

  private async context(): Promise<RoutingContext> {
    if (this.ctx) return this.ctx;
    const { createUrlProver, publicClientFor } = await sdk();
    const config = await browserConfig();
    this.ctx = { config, keys: this.keys, client: publicClientFor(config), prover: createUrlProver(`${window.location.origin}/`) };
    return this.ctx;
  }

  private emit() {
    this.onChange(this.orders.map((order) => ({ ...order, pieces: order.pieces.map((piece) => ({ ...piece })) })));
  }

  private persist(): Promise<void> {
    this.emit();
    // Saves run one after another so an older snapshot never overwrites a newer one.
    this.saving = this.saving.then(() => saveOrders(this.address, this.keys, this.orders));
    return this.saving;
  }

  private update(orderId: string, number: number, change: Partial<Piece>) {
    const piece = this.orders.find((order) => order.id === orderId)?.pieces.find((item) => item.number === number);
    if (piece) Object.assign(piece, change);
    return this.persist();
  }

  private arm(orderId: string, number: number) {
    const order = this.orders.find((item) => item.id === orderId);
    const piece = order?.pieces.find((item) => item.number === number);
    if (!order || !piece) return;
    const key = `${orderId}:${number}`;
    if (this.timers.has(key)) return;
    const delay = Math.max(0, piece.at * 1000 - Date.now());
    this.timers.set(
      key,
      window.setTimeout(() => {
        this.timers.delete(key);
        const lane = this.lanes.get(order.depositIndex) ?? Promise.resolve();
        const next = lane.then(() => this.runPiece(orderId, number));
        this.lanes.set(order.depositIndex, next.catch(() => {}));
      }, delay),
    );
  }

  private async runPiece(orderId: string, number: number): Promise<void> {
    const order = this.orders.find((item) => item.id === orderId);
    const piece = order?.pieces.find((item) => item.number === number);
    if (this.stopped || !order || !piece || piece.status === "cancelled" || piece.status === "done") return;
    const token = tradableTokens().find((item) => item.symbol === order.token);
    if (!token) return void (await this.update(orderId, number, { status: "failed", error: `unknown token ${order.token}` }));

    // Left mid-send by an earlier version of the app, which gave pieces random nonces.
    const sentWithRandomNonce = piece.status === "sending" && !piece.marked;
    await this.update(orderId, number, { status: "sending", held: undefined, ...(sentWithRandomNonce ? {} : { marked: true }) });

    try {
      const { sendPieceOnce } = await sdk();
      const outcome = await sendPieceOnce(
        await this.context(),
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
          listedTokens: tradableTokens().map((item) => item.address),
          claimed: () => this.orders.flatMap((item) => item.pieces.flatMap((other) => (other.tx ? [other.tx] : []))),
          stopped: () => this.stopped,
        },
      );
      if (outcome.type === "done") {
        await this.update(orderId, number, {
          status: "done",
          tx: outcome.tx,
          fresh: outcome.fresh,
          fee: outcome.fee.toString(),
          protocolFee: outcome.protocolFee.toString(),
          received: outcome.received.toString(),
          sentAt: Math.floor(Date.now() / 1000),
          error: undefined,
        });
        this.onPieceDone();
      } else if (outcome.type === "held" && !this.stopped) {
        await this.update(orderId, number, { status: "scheduled", held: true, at: Math.floor(Date.now() / 1000) + holdSeconds() });
        // Locked while saving: the timers are gone, the piece resumes after the next unlock.
        if (!this.stopped) this.arm(orderId, number);
      } else if (outcome.type === "failed" && !this.stopped) {
        await this.update(orderId, number, { status: "failed", error: outcome.error });
      }
    } catch (error) {
      // The SDK or the circuit files could not be loaded; nothing was sent.
      if (!this.stopped) await this.update(orderId, number, { status: "failed", error: error instanceof Error ? error.message : String(error) });
    }
  }
}
