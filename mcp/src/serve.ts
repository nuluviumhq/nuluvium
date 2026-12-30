// The MCP server itself (stdio), started by server.ts when no setup command is given.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { formatUnits } from "viem";
import { z } from "zod";
import { depositAccount, depositSizeAdvice, depositUsdg, erc20Abi, freshAccount, keysFromMnemonic, planPieces, sellAtQuote, tokenNotices, walletClientFor } from "../../sdk/src/index.ts";
import { noteApproval, pickNote } from "./approval.ts";
import { crowdReport } from "./crowd.ts";
import { ensureArtifacts } from "./artifacts.ts";
import { depositProblem, formatUsdg } from "./deposit.ts";
import { Engine, holdSeconds } from "./engine.ts";
import { type Holding, planSellTimes, readHoldings, totalHeld } from "./holdings.ts";
import type { TradableToken } from "./networks.ts";
import { artifacts, home, network, networkName } from "./config.ts";
import { readSecretFile, secretSource } from "./setup.ts";
import { PINNED_PACKAGE, VERSION } from "./version.ts";
import { OrderStore, orderStatus, type StoredOrder } from "./store.ts";

const USDG = 1_000_000n;
const MIN_PIECE = 1n * USDG;
const START_DELAY_SECONDS = 30;

const source = secretSource(process.env, home);
if (source.kind === "none") {
  throw new Error(`No secret found. The user runs "npx -y ${PINNED_PACKAGE} init" once in their own terminal (not through an agent), or sets NULUVIUM_MNEMONIC or NULUVIUM_MNEMONIC_FILE.`);
}
const mnemonic = source.kind === "env" ? (process.env.NULUVIUM_MNEMONIC as string) : readSecretFile(source.path);
const keys = keysFromMnemonic(mnemonic);
delete process.env.NULUVIUM_MNEMONIC; // keep it out of anything that dumps the environment
// The agent's own wallet: pays for deposits (public, so this is the address linked to the agent).
const depositWallet = depositAccount(keys);
// One download at a time; a failed one is tried again before the next piece.
let artifactsReady: Promise<void> | null = null;
const prepareProver = () => {
  artifactsReady ??= ensureArtifacts(artifacts, network.artifactsUrl, (message) => console.error(`[nuluvium] ${message}`)).catch((error) => {
    artifactsReady = null;
    throw error;
  });
  return artifactsReady;
};
const store = new OrderStore(home, networkName);
const engine = new Engine(network, keys, store, artifacts, prepareProver);

const usdg = (units: bigint | string) => `${formatUnits(BigInt(units), 6)} USDG`;
/** USDG units as a plain number with thousands separators, e.g. 1,000. */
const usdgPlain = (units: bigint) => Number(formatUsdg(units)).toLocaleString("en-US");

/** Deposit-size guidance for an odd amount (advice only; the deposit already went through). */
function sizeNote(amount: bigint): { sizeNote?: string } {
  const advice = depositSizeAdvice(amount);
  if (advice.common || advice.split.length === 0) return {};
  const split = advice.split.map((size) => formatUnits(size, 6)).join(" + ");
  return { sizeNote: `${usdg(amount)} is not a common size. Next time, deposits of ${split} USDG blend in better while the pool is small.` };
}
const clock = (unix: number) => new Date(unix * 1000).toISOString().replace(".000Z", "Z");
const reply = (body: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(body, null, 2) }] });
const failure = (message: string) => ({ content: [{ type: "text" as const, text: message }], isError: true });

/**
 * Wraps a tool so errors reach the agent as a short message only. viem error messages include the
 * RPC URL, which can hold an API key, so the full message is never returned.
 */
function safe<Args extends unknown[], Result>(handler: (...args: Args) => Promise<Result>) {
  return async (...args: Args) => {
    try {
      return await handler(...args);
    } catch (error) {
      const short = (error as { shortMessage?: string }).shortMessage;
      const details = (error as { details?: string }).details;
      const message = short ? `${short}${details ? ` (${details})` : ""}` : error instanceof Error ? error.message : String(error);
      return failure(`Nuluvium error: ${message.replace(/https?:\/\/\S+/g, "<rpc>")}`);
    }
  };
}

