// Which Robinhood Chain network the app runs on: mainnet (real USDG, the default) or practice
// (testnet with test tokens). The choice is kept on this device only. Switching reloads the app, so
// keys, notes, orders and the order engine always belong to one network.
//
// Plain data with no SDK import: server code and site pages may import it.

import type { TradableToken } from "./tokens.ts";

export type NetworkId = "mainnet" | "practice";

export interface NetworkInfo {
  id: NetworkId;
  chainId: number;
  /** Label for the switch and notes. */
  label: string;
  /** Short line under the switch. */
  note: string;
  /** Name of the stable as shown in amounts. */
  usdg: string;
  explorer: string;
  /** Query string for /api/rpc (the proxy picks the upstream and the allowed log addresses). */
  rpcQuery: string;
  /** Approved-set provider: the published clean-funds lists. */
  aspUrl: string;
  /** Blocks per eth_getLogs query through /api/rpc (lib/rpcPolicy.ts MAX_LOG_RANGE). */
  logChunk: bigint;
  /**
   * Explorer logs API through our proxy (app/api/logs), for the pool's older history: the testnet RPC
   * serves only 10,000 blocks per log query, so a full scan took about 700 requests. Unset: RPC only.
   */
  logsApiPath?: string;
  /** Protocol fee in basis points of each piece: Router v2 on testnet takes 0.1%, Router v1 on mainnet none. */
  protocolFeeBps: bigint;
  /** Test funds (faucet) exist only in practice. */
  faucet: boolean;
  tokens: TradableToken[];
}

const STORAGE_KEY = "nuluvium.network";

/** Stock tokens with a Uniswap v3 USDG pool listed on the mainnet Router (contracts/deployments/4663-tokens.json). */
const MAINNET_TOKENS: TradableToken[] = [
  { symbol: "NVDA", name: "NVIDIA", address: "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC", decimals: 18 },
  { symbol: "TSLA", name: "Tesla", address: "0x322F0929c4625eD5bAd873c95208D54E1c003b2d", decimals: 18 },
  { symbol: "AAPL", name: "Apple", address: "0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9", decimals: 18 },
  { symbol: "SPY", name: "SPDR S&P 500 ETF Trust", address: "0x117cc2133c37B721F49dE2A7a74833232B3B4C0C", decimals: 18 },
  { symbol: "QQQ", name: "Invesco QQQ", address: "0xD5f3879160bc7c32ebb4dC785F8a4F505888de68", decimals: 18 },
  { symbol: "META", name: "Meta Platforms", address: "0xc0D6457C16Cc70d6790Dd43521C899C87ce02f35", decimals: 18 },
  { symbol: "GOOGL", name: "Alphabet Class A", address: "0x2e0847E8910a9732eB3fb1bb4b70a580ADAD4FE3", decimals: 18 },
  { symbol: "AMZN", name: "Amazon", address: "0x12f190a9F9d7D37a250758b26824B97CE941bF54", decimals: 18 },
  { symbol: "PLTR", name: "Palantir Technologies", address: "0x894E1EC2D74FFE5AEF8Dc8A9e84686acCB964F2A", decimals: 18 },
  { symbol: "MSTR", name: "Strategy", address: "0xec262a75e413fAfD0dF80480274532C79D42da09", decimals: 18 },
  { symbol: "GLD", name: "SPDR Gold Trust", address: "0xC9a981FEE1F9DEc688bb123ccDeCc63D0deBFC4e", decimals: 18 },
  { symbol: "USO", name: "United States Oil Fund", address: "0xa30FA36Db767ad9eD3f7a60fC79526fB4d56D344", decimals: 18 },
  { symbol: "CRCL", name: "Circle Internet Group", address: "0xdF0992E440dD0be65BD8439b609d6D4366bf1CB5", decimals: 18 },
  { symbol: "SPCX", name: "Space Exploration Technologies", address: "0x4a0E65A3EcceC6dBe60AE065F2e7bb85Fae35eEa", decimals: 18 },
  { symbol: "AMC", name: "AMC Entertainment", address: "0x05a3d1Cd21d0C88145E82600E62e7E496e0F222B", decimals: 18 },
  { symbol: "BABA", name: "Alibaba", address: "0xad25Ac6C84D497db898fa1E8387bf6Af3532a1c4", decimals: 18 },
  { symbol: "RDDT", name: "Reddit", address: "0x05b37Fb53A299a1b874A619e1c4C404D52C36F4C", decimals: 18 },
  { symbol: "MU", name: "Micron Technology", address: "0xfF080c8ce2E5feadaCa0Da81314Ae59D232d4afD", decimals: 18 },
  { symbol: "TSM", name: "Taiwan Semiconductor", address: "0x58FfE4a942d3885bAa22D7520691F611EF09e7AA", decimals: 18 },
  { symbol: "GME", name: "GameStop", address: "0x1b0E319c6A659F002271B69dB8A7df2F911c153E", decimals: 18 },
  { symbol: "ANT", name: "Anthropic Class A", address: "0xbbB6c29bCc3a1028A2B54310DF73F4F7A3bcB373", decimals: 18 },
];

/**
 * Testnet has no official Uniswap, so the only token is the mock stock MSTK, swapped by a
 * fixed-price mock router (docs/testnet.md).
 */
const PRACTICE_TOKENS: TradableToken[] = [
  { symbol: "MSTK", name: "Mock stock (testnet)", address: "0xf2a0289ec25994dC7d22461Afd1dF3B818A0E088", decimals: 18 },
];

export const NETWORKS: Record<NetworkId, NetworkInfo> = {
  mainnet: {
    id: "mainnet",
    chainId: 4663,
    label: "Mainnet",
    note: "Robinhood Chain · real USDG",
    usdg: "USDG",
    // Blockscout, the explorer in viem's `robinhood` chain (same as the MCP server); not on
    // *.robinhood.com, so it opens where that domain is blocked.
    explorer: "https://robinhoodchain.blockscout.com",
    rpcQuery: "?network=mainnet",
    logChunk: 1_000_000n,
    protocolFeeBps: 0n,
    aspUrl: "https://asp-mainnet.nuluvium.com",
    faucet: false,
    tokens: MAINNET_TOKENS,
  },
  practice: {
    id: "practice",
    chainId: 46630,
    label: "Practice",
    note: "Testnet · test tokens",
    usdg: "tUSDG",
    explorer: "https://explorer.testnet.chain.robinhood.com",
    rpcQuery: "",
    logChunk: 10_000n,
    logsApiPath: "/api/logs",
    protocolFeeBps: 10n,
    aspUrl: "https://asp.nuluvium.com",
    faucet: true,
    tokens: PRACTICE_TOKENS,
  },
};

export const DEFAULT_NETWORK: NetworkId = "mainnet";

/** The network chosen on this device; mainnet on the server, with storage blocked, or before any choice. */
export function activeNetworkId(): NetworkId {
  if (typeof window === "undefined") return DEFAULT_NETWORK;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "practice" ? "practice" : "mainnet";
  } catch {
    return DEFAULT_NETWORK;
  }
}

export const activeNetwork = (): NetworkInfo => NETWORKS[activeNetworkId()];

/** Saves the choice and reloads, so nothing from the other network stays in memory. */
export function switchNetwork(id: NetworkId): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    return; // storage blocked: the app can only run on the default network
  }
  window.location.reload();
}
