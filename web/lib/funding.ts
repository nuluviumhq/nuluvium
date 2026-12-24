// Where people get USDG and ETH on Robinhood Chain. Across takes USDC (Base, Arbitrum, Ethereum and
// others) and delivers USDG at the address our config uses, and carries ETH for gas; routes read from
// its API on 2026-12-23. The links start from Base; the person can pick another chain there.

const across = (inputToken: string, outputToken: string) => `https://across.to/?from=8453&to=4663&inputToken=${inputToken}&outputToken=${outputToken}`;

export const BRIDGE_LINKS = {
  usdg: across("USDC", "USDG"),
  eth: across("ETH", "ETH"),
  official: "https://docs.robinhood.com/chain/bridging/",
};

/** Spicenet's page about Spice Flow, linked next to its logo. */
export const SPICE_FLOW_URL = "https://spicenet.io/technology/spice-flow";

/** Chains Spice Flow takes funds from (Spicenet's mainnet list without Robinhood Chain; checked in funding.test.ts). Logos from their package. */
export const SPICE_FLOW_CHAINS = [
  { id: 1, name: "Ethereum", logo: "/chains/ethereum.png" },
  { id: 8453, name: "Base", logo: "/chains/base.png" },
  { id: 42161, name: "Arbitrum", logo: "/chains/arbitrum.png" },
  { id: 56, name: "BNB Chain", logo: "/chains/bsc.png" },
  { id: 137, name: "Polygon", logo: "/chains/polygon.png" },
  { id: 143, name: "Monad", logo: "/chains/monad.png" },
  { id: 4114, name: "Citrea", logo: "/chains/citrea.png" },
  { id: 99901, name: "Elysium", logo: "/chains/elysium.svg" },
] as const;