function describe(order: StoredOrder) {
  const done = order.pieces.filter((piece) => piece.status === "done");
  return {
    orderId: order.id,
    status: orderStatus(order),
    token: order.token,
    amount: usdg(order.amount),
    pieces: order.pieces.map((piece) => ({
      piece: piece.number,
      amount: usdg(piece.amount),
      scheduledFor: clock(piece.at),
      status: piece.status,
      ...(piece.status === "scheduled" && piece.held ? { waiting: piece.held } : {}),
      ...(piece.error ? { error: piece.error } : {}),
    })),
    routed: usdg(done.reduce((sum, piece) => sum + BigInt(piece.amount), 0n)),
    createdAt: clock(order.createdAt),
  };
}

/** Pause and split notices for a trade of `token` that ends at `until`; `blocked` when it cannot trade now. */
async function tokenCheck(token: TradableToken, until: number): Promise<{ blocked?: string; notices: string[] }> {
  const status = await engine.tokenStatus();
  const notices = tokenNotices(token.symbol, status?.get(token.address.toLowerCase()), until);
  return { blocked: notices.find((notice) => notice.level === "blocked")?.message, notices: notices.map((notice) => notice.message) };
}

/** USDG and ETH in the deposit wallet. */
async function walletFunds() {
  const client = engine.ctx.client;
  const [usdgBalance, eth] = await Promise.all([
    client.readContract({ address: network.config.usdg, abi: erc20Abi, functionName: "balanceOf", args: [depositWallet.address] }),
    client.getBalance({ address: depositWallet.address }),
  ]);
  return { usdg: usdgBalance, eth };
}

const depositCapText = network.depositCap ? ` Up to ${usdgPlain(network.depositCap)} USDG per deposit on this network.` : "";

const server = new McpServer({ name: "nuluvium", version: VERSION });

server.registerTool(
  "get_balance",
  {
    title: "Shielded balance",
    annotations: { readOnlyHint: true, openWorldHint: true },
    description:
      "Shows the agent's shielded USDG balance on Nuluvium, per note, and the deposit wallet that funds new deposits. One order is paid from one note, so the largest note is the largest order you can route right now.",
  },
  safe(async () => {
    const [{ notes, deposits }, funds, set] = await Promise.all([engine.pool(), walletFunds(), engine.approvedSet()]);
    const busy = new Set(store.all().filter((order) => ["scheduled", "routing"].includes(orderStatus(order))).map((order) => order.depositIndex));
    // No approved set read yet (the ASP is mid-update): statuses are unknown, the balance still shows.
    const rows = notes.map((note) => ({ note, ...(set ? noteApproval(note, set) : { approval: "unknown" as const, reason: undefined }) }));
    return reply({
      network: network.name,
      ...(set ? {} : { statusNote: "The clean-funds list is updating; note statuses are unknown for now. Try again in about a minute." }),
      total: usdg(notes.reduce((sum, note) => sum + note.value, 0n)),
      approvedTotal: usdg(rows.filter((row) => row.approval === "approved").reduce((sum, row) => sum + row.note.value, 0n)),
      notes: rows.map(({ note, approval, reason }) => ({
        note: Number(note.depositIndex),
        balance: usdg(note.value),
        status: approval,
        ...(reason ? { reason } : {}),
        inUseByAnOrder: busy.has(note.depositIndex.toString()),
      })),
      depositWallet: { address: depositWallet.address, usdg: usdg(funds.usdg), eth: formatUnits(funds.eth, 18) },
      crowd: crowdReport(deposits, set, depositWallet.address),
      tradableTokens: Object.values(network.tokens).map((token) => ({ symbol: token.symbol, note: token.note })),
    });
  }),
);

