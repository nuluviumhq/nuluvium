import type { Address } from "viem";

/** Where Nuluvium lives on one network. Public values only; secrets are passed separately. */
export interface NetworkConfig {
  chainId: number;
  rpcUrl: string;
  /** Largest block range the RPC accepts for eth_getLogs (public testnet RPC: 100,000, checked 2026-11-26; Alchemy: 10,000). */
  logChunk: bigint;
  entrypoint: Address;
  pool: Address;
  usdg: Address;
  /** Pool scope (Privacy Pools domain separator for this pool). */
  scope: bigint;
  /** L2 block of the pool deployment; log scans start here. */
  deployBlock: bigint;
  /** The Nuluvium Router: swaps, the relayer gas fee (and the protocol fee on v2). */
  router: Address;
  /** Router version, also its EIP-712 domain version: "2" on testnet, "1" on mainnet phase C. */
  routerVersion: "1" | "2";
  /** Routers this deployment used before `router`; read for history only, never sent to. */
  previousRouters: Address[];
  /**
   * RelayerRegistry: relayers that bonded NLV (tNLV on testnet) and may send pieces. Clients pick
   * relayers from it; unset means only `relayerUrls` are used (e.g. an agent's own relayer).
   */
  registry?: Address;
  /** Protocol fee on the USDG side of each piece, in basis points (Router v2 PROTOCOL_FEE_BPS). */
  protocolFeeBps: bigint;
  /**
   * Uniswap QuoterV2 used for minimum outputs (quoteExactInputSingle at the Router's fee tier).
   * Testnet: a stand-in that quotes the fixed-price mock swap router (docs/testnet.md).
   */
  quoter: Address;
  /**
   * Relayers used when the registry cannot be read or lists none (and the only ones when `registry`
   * is unset). Tried in random order; one that is down or refuses is skipped for a while.
   */
  relayerUrls: string[];
  aspUrl: string;
  /**
   * Optional Etherscan-compatible logs API (Blockscout's /api) for the pool's older history. Scans
   * then read all but the newest few chunks from it in a page or two, and only the recent blocks from
   * the RPC. Meant for an RPC with a small log range (Alchemy testnet: 10,000 blocks); when the API
   * fails, scans fall back to the RPC alone.
   */
  logsApiUrl?: string;
}

/** Robinhood Chain testnet deployment (docs/testnet.md). */
export const ROBINHOOD_TESTNET: NetworkConfig = {
  chainId: 46_630,
  rpcUrl: "https://rpc.testnet.chain.robinhood.com",
  // The public RPC refuses log queries over 100,000 blocks (it allowed millions before).
  logChunk: 100_000n,
  entrypoint: "0x1C7Bd821a61A90BA06e21aac4e03640E3D065536",
  pool: "0x2B38bF53acc21a51603E68f5BC3bC8943B01fD4a",
  usdg: "0xd26d58F86cf82c702b558D6E7F159939E97F0Bfa",
  scope: 20883339666151915200592145183006062909365231028523521475069391119255857699183n,
  deployBlock: 153_603_397n,
  router: "0x2A97D783811ADa610223CeBD56d77d72306F0B9e",
  routerVersion: "2",
  previousRouters: ["0x3287C2947f137c20c8BfeB628f800D23b8e5D155"],
  registry: "0xcF69fE69E3B273f66F589c5f912f347144316bB0",
  protocolFeeBps: 10n,
  quoter: "0x42093B3DAb22760EF67849984A81084E564f728e",
  relayerUrls: ["https://relayer.nuluvium.com", "https://relayer2.nuluvium.com"],
  aspUrl: "https://asp.nuluvium.com",
};

/**
 * Robinhood Chain mainnet, phase C (owner-only run, small caps; docs/phase-c-plan.md): Router v1,
 * no registry, no protocol fee. Deployed 2026-12-01 (contracts/deployments/4663.json); owner: the
 * Safe 2-of-2 0x6989882E4000b101696B02d81D5BC714171D9dd6.
 */
export const ROBINHOOD_MAINNET: NetworkConfig = {
  chainId: 4_663,
  rpcUrl: "https://rpc.mainnet.chain.robinhood.com",
  logChunk: 100_000n,
  entrypoint: "0x53434dc7a0aaad3F60c5a57774837dbce64a3Bf7",
  pool: "0x46c999f2E8932568508EcdBB75e8A31fc626646b",
  usdg: "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168",
  scope: 13682659716543466542946129181970375048908930175606642975055904513151937729705n,
  deployBlock: 127_286_634n,
  router: "0x70E7d97bD23f4A1f60CEE47317Ed6617DD7F8FF2",
  routerVersion: "1",
  previousRouters: [],
  protocolFeeBps: 0n,
  // Uniswap QuoterV2 on Robinhood Chain (real prices).
  quoter: "0x33e885eD0Ec9bF04EcfB19341582aADCb4c8A9E7",
  relayerUrls: ["https://relayer-mainnet.nuluvium.com", "https://relayer2-mainnet.nuluvium.com"],
  aspUrl: "https://asp-mainnet.nuluvium.com",
};
