import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeAbiParameters, encodeEventTopics, getAddress, parseAbi, type Address, type Hex } from "viem";
import { ROBINHOOD_MAINNET } from "../src/config.ts";
import { keysFromMnemonic } from "../src/keys.ts";
import type { Note, NoteWithdrawal } from "../src/notes.ts";
import { pieceNonce, sendPieceOnce, type PieceToSend } from "../src/piece.ts";
import type { RoutingContext } from "../src/routing.ts";
import type { TokenStatus } from "../src/token-status.ts";

// Public test mnemonic (BIP-39 test vector), never used for real funds.
const keys = keysFromMnemonic("test test test test test test test test test test test junk");
const NVDA: Address = "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC";
const TSLA: Address = "0x322F0929c4625eD5bAd873c95208D54E1c003b2d";
const FRESH: Address = getAddress("0x00000000000000000000000000000000000000f1");
const piece: PieceToSend = { orderId: "ord_1", number: 0, amount: 10_000_000n, depositIndex: 0n, token: NVDA, slippageBps: 100 };

const swappedV1 = parseAbi(["event Swapped(address indexed owner, uint256 indexed nonce, address tokenIn, address tokenOut, uint256 amountIn, uint256 amountOut, uint256 fee, address feeRecipient)"]);

/**
 * A pool with one 50 USDG deposit. Like the real one, a note can be spent once: a send from a note
 * other than the current one is refused.
 */
function fakeChain() {
  const buys: Array<{ nonce: bigint; amount: bigint; token: Address }> = [];
  const failing = { receipts: 0, scans: 0, sends: 0, answers: 0, statuses: 0 };
  const fails = (kind: keyof typeof failing) => failing[kind] > 0 && failing[kind]-- > 0;
  const status: TokenStatus = { paused: false, oraclePaused: false };
  const buy = (nonce: bigint, amount: bigint, token: Address = NVDA) => buys.push({ nonce, amount, token });
  const hashOf = (index: number): Hex => `0x${(index + 1).toString(16).padStart(64, "0")}`;
  const receipt = async ({ hash }: { hash: Hex }) => {
    if (fails("receipts")) throw new Error("RPC timeout");
    const found = buys[Number(BigInt(hash)) - 1]!;
    return {
      logs: [
        {
          address: ROBINHOOD_MAINNET.router,
          topics: encodeEventTopics({ abi: swappedV1, args: { owner: FRESH, nonce: found.nonce } }),
          data: encodeAbiParameters(
            [{ type: "address" }, { type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "address" }],
            [ROBINHOOD_MAINNET.usdg, found.token, found.amount, 555n, 100_000n, FRESH],
          ),
        },
      ],
    };
  };
  const ctx = { config: ROBINHOOD_MAINNET, keys, client: { getTransactionReceipt: receipt, waitForTransactionReceipt: receipt } } as unknown as RoutingContext;
  const steps = {
    recoverNotes: async () => {
      if (fails("scans")) throw new Error("log scan failed");
      const value = 50_000_000n - buys.reduce((sum, item) => sum + item.amount, 0n);
      const note = { depositIndex: 0n, value, withdrawals: buys.length } as Note;
      const withdrawals: NoteWithdrawal[] = buys.map((item, number) => ({ depositIndex: 0n, number, amount: item.amount, tx: hashOf(number) }));
      return { spendable: value > 0n ? [note] : [], spent: value > 0n ? [] : [note], deposits: [], withdrawals };
    },
    executePiece: async (_ctx: unknown, note: Note, _number: number, amount: bigint, _target: unknown, options?: { nonce?: bigint }) => {
      if (fails("sends")) throw new Error("no price quote for this token right now; not sent");
      assert.equal(note.withdrawals, buys.length, "sent from a spent note");
      buy(options!.nonce!, amount);
      if (fails("answers")) throw new Error("relayer did not answer");
      return { result: { tx: hashOf(buys.length - 1) } };
    },
    readTokenStatus: async () => {
      if (fails("statuses")) throw new Error("RPC timeout");
      return new Map([[NVDA.toLowerCase(), status]]);
    },
  } as unknown as NonNullable<Parameters<typeof sendPieceOnce>[2]["steps"]>;
  const send = (change: Partial<PieceToSend> = {}, options: Partial<Parameters<typeof sendPieceOnce>[2]> = {}) =>
    sendPieceOnce(ctx, { ...piece, ...change }, { listedTokens: [NVDA, TSLA], sleep: async () => {}, steps, ...options });
  return { buys, buy, failing, status, send, hashOf };
}

test("a piece that goes well is bought once, with the result read from its swap", async () => {
  const chain = fakeChain();
  assert.deepEqual(await chain.send(), { type: "done", tx: chain.hashOf(0), fresh: FRESH, fee: 100_000n, protocolFee: 0n, received: 555n });
  assert.equal(chain.buys.length, 1);
});