server.registerTool(
  "deposit",
  {
    title: "Deposit USDG into the shielded balance",
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    description:
      `Moves USDG from the agent's deposit wallet (see get_balance) into its shielded balance as a new note. The deposit itself is public: anyone can see this wallet deposited this amount; what the note pays for later is not linked to it. Sends two transactions (approve, deposit) and waits for them. The new note can pay for orders once the clean-funds check approves it, usually within a minute.${depositCapText} Prefer a common size (10, 25, 50, 100, 250, 500 or 1,000 USDG): while few people use the pool, an odd amount is easier to pick out; split an odd amount into several deposits of common sizes.`,
    inputSchema: {
      usdgAmount: z.number().positive().describe(network.depositCap ? `USDG to deposit (1 to ${usdgPlain(network.depositCap)})` : "USDG to deposit (at least 1)"),
    },
  },
  safe(async ({ usdgAmount }) => {
    const amount = BigInt(Math.round(usdgAmount * 1e6));
    const problem = depositProblem(amount, await walletFunds(), depositWallet.address, { cap: network.depositCap, faucet: network.faucet });
    if (problem) return failure(problem);
    const wallet = walletClientFor(network.config, depositWallet);
    const { note, tx } = await depositUsdg(engine.ctx.client, wallet, network.config, keys, amount);
    return reply({
      deposited: usdg(note.value),
      note: Number(note.depositIndex),
      from: depositWallet.address,
      transaction: `${network.explorer}/tx/${tx}`,
      next: "Wait about a minute for the clean-funds check, then route_order can pay from this note.",
      ...sizeNote(amount),
    });
  }),
);

server.registerTool(
  "route_order",
  {
    title: "Route a private buy order",
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    description:
      "Buys a stock token with shielded USDG, split into pieces of random size sent at random times inside the window. Each piece goes to its own fresh address, so the trades do not trace back to the agent's wallet. An order for a token its issuer has paused is refused; if it is paused during the order, the remaining pieces wait (`waiting` in get_orders) until it is unpaused or you cancel. `tokenNotices` in the reply (paused price feed, a split during the order) are for your owner. Returns at once; pieces are sent in the background (check with get_orders / get_fills). Privacy is from other readers of the chain, not from Robinhood. The reply has `crowd`: how many wallets have approved deposits in the pool. While it is small the pieces are easy to narrow down, and `crowd.warning` says so: pass that warning on to your owner.",
    inputSchema: {
      token: z.string().describe("Symbol of an allowlisted stock token, e.g. NVDA on mainnet or MSTK on testnet (see get_balance)"),
      usdgAmount: z.number().positive().describe("Total USDG to spend"),
      pieces: z.number().int().min(1).max(20).default(5).describe("How many pieces (1 to 20)"),
      windowMinutes: z.number().min(1).max(1440).default(10).describe("Spread the pieces over this many minutes"),
      maxSlippagePercent: z.number().min(0.1).max(5).default(1).describe("Worst price accepted per piece, in percent below a fresh Uniswap quote (the relayer refuses more than 5)"),
    },
  },
  safe(async ({ token, usdgAmount, pieces, windowMinutes, maxSlippagePercent }) => {
    const target = network.tokens[token.toUpperCase()];
    if (!target) return failure(`${token} is not tradable here. Tradable: ${Object.keys(network.tokens).join(", ")}`);
    const amount = BigInt(Math.round(usdgAmount * 1e6));
    if (amount < MIN_PIECE * BigInt(pieces)) return failure(`Each piece must be at least ${usdg(MIN_PIECE)}; lower the piece count or raise the amount.`);
    const check = await tokenCheck(target, Math.floor(Date.now() / 1000) + START_DELAY_SECONDS + Math.round(windowMinutes * 60));
    if (check.blocked) return failure(`${check.blocked} No order was placed.`);

    // Pay from the smallest approved, free note that covers the order.
    const busy = new Set(store.all().filter((order) => ["scheduled", "routing"].includes(orderStatus(order))).map((order) => order.depositIndex));
    const [{ notes, deposits }, set] = await Promise.all([engine.pool(), engine.approvedSet()]);
    if (!set) return failure("The clean-funds list is updating, so it is not clear yet which notes may pay. Try again in about a minute.");
    const picked = pickNote(notes, set, busy, amount);
    if ("problem" in picked) return failure(picked.problem);
    const { note } = picked;

    const start = Math.floor(Date.now() / 1000) + START_DELAY_SECONDS;
    const windowSeconds = Math.round(windowMinutes * 60);
    const minGapSeconds = Math.min(30, Math.floor(windowSeconds / Math.max(1, pieces - 1)));
    const plan = planPieces({ amount, pieces, windowSeconds, start, minPiece: MIN_PIECE, minGapSeconds });

    const order: StoredOrder = {
      id: `ord_${crypto.randomUUID().slice(0, 8)}`,
      network: networkName,
      token: target.symbol,
      amount: amount.toString(),
      depositIndex: note.depositIndex.toString(),
      slippageBps: Math.round(maxSlippagePercent * 100),
      createdAt: Math.floor(Date.now() / 1000),
      pieces: plan.map((piece) => ({ number: piece.number, amount: piece.amount.toString(), at: piece.at, status: "scheduled" })),
    };
    store.add(order);
    for (const piece of order.pieces) engine.arm(order, piece.number);
    return reply({ ...describe(order), paidFromNote: Number(note.depositIndex), noteBalanceAfter: usdg(note.value - amount), ...(check.notices.length ? { tokenNotices: check.notices } : {}), crowd: crowdReport(deposits, set, depositWallet.address) });
  }),
);

