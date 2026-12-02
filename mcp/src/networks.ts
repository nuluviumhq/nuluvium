// Networks and tradable tokens. Only allowlisted tokens can be routed. Minimum outputs come from a
// QuoterV2 quote at the Router's fee tier for every piece (SDK quotedBuy); on testnet the quoter is
// a stand-in for the fixed-price mock router.

import type { Address } from "viem";
import { ROBINHOOD_MAINNET, ROBINHOOD_TESTNET, type NetworkConfig } from "../../sdk/src/index.ts";

export interface TradableToken {
  symbol: string;
  address: Address;
  decimals: number;
  note?: string;
}

export interface Network {
  name: string;
  config: NetworkConfig;
  explorer: string;
  /** Where to get gas on a testnet (shown when the deposit wallet has no ETH). */
  faucet?: string;
  /** Largest deposit the network's approved-set provider accepts, in USDG units; none when unset. */
  depositCap?: bigint;
  /** Where the circuit files are served (downloaded once when not on this machine). */
  artifactsUrl: string;
  tokens: Record<string, TradableToken>;
}

export const NETWORKS: Record<string, Network> = {
  "robinhood-testnet": {
    name: "Robinhood Chain testnet",
    config: ROBINHOOD_TESTNET,
    explorer: "https://explorer.testnet.chain.robinhood.com",
    faucet: "https://faucet.testnet.chain.robinhood.com",
    // The testnet approved-set provider keeps its beta cap (asp/src/screen.js).
    depositCap: 1_000n * 1_000_000n,
    artifactsUrl: "https://nuluvium.com/artifacts",
    tokens: {
      MSTK: {
        symbol: "MSTK",
        address: "0xf2a0289ec25994dC7d22461Afd1dF3B818A0E088",
        decimals: 18,
        note: "Testnet mock stock at a fixed price of 180 tUSDG (no official Uniswap on testnet).",
      },
    },
  },
  // Mainnet (the default since 0.3.0): open to everyone, no deposit cap. Real stock tokens: every one
  // with a Uniswap v3 USDG pool (contracts/deployments/4663-tokens.json).
  "robinhood-mainnet": {
    name: "Robinhood Chain mainnet",
    config: ROBINHOOD_MAINNET,
    // Blockscout, the explorer in viem's `robinhood` chain definition (checked 2026-12-02: it shows
    // the shielded pool contract). Not on *.robinhood.com, so it opens where that domain is blocked.
    explorer: "https://robinhoodchain.blockscout.com",
    artifactsUrl: "https://nuluvium.com/artifacts",
    tokens: {
      META: { symbol: "META", address: "0xc0D6457C16Cc70d6790Dd43521C899C87ce02f35", decimals: 18 },
      NVDA: { symbol: "NVDA", address: "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC", decimals: 18 },
      SPY: { symbol: "SPY", address: "0x117cc2133c37B721F49dE2A7a74833232B3B4C0C", decimals: 18 },
      USO: { symbol: "USO", address: "0xa30FA36Db767ad9eD3f7a60fC79526fB4d56D344", decimals: 18 },
      CRCL: { symbol: "CRCL", address: "0xdF0992E440dD0be65BD8439b609d6D4366bf1CB5", decimals: 18 },
      GLD: { symbol: "GLD", address: "0xC9a981FEE1F9DEc688bb123ccDeCc63D0deBFC4e", decimals: 18 },
      MSTR: { symbol: "MSTR", address: "0xec262a75e413fAfD0dF80480274532C79D42da09", decimals: 18 },
      SPCX: { symbol: "SPCX", address: "0x4a0E65A3EcceC6dBe60AE065F2e7bb85Fae35eEa", decimals: 18 },
      QQQ: { symbol: "QQQ", address: "0xD5f3879160bc7c32ebb4dC785F8a4F505888de68", decimals: 18 },
      AMC: { symbol: "AMC", address: "0x05a3d1Cd21d0C88145E82600E62e7E496e0F222B", decimals: 18 },
      BABA: { symbol: "BABA", address: "0xad25Ac6C84D497db898fa1E8387bf6Af3532a1c4", decimals: 18 },
      RDDT: { symbol: "RDDT", address: "0x05b37Fb53A299a1b874A619e1c4C404D52C36F4C", decimals: 18 },
      TSLA: { symbol: "TSLA", address: "0x322F0929c4625eD5bAd873c95208D54E1c003b2d", decimals: 18 },
      GOOGL: { symbol: "GOOGL", address: "0x2e0847E8910a9732eB3fb1bb4b70a580ADAD4FE3", decimals: 18 },
      PLTR: { symbol: "PLTR", address: "0x894E1EC2D74FFE5AEF8Dc8A9e84686acCB964F2A", decimals: 18 },
      AMZN: { symbol: "AMZN", address: "0x12f190a9F9d7D37a250758b26824B97CE941bF54", decimals: 18 },
      AAPL: { symbol: "AAPL", address: "0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9", decimals: 18 },
      MU: { symbol: "MU", address: "0xfF080c8ce2E5feadaCa0Da81314Ae59D232d4afD", decimals: 18 },
      TSM: { symbol: "TSM", address: "0x58FfE4a942d3885bAa22D7520691F611EF09e7AA", decimals: 18 },
      GME: { symbol: "GME", address: "0x1b0E319c6A659F002271B69dB8A7df2F911c153E", decimals: 18 },
      ANT: { symbol: "ANT", address: "0xbbB6c29bCc3a1028A2B54310DF73F4F7A3bcB373", decimals: 18 },
    },
  },
};
