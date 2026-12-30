// The read-only tools. Every answer comes from public sources: the SDK's mainnet config, the listed
// token file, the relayer's /quote, the mainnet stats Worker and QuoterV2 eth_calls. No tool takes a
// key, a mnemonic or a wallet address, so this server never learns who is asking about what.

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createPublicClient, fallback, getAddress, http, type Address, type PublicClient } from "viem";
import { z } from "zod";
import { ROBINHOOD_MAINNET as MAINNET } from "../../sdk/src/config.ts";
import { crowdAdvice } from "../../sdk/src/crowd.ts";
import { quoteSwap } from "../../sdk/src/quote.ts";
import { COMMON_DEPOSIT_SIZES, depositSizeAdvice } from "../../sdk/src/sizes.ts";
import listed from "../../contracts/deployments/4663-tokens.json";

export interface Env {
  /** Public Robinhood Chain RPC, used when the private one fails. */
  RPC_URL: string;
  /** Secret: private RPC (Alchemy). The public RPC refuses many calls from Cloudflare's network. Never logged. */
  PRIVATE_RPC_URL?: string;
  STATS_URL: string;
}

const EXPLORER = "https://robinhoodchain.blockscout.com";
const USDG_UNIT = 1_000_000n;
/** Smallest piece the local server routes (mcp/src/serve.ts MIN_PIECE). */
const MIN_PIECE = USDG_UNIT;
const LOCAL_PACKAGE = "@nuluvium/mcp";
const DOCS = "https://nuluvium.com/docs/agents";
const FETCH_TIMEOUT_MS = 8_000;

interface ListedToken {
  symbol: string;
  name: string;
  address: Address;
  decimals: number;
}

/** Listed stock tokens; names drop the issuer suffix ("NVIDIA • Robinhood Token" → "NVIDIA"). */
const TOKENS: ListedToken[] = (listed.tokens as ListedToken[]).map((token) => ({
  symbol: token.symbol,
  name: token.name.replace(/\s*•\s*Robinhood Token$/, ""),
  address: getAddress(token.address),
  decimals: token.decimals,
}));

const findToken = (symbol: string) => TOKENS.find((token) => token.symbol.toLowerCase() === symbol.trim().toLowerCase());

/** USDG units as a plain decimal string, cents kept. */
const usdg = (units: bigint) => {
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const whole = abs / USDG_UNIT;
  const cents = ((abs % USDG_UNIT) * 100n) / USDG_UNIT;
  return `${negative ? "-" : ""}${whole}.${cents.toString().padStart(2, "0")}`;
};

/** Token base units as a decimal string with up to 6 decimals. */
const tokenAmount = (units: bigint, decimals: number) => {
  const scale = 10n ** BigInt(decimals);
  const whole = units / scale;
  const fraction = ((units % scale) * 1_000_000n) / scale;
  return `${whole}.${fraction.toString().padStart(6, "0")}`.replace(/\.?0+$/, "") || "0";
};

const toUnits = (amount: number) => BigInt(Math.round(amount * 100)) * (USDG_UNIT / 100n);

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return (await response.json()) as T;
}

/** The relayer fee for one piece right now, from the first relayer that answers. */
async function relayerFee(): Promise<{ fee: bigint; relayer: string }> {
  for (const url of MAINNET.relayerUrls) {
    try {
      const quote = await fetchJson<{ fee: string; name: string }>(`${url}/quote`);
      return { fee: BigInt(quote.fee), relayer: quote.name };
    } catch {
      // Try the next relayer.
    }
  }
  throw new Error("no relayer answered");
}

const text = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] });
const failure = (message: string) => ({ content: [{ type: "text" as const, text: message }], isError: true });