server.registerTool(
  "cancel_order",
  {
    title: "Cancel an order",
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: "Cancels the pieces of an order that have not been sent yet. A piece already being sent may still complete.",
    inputSchema: { orderId: z.string().describe("Order id from route_order or get_orders") },
  },
  safe(async ({ orderId }) => {
    const order = store.get(orderId);
    if (!order) return failure(`No order ${orderId}`);
    const cancelled = engine.cancel(order);
    return reply({ ...describe(order), cancelledPieces: cancelled });
  }),
);

server.registerTool(
  "get_orders",
  {
    title: "List orders",
    annotations: { readOnlyHint: true, openWorldHint: false },
    description: "Lists this agent's orders with the status of every piece (scheduled, sending, done, failed, cancelled).",
    inputSchema: { onlyOpen: z.boolean().default(false).describe("Only orders still scheduled or routing") },
  },
  safe(async ({ onlyOpen }) => {
    const orders = store.all().filter((order) => !onlyOpen || ["scheduled", "routing"].includes(orderStatus(order)));
    return reply({ network: network.name, orders: orders.map(describe) });
  }),
);

server.registerTool(
  "get_fills",
  {
    title: "Executed pieces",
    annotations: { readOnlyHint: true, openWorldHint: true },
    description: "Shows executed pieces: USDG spent, tokens received, the fresh address holding them, and the transaction link.",
    inputSchema: { orderId: z.string().optional().describe("Limit to one order") },
  },
  safe(async ({ orderId }) => {
    const orders = orderId ? [store.get(orderId)].filter((order): order is StoredOrder => Boolean(order)) : store.all();
    if (orderId && orders.length === 0) return failure(`No order ${orderId}`);
    const fills = orders.flatMap((order) =>
      order.pieces
        .filter((piece) => piece.status === "done")
        .map((piece) => {
          const token = network.tokens[order.token]!;
          return {
            orderId: order.id,
            piece: piece.number,
            spent: usdg(piece.amount),
            relayerFee: usdg(piece.fee ?? "0"),
            // 0.1% of the piece (Router v2); absent on pieces sent before it
            protocolFee: piece.protocolFee === undefined ? undefined : usdg(piece.protocolFee),
            received: `${formatUnits(BigInt(piece.received ?? "0"), token.decimals)} ${token.symbol}`,
            freshAddress: piece.fresh,
            transaction: `${network.explorer}/tx/${piece.tx}`,
            at: piece.sentAt ? clock(piece.sentAt) : undefined,
          };
        }),
    );
    return reply({ fills });
  }),
);

// Sells: scheduled in memory only. A restart drops sells not sent yet; the tokens simply stay on
// their fresh addresses (get_holdings shows them) and can be sold again.
type SellStatus = "scheduled" | "sending" | "done" | "failed" | "cancelled";
interface SellRecord {
  sellId: string;
  token: TradableToken;
  holding: Holding;
  amount: bigint;
  at: number;
  status: SellStatus;
  slippageBps: number;
  timer?: NodeJS.Timeout;
  tx?: string;
  fee?: bigint;
  quoted?: bigint;
  error?: string;
  /** Why it waits past its planned time. */
  held?: string;
}
const sells: SellRecord[] = [];

const tokenAmount = (units: bigint, token: TradableToken) => `${formatUnits(units, token.decimals)} ${token.symbol}`;

