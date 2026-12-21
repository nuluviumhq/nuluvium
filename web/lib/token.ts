// The Nuluvium token on Robinhood Chain mainnet. While `address` is null, the token rows on the
// landing page and in the docs (components/TokenAddress.tsx, /docs/contracts) render nothing.
// At launch, fill in the address and the Pons page, then deploy: nothing else needs to change.

export interface TokenInfo {
  /** Ticker shown next to the name, without the dollar sign. */
  symbol: string;
  name: string;
  /** Mainnet contract address, checksummed; null until the token is launched. */
  address: `0x${string}` | null;
  /** The token's page on the launchpad, or null. */
  launchpadUrl: string | null;
}

export const NLV_TOKEN: TokenInfo = {
  symbol: "NLV",
  name: "Nuluvium",
  address: "0xAA26a276d39465dBCFC4e8051be5829d4A12C6aD",
  launchpadUrl: "https://ponsfamily.com/launchpad/0xaa26a276d39465dbcfc4e8051be5829d4a12c6ad",
};

/** The token with a known address, or null before launch. */
export function launchedToken(): (TokenInfo & { address: `0x${string}` }) | null {
  return NLV_TOKEN.address ? { ...NLV_TOKEN, address: NLV_TOKEN.address } : null;
}
