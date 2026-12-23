// Where people get USDG and ETH on Robinhood Chain. Across takes USDC (Base, Arbitrum, Ethereum and
// others) and delivers USDG at the address our config uses, and carries ETH for gas; routes read from
// its API on 2026-12-23. The links start from Base; the person can pick another chain there.

const across = (inputToken: string, outputToken: string) => `https://across.to/?from=8453&to=4663&inputToken=${inputToken}&outputToken=${outputToken}`;

export const BRIDGE_LINKS = {
  usdg: across("USDC", "USDG"),
  eth: across("ETH", "ETH"),
  official: "https://docs.robinhood.com/chain/bridging/",
};