function describeSell(sell: SellRecord) {
  return {
    sellId: sell.sellId,
    freshAddress: sell.holding.address,
    amount: tokenAmount(sell.amount, sell.token),
    scheduledFor: clock(sell.at),
    status: sell.status,
    ...(sell.quoted === undefined ? {} : { quotedUsdg: usdg(sell.quoted) }),
    ...(sell.fee === undefined ? {} : { relayerFee: usdg(sell.fee) }),
    ...(sell.tx ? { transaction: `${network.explorer}/tx/${sell.tx}` } : {}),
    ...(sell.status === "scheduled" && sell.held ? { waiting: sell.held } : {}),
    ...(sell.error ? { error: sell.error } : {}),
  };
}

async function sendSell(sell: SellRecord): Promise<void> {
  if (sell.status !== "scheduled") return;
  sell.status = "sending";
  sell.held = undefined;
  try {
    const { blocked } = await tokenCheck(sell.token, sell.at);
    if (blocked) {
      // Like a paused buy: not failed, tried again later.
      const wait = holdSeconds();
      Object.assign(sell, { status: "scheduled", at: Math.floor(Date.now() / 1000) + wait, held: `${blocked} Nothing was sent; it is tried again at the scheduled time.` });
      sell.timer = setTimeout(() => void sendSell(sell), wait * 1000);
      return;
    }
    const fresh = freshAccount(keys, sell.holding.depositIndex, sell.holding.piece);
    // The balance may have changed since the plan (a sell from the web app with the same keys).
    const balance = (await engine.ctx.client.readContract({ address: sell.token.address, abi: erc20Abi, functionName: "balanceOf", args: [fresh.address] })) as bigint;
    const amount = sell.amount > balance ? balance : sell.amount;
    if (amount === 0n) throw new Error("this address holds none of the token any more");
    const result = await sellAtQuote(engine.ctx.client, network.config, fresh, sell.token.address, amount, sell.slippageBps);
    Object.assign(sell, { status: "done", amount, tx: result.tx, fee: result.fee, quoted: result.quoted });
  } catch (error) {
    const short = (error as { shortMessage?: string }).shortMessage;
    const message = short ?? (error instanceof Error ? error.message : String(error));
    sell.status = "failed";
    sell.error = message.replace(/https?:\/\/\S+/g, "<rpc>");
  }
}

server.registerTool(
  "get_holdings",
  {
    title: "Holdings",
    annotations: { readOnlyHint: true, openWorldHint: true },
    description:
      "Shows the stock tokens the agent holds, in total per token and per fresh address, plus USDG left on fresh addresses by sells, and recent sells with their status. Read from the chain, so it also covers pieces sent from the Nuluvium web app with the same secret.",
  },
  safe(async () => {
    const tokens = Object.values(network.tokens);
    const { holdings, emptyAddresses } = await readHoldings(engine.ctx.client, network.config, keys, tokens);
    const totals = tokens.flatMap((token) => {
      const total = totalHeld(holdings, token.symbol);
      return total > 0n ? [{ token: token.symbol, amount: tokenAmount(total, token), addresses: holdings.filter((holding) => holding.tokens[token.symbol]).length }] : [];
    });
    return reply({
      network: network.name,
      totals,
      usdgOnFreshAddresses: usdg(holdings.reduce((sum, holding) => sum + holding.usdg, 0n)),
      addresses: holdings.map((holding) => ({
        freshAddress: holding.address,
        tokens: Object.entries(holding.tokens).map(([symbol, amount]) => tokenAmount(amount, network.tokens[symbol]!)),
        usdg: usdg(holding.usdg),
      })),
      emptyAddresses,
      sells: sells.map(describeSell),
      note: "USDG from sells stays on its fresh address. It is not back in the shielded balance and cannot pay for new orders yet.",
    });
  }),
);

