// Keep the funding window on www so Spicenet's Privy session cannot replace the app login.
// All other site pages use https://nuluvium.com.
// Other hosts (the workers.dev address, localhost) are left alone.

export const CANONICAL_HOST = "nuluvium.com";
export const FUNDING_HOST = `www.${CANONICAL_HOST}`;
const OUR_HOSTS = new Set([CANONICAL_HOST, FUNDING_HOST]);

/** The URL to redirect to, or null when the request is already on the canonical address. */
export function canonicalRedirect(url: URL): string | null {
  if (!OUR_HOSTS.has(url.hostname)) return null;
  const funding = url.pathname === "/fund" || (url.hostname === FUNDING_HOST &&
    (url.pathname.startsWith("/_next/") || (url.pathname === "/api/rpc" && url.searchParams.get("network") === "mainnet")));
  const host = funding ? FUNDING_HOST : CANONICAL_HOST;
  if (url.protocol === "https:" && url.hostname === host) return null;
  return `https://${host}${url.pathname}${url.search}`;
}