/** Wraps a handler so a thrown error becomes a plain tool error (never the RPC URL or a stack). */
function safe<A>(handler: (args: A) => Promise<ReturnType<typeof text>>) {
  return async (args: A) => {
    try {
      return await handler(args);
    } catch (error) {
      const short = (error as { shortMessage?: string }).shortMessage ?? (error instanceof Error ? error.message : "unknown error");
      return failure(`Could not answer just now: ${short.split("\n")[0]}`);
    }
  };
}

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

export function registerTools(server: McpServer, env: Env) {
  const rpc = (url: string) => http(url, { timeout: FETCH_TIMEOUT_MS, retryCount: 1 });
  const transport = env.PRIVATE_RPC_URL ? fallback([rpc(env.PRIVATE_RPC_URL), rpc(env.RPC_URL)]) : rpc(env.RPC_URL);
  const client = createPublicClient({ transport }) as PublicClient;

  server.registerTool(
    "list_markets",
    {
      title: "Listed stock tokens",
      description:
        "Lists the stock tokens Nuluvium can route on Robinhood Chain mainnet (chain 4663): symbol, name, contract address and explorer link. Orders are paid in USDG.",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    safe(async () =>
      text({
        network: "Robinhood Chain mainnet (chain 4663)",
        payWith: { symbol: "USDG", address: MAINNET.usdg, decimals: 6 },
        tokens: TOKENS.map((token) => ({ ...token, explorer: `${EXPLORER}/address/${token.address}` })),
      }),
    ),
  );

  server.registerTool(
    "quote_order",
    {
      title: "Quote a private order",
      description:
        "Estimates a buy of a listed stock token with USDG, split into pieces the way Nuluvium routes it: the relayer fee per piece, the tokens the pieces would get at current Uniswap prices, and the average price. An estimate only: real pieces have random sizes and each is quoted again when it is sent, with 1% price protection. Placing the order needs the local server (see how_to_trade).",
      inputSchema: {
        token: z.string().min(1).max(12).describe("Stock token symbol, e.g. NVDA (list_markets has all of them)"),
        usdgAmount: z.number().positive().max(1_000_000).describe("USDG to spend in total"),
        pieces: z.number().int().min(1).max(20).default(5).describe("How many pieces (1 to 20)"),
      },
      annotations: READ_ONLY,
    },
    safe(async ({ token, usdgAmount, pieces }: { token: string; usdgAmount: number; pieces: number }) => {
      const stock = findToken(token);
      if (!stock) return failure(`${token} is not listed. Listed: ${TOKENS.map((item) => item.symbol).join(", ")}.`);
      const amount = toUnits(usdgAmount);
      if (amount < MIN_PIECE * BigInt(pieces)) return failure(`Each piece must be at least ${usdg(MIN_PIECE)} USDG; lower the piece count or raise the amount.`);

      const { fee, relayer } = await relayerFee();
      // Equal pieces stand in for the random sizes; the fee comes out of each piece before the swap.
      const piece = amount / BigInt(pieces);
      const swapped = piece - fee;
      if (swapped <= 0n) return failure(`A piece of ${usdg(piece)} USDG does not cover the ${usdg(fee)} USDG relayer fee.`);
      const outPerPiece = await quoteSwap(client, MAINNET, MAINNET.usdg, stock.address, swapped);
      const tokensOut = outPerPiece * BigInt(pieces);
      const totalFees = fee * BigInt(pieces);
      const spent = swapped * BigInt(pieces);
      const scale = 10n ** BigInt(stock.decimals);
      const averagePrice = tokensOut > 0n ? (spent * scale) / tokensOut : 0n;

      return text({
        token: stock.symbol,
        usdgAmount: usdg(amount),
        pieces,
        relayerFeePerPiece: usdg(fee),
        relayerFeesTotal: usdg(totalFees),
        protocolFee: "none on mainnet (Router v1)",
        estimatedTokens: tokenAmount(tokensOut, stock.decimals),
        averagePriceUsdg: usdg(averagePrice),
        quotedBy: `Uniswap v3 QuoterV2 at the Router's fee tier; relayer fee from ${relayer}`,
        note: "Estimate. Pieces get random sizes and times, go to fresh addresses, and each is quoted again when sent. The pool's swap fee and price impact are inside the token estimate.",
      });
    }),
  );

  server.registerTool(
    "deposit_size_advice",
    {
      title: "Deposit size advice",
      description:
        "Deposits into the shielded pool are public. An unusual amount (137.42) is easier to pick out than a common one (100). Splits an amount into the common sizes (1,000, 500, 250, 100, 50, 25, 10 USDG). Advice only: any amount of 1 USDG or more works.",
      inputSchema: { usdgAmount: z.number().positive().max(10_000_000).describe("USDG you plan to deposit") },
      annotations: READ_ONLY,
    },
    safe(async ({ usdgAmount }: { usdgAmount: number }) => {
      const advice = depositSizeAdvice(toUnits(usdgAmount));
      return text({
        amount: usdg(toUnits(usdgAmount)),
        alreadyCommon: advice.common,
        depositsOf: advice.split.map(usdg),
        leftInWallet: usdg(advice.rest),
        commonSizes: COMMON_DEPOSIT_SIZES.map(usdg),
      });
    }),
  );

  server.registerTool(
    "get_crowd",
    {
      title: "Crowd size and activity",
      description:
        "How many wallets have approved deposits in the mainnet pool (the crowd a piece hides in), what that means for privacy, and how much was routed in the last 24 hours, 7 days and in all. From stats.nuluvium.com, refreshed every 10 minutes.",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    safe(async () => {
      const stats = await fetchJson<{
        updatedAt: number;
        poolUsdg: string;
        crowd: { deposits: number; approvedDeposits: number; approvedDepositors: number };
        // A window is null while the crowd is thin: the stats Worker hides recent detail then.
        routed: Record<"24h" | "7d" | "all", { pieces: number; usdg: string; sells: number } | null>;
      }>(env.STATS_URL);
      const advice = crowdAdvice({ approvedDeposits: stats.crowd.approvedDeposits, approvedDepositors: stats.crowd.approvedDepositors, includesYou: false });
      const routed = (window: "24h" | "7d" | "all") => {
        const figures = stats.routed[window];
        return figures ? { pieces: figures.pieces, usdg: usdg(BigInt(figures.usdg)), sells: figures.sells } : "hidden while the crowd is thin";
      };
      return text({
        updatedAt: new Date(stats.updatedAt * 1000).toISOString(),
        approvedDepositors: stats.crowd.approvedDepositors,
        approvedDeposits: stats.crowd.approvedDeposits,
        privacyLevel: advice.level,
        ...(advice.message ? { warning: advice.message } : {}),
        shieldedUsdg: usdg(BigInt(stats.poolUsdg)),
        routed: { last24h: routed("24h"), last7d: routed("7d"), all: routed("all") },
        source: "https://nuluvium.com/stats",
      });
    }),
  );

  server.registerTool(
    "get_contracts",
    {
      title: "Contracts and verification",
      description:
        "Nuluvium's contracts on Robinhood Chain mainnet with explorer links: the shielded pool and entrypoint (Privacy Pools v1.3.0, unchanged), the Nuluvium Router (source verified), USDG, the owner Safe, the ERC-8004 agent entry and the NLV token.",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    safe(async () => {
      const link = (address: string) => `${EXPLORER}/address/${address}`;
      return text({
        network: "Robinhood Chain mainnet (chain 4663)",
        contracts: [
          { name: "Shielded pool (Privacy Pools v1.3.0)", address: MAINNET.pool, explorer: link(MAINNET.pool) },
          { name: "Entrypoint (Privacy Pools)", address: MAINNET.entrypoint, explorer: link(MAINNET.entrypoint) },
          {
            name: "Router v1 (Nuluvium)",
            address: MAINNET.router,
            explorer: link(MAINNET.router),
            sourceVerified: `https://repo.sourcify.dev/4663/${MAINNET.router}`,
          },
          { name: "USDG (Global Dollar)", address: MAINNET.usdg, explorer: link(MAINNET.usdg) },
          { name: "Owner: Safe, 2 of 2", address: "0x6989882E4000b101696B02d81D5BC714171D9dd6", explorer: link("0x6989882E4000b101696B02d81D5BC714171D9dd6") },
        ],
        erc8004: {
          agentId: 28589,
          identityRegistry: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
          registrationFile: "https://nuluvium.com/.well-known/agent-registration.json",
        },
        token: {
          symbol: "NLV",
          address: "0xAA26a276d39465dBCFC4e8051be5829d4A12C6aD",
          explorer: link("0xAA26a276d39465dBCFC4e8051be5829d4A12C6aD"),
          note: "Community token. Not needed to use Nuluvium: fees are paid in USDG.",
        },
        audit: "The contracts are not audited.",
        docs: "https://nuluvium.com/docs/contracts",
        source: "https://github.com/nuluviumhq/nuluvium",
      });
    }),
  );

  server.registerTool(
    "how_to_trade",
    {
      title: "How to trade privately",
      description:
        "This server only reads. To deposit, route orders and sell, an agent runs Nuluvium's local MCP server (npx @nuluvium/mcp), which keeps its secret and notes on its own machine. Returns the setup commands, the client config, the fees and where Nuluvium is not offered.",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    safe(async () =>
      text({
        why: "Every trade on Robinhood Chain is public. Nuluvium splits an order into pieces of random size and time, each bought from a fresh address and paid from a shielded USDG balance, so the trades do not trace back to the agent's wallet for other readers of the chain. It is not private from Robinhood, which issues the tokens and runs the chain.",
        localServer: {
          package: LOCAL_PACKAGE,
          npm: `https://www.npmjs.com/package/${LOCAL_PACKAGE}`,
          setup: `npx -y ${LOCAL_PACKAGE} init`,
          claudeCode: `claude mcp add nuluvium -- npx -y ${LOCAL_PACKAGE}`,
          config: { mcpServers: { nuluvium: { command: "npx", args: ["-y", LOCAL_PACKAGE] } } },
          secret: "The user runs init in their own terminal, never the agent: init prints the secret, and anything an agent prints or reads goes to its model provider and stays in the chat. An agent must not run init or open ~/.nuluvium/secret. init makes a new secret for the agent and keeps it in ~/.nuluvium/secret on its machine. Nuluvium's servers never see it. The relayers, both run by Nuluvium, do receive each piece's fresh address, token and amount with the machine's IP address, and the RPC service can tie the fresh addresses to the deposit wallet.",
        },
        steps: [
          "Ask the user to run init in a separate terminal, outside the chat, and to write the twelve words down offline. They share only the deposit wallet address, never the words.",
          "Send that wallet USDG and about 0.0002 ETH for gas, both on Robinhood Chain mainnet. npx -y @nuluvium/mcp status says when it is ready.",
          "deposit: put USDG in the shielded pool (deposit_size_advice suggests common sizes).",
          "Wait for the clean-funds check to approve the deposit, usually within a minute.",
          "route_order: buy a stock token in pieces over a time window.",
          "get_fills / get_holdings: see the pieces; sell from the fresh addresses back to USDG.",
        ],
        fees: "Relayer fee per piece: the larger of 0.10 USDG and gas + 20%. No protocol fee on mainnet. No NLV needed.",
        notOffered:
          "Not offered in the United States (stock tokens are not for US persons), places on the token issuer's prohibited list, Canada, Switzerland, the United Kingdom or, for now, the European Union. The app refuses visitors from these places and over Tor, and deposits are screened.",
        risk: "The contracts are not audited. Deposit only what you can afford to lose.",
        docs: DOCS,
      }),
    ),
  );
}