server.registerTool(
  "sell",
  {
    title: "Sell a stock token privately",
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    description:
      "Sells a stock token the agent holds for USDG. Each fresh address that holds the token sells its own part through the relayer (no gas needed; the relayer fee comes out of the USDG), at random times inside the window, so the sells do not land together and link the addresses. The USDG stays on each fresh address (see get_holdings); it does not go back into the shielded balance. Returns at once; sells run in the background while the server runs.",
    inputSchema: {
      token: z.string().describe("Symbol of a held stock token, e.g. NVDA (see get_holdings)"),
      percent: z.number().min(1).max(100).default(100).describe("Share of each address's holding to sell, in percent (100 sells everything)"),
      windowMinutes: z.number().min(1).max(1440).default(10).describe("Spread the sells over this many minutes"),
      maxSlippagePercent: z.number().min(0.1).max(5).default(1).describe("Worst price accepted per sell, in percent below a fresh Uniswap quote"),
    },
  },
  safe(async ({ token, percent, windowMinutes, maxSlippagePercent }) => {
    const target = network.tokens[token.toUpperCase()];
    if (!target) return failure(`${token} is not tradable here. Tradable: ${Object.keys(network.tokens).join(", ")}`);
    const check = await tokenCheck(target, Math.floor(Date.now() / 1000) + START_DELAY_SECONDS + Math.round(windowMinutes * 60));
    if (check.blocked) return failure(`${check.blocked} Nothing was sold.`);
    const pending = new Set(sells.filter((sell) => sell.status === "scheduled" || sell.status === "sending").map((sell) => `${sell.token.symbol}:${sell.holding.address}`));
    const { holdings } = await readHoldings(engine.ctx.client, network.config, keys, [target]);
    const sources = holdings.filter((holding) => (holding.tokens[target.symbol] ?? 0n) > 0n && !pending.has(`${target.symbol}:${holding.address}`));
    if (sources.length === 0) return failure(`No ${target.symbol} to sell${pending.size ? " that is not already being sold" : ""}. See get_holdings.`);

    const times = planSellTimes(sources.length, Math.round(windowMinutes * 60), Math.floor(Date.now() / 1000) + START_DELAY_SECONDS);
    // Random order, so the first address to sell is not always the oldest.
    const shuffled = [...sources].sort(() => Math.random() - 0.5);
    const planned = shuffled.map((holding, index): SellRecord => ({
      sellId: `sell_${crypto.randomUUID().slice(0, 8)}`,
      token: target,
      holding,
      amount: ((holding.tokens[target.symbol] ?? 0n) * BigInt(Math.round(percent * 100))) / 10_000n,
      at: times[index]!,
      status: "scheduled",
      slippageBps: Math.round(maxSlippagePercent * 100),
    }));
    for (const sell of planned) {
      if (sell.amount === 0n) continue;
      sells.push(sell);
      sell.timer = setTimeout(() => void sendSell(sell), Math.max(0, sell.at * 1000 - Date.now()));
    }
    const total = planned.reduce((sum, sell) => sum + sell.amount, 0n);
    return reply({
      token: target.symbol,
      selling: tokenAmount(total, target),
      sells: planned.filter((sell) => sell.amount > 0n).map(describeSell),
      ...(check.notices.length ? { tokenNotices: check.notices } : {}),
      // A flat relayer fee per sell: many small holdings lose a large share of their value to it.
      fees: `${planned.filter((sell) => sell.amount > 0n).length} sells; each pays one relayer fee in USDG, so a small holding loses a larger share. A holding worth less than the fee is skipped with an error.`,
      next: "Check progress with get_holdings. cancel_sell stops sells not sent yet.",
    });
  }),
);

server.registerTool(
  "cancel_sell",
  {
    title: "Cancel sells",
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: "Cancels scheduled sells that have not been sent yet: one by its sellId, or all of them.",
    inputSchema: { sellId: z.string().optional().describe("One sell from sell or get_holdings; leave out to cancel every scheduled sell") },
  },
  safe(async ({ sellId }) => {
    const targets = sells.filter((sell) => sell.status === "scheduled" && (!sellId || sell.sellId === sellId));
    if (sellId && targets.length === 0) return failure(`No scheduled sell ${sellId}`);
    for (const sell of targets) {
      clearTimeout(sell.timer);
      sell.status = "cancelled";
    }
    return reply({ cancelled: targets.map(describeSell) });
  }),
);

engine.resumeAll();
await server.connect(new StdioServerTransport());
// Start the circuit download now (in the background) so the first piece does not wait for it.
prepareProver().catch((error) => console.error(`[nuluvium] ${error instanceof Error ? error.message : String(error)}; will retry before the first piece`));
console.error(`[nuluvium] MCP server ready on ${network.name}; orders in ${store.file}`);