for (const [name, kind] of [
  ["the receipt cannot be read after the send", "receipts"],
  ["the relayer's answer is lost", "answers"],
] as const) {
  test(`landed, but ${name}: found on chain, not bought again`, async () => {
    const chain = fakeChain();
    chain.failing[kind] = 1;
    assert.equal((await chain.send()).type, "done");
    assert.equal(chain.buys.length, 1);
  });
}

test("landed on the last try with a lost answer: done, not failed", async () => {
  const chain = fakeChain();
  chain.failing.sends = 2;
  chain.failing.answers = 1;
  assert.equal((await chain.send()).type, "done");
  assert.equal(chain.buys.length, 1);
});

test("a piece that spends the whole deposit is found too", async () => {
  const chain = fakeChain();
  chain.failing.answers = 1;
  assert.equal((await chain.send({ amount: 50_000_000n })).type, "done");
  assert.equal(chain.buys.length, 1);
});

test("run again after a restart, in a second tab or from a backup: found, not bought again", async () => {
  const chain = fakeChain();
  await chain.send();
  assert.equal((await chain.send()).type, "done");
  assert.equal(chain.buys.length, 1);
});

test("equal pieces of one order, and of another order, are each bought", async () => {
  const chain = fakeChain();
  await chain.send();
  await chain.send({ number: 1 });
  await chain.send({ orderId: "ord_2" });
  assert.equal(chain.buys.length, 3);
});

test("the chain cannot be read any more after a send: failed, and says the piece may have gone out", async () => {
  const chain = fakeChain();
  chain.failing.answers = 1;
  const outcome = await chain.send({}, { onRetry: () => { chain.failing.scans = 99; } });
  assert.equal(outcome.type, "failed");
  assert.match(outcome.type === "failed" ? outcome.error : "", /Check your holdings/);
  assert.equal(chain.buys.length, 1);
});

test("refused every time: failed after three tries with the relayer's reason", async () => {
  const chain = fakeChain();
  chain.failing.sends = 99;
  const outcome = await chain.send();
  assert.deepEqual(outcome, { type: "failed", error: "no price quote for this token right now; not sent" });
  assert.equal(99 - chain.failing.sends, 3);
});

test("left mid-send by an older version: a match by amount and token counts, unless it belongs to another piece", async () => {
  const chain = fakeChain();
  chain.buy(1n, piece.amount, TSLA);
  chain.buy(2n, piece.amount);
  assert.equal((await chain.send({ sentWithRandomNonce: true })).type, "done");
  assert.equal(chain.buys.length, 2);
  assert.equal((await chain.send({ sentWithRandomNonce: true }, { claimed: () => [chain.hashOf(1)] })).type, "done");
  assert.equal(chain.buys.length, 3);
});

test("a paused token holds the piece; also when the pause comes between two tries", async () => {
  const chain = fakeChain();
  chain.status.paused = true;
  assert.deepEqual(await chain.send(), { type: "held" });
  chain.status.paused = false;
  chain.failing.sends = 99;
  assert.deepEqual(await chain.send({}, { onRetry: () => { chain.status.paused = true; } }), { type: "held" });
  assert.equal(chain.buys.length, 0);
});

test("a piece that landed just before the pause is done, not held", async () => {
  const chain = fakeChain();
  await chain.send();
  chain.status.paused = true;
  assert.equal((await chain.send()).type, "done");
});

test("a paused price feed or an unreadable status does not stop a piece", async () => {
  const chain = fakeChain();
  chain.status.oraclePaused = true;
  assert.equal((await chain.send()).type, "done");
  chain.failing.statuses = 1;
  assert.equal((await chain.send({ number: 1 })).type, "done");
});

test("stopped before the send: nothing goes out", async () => {
  const chain = fakeChain();
  assert.deepEqual(await chain.send({}, { stopped: () => true }), { type: "stopped" });
  assert.equal(chain.buys.length, 0);
});

test("the nonce depends on the keys, the deposit, the order and the piece, and fits 64 bits", () => {
  const other = keysFromMnemonic("legal winner thank year wave sausage worth useful legal winner thank yellow");
  const nonces = [
    pieceNonce(keys, piece),
    pieceNonce(keys, { ...piece, number: 1 }),
    pieceNonce(keys, { ...piece, orderId: "ord_2" }),
    pieceNonce(keys, { ...piece, depositIndex: 1n }),
    pieceNonce(other, piece),
  ];
  assert.equal(new Set(nonces).size, nonces.length);
  assert.equal(pieceNonce(keys, { ...piece }), nonces[0]);
  assert.ok(nonces.every((nonce) => nonce > 0n && nonce < 2n ** 64n));
});
