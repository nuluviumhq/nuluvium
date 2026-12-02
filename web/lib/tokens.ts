// Tokens the app can trade on the active network (lib/network.ts): the listed stock tokens on
// mainnet, the mock stock MSTK in practice. Prices come from a QuoterV2 quote (lib/chain.ts quoteOut);
// on testnet the quoter is a stand-in for the mock router, so the same code reads Uniswap on mainnet.

import { activeNetwork } from "./network.ts";

export interface TradableToken {
  symbol: string;
  name: string;
  address: `0x${string}`;
  decimals: number;
}

/** Tokens of the network chosen on this device. In React render, use useNetwork().tokens instead. */
export const tradableTokens = (): TradableToken[] => activeNetwork().tokens;

/** Worst price accepted per piece and per sale: 1% below a fresh quote (the relayer refuses more than 5%). */
export const SLIPPAGE_BPS = 100;
