// The chain reads behind the Wallet X-ray: one batch of RPC calls per lookup. Server only.
// Nothing is cached, stored or logged, and errors never carry the RPC URL or the address. A cache
// would be a list of looked-up wallets: even hashed, every address on a public chain can be hashed
// and compared. The rate limit in custom-worker.ts bounds the cost instead.

import { ROBINHOOD_MAINNET } from "@nuluvium/sdk/config";
import { NETWORKS } from "./network.ts";
import { type Book, type RawTransfer, type Xray, buildXray, firstFunding, isContractCode } from "./xray.ts";

export const XRAY_BOOK: Book = {
  usdg: ROBINHOOD_MAINNET.usdg,
  // WETH9() of the Uniswap QuoterV2 on Robinhood Chain (read 2026-12-22).
  weth: "0x0bd7d308f8e1639fab988df18a8011f41eacad73",
  stocks: NETWORKS.mainnet.tokens,
};

/** Newest transfers read per direction, the most one alchemy_getAssetTransfers call returns. */
const MAX_TRANSFERS = 1000;
const TIMEOUT_MS = 12_000;

export class XrayError extends Error {}

type Call = [method: string, params: unknown[]];

async function batch(rpcUrl: string, calls: Call[]): Promise<unknown[]> {
  let answers: Array<{ id: number; result?: unknown; error?: { code?: number } }>;
  try {
    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(calls.map(([method, params], id) => ({ jsonrpc: "2.0", id, method, params }))),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new XrayError(`RPC answered ${response.status}`);
    answers = await response.json();
  } catch (error) {
    throw error instanceof XrayError ? error : new XrayError("RPC unreachable");
  }
  if (!Array.isArray(answers)) throw new XrayError("RPC refused the batch");
  return calls.map(([method], id) => {
    const answer = answers.find((entry) => entry.id === id);
    if (!answer || answer.error || answer.result === undefined) throw new XrayError(`${method} failed`);
    return answer.result;
  });
}

type TransferPage = { transfers: RawTransfer[]; pageKey?: string };
type BalancePage = { tokenBalances: Array<{ contractAddress: string; tokenBalance: string | null }> };

/** Eight RPC calls at most: seven in one batch, then the funder's code. */
export async function readXray(rpcUrl: string, address: string): Promise<Xray> {
  const transfers = (filter: Record<string, string>, order: "asc" | "desc", count: number): Call => [
    "alchemy_getAssetTransfers",
    [{ ...filter, category: ["external", "internal", "erc20"], withMetadata: true, excludeZeroValue: true, order, maxCount: `0x${count.toString(16)}` }],
  ];
  const listed = [XRAY_BOOK.usdg, XRAY_BOOK.weth, ...XRAY_BOOK.stocks.map((token) => token.address)];
  const [incoming, outgoing, first, all, known, native, code] = (await batch(rpcUrl, [
    transfers({ toAddress: address }, "desc", MAX_TRANSFERS),
    transfers({ fromAddress: address }, "desc", MAX_TRANSFERS),
    transfers({ toAddress: address }, "asc", 50),
    ["alchemy_getTokenBalances", [address, "erc20"]],
    // The listed tokens by name: a wallet full of spam does not fit them on the first page above.
    ["alchemy_getTokenBalances", [address, listed]],
    ["eth_getBalance", [address, "latest"]],
    ["eth_getCode", [address, "latest"]],
  ])) as [TransferPage, TransferPage, TransferPage, BalancePage, BalancePage, string, string];

  const balances = new Map<string, bigint>();
  for (const { contractAddress, tokenBalance } of [...all.tokenBalances, ...known.tokenBalances]) {
    if (tokenBalance && tokenBalance !== "0x") balances.set(contractAddress.toLowerCase(), BigInt(tokenBalance));
  }

  const funding = firstFunding(address, first.transfers, XRAY_BOOK);
  const funderCode = funding ? ((await batch(rpcUrl, [["eth_getCode", [funding.from, "latest"]]])) as [string])[0] : null;

  return buildXray(
    {
      address,
      incoming: incoming.transfers,
      outgoing: outgoing.transfers,
      moreIn: Boolean(incoming.pageKey),
      moreOut: Boolean(outgoing.pageKey),
      nativeWei: BigInt(native),
      balances,
      isContract: isContractCode(code),
      funding: funding && { ...funding, fromContract: isContractCode(funderCode) },
    },
    XRAY_BOOK,
    Math.floor(Date.now() / 1000),
  );
}
