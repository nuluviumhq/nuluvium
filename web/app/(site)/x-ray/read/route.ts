// Reads one wallet for the Wallet X-ray page. Not under /api: that path is closed in the countries
// where the app is not offered, and this page only shows public chain data.
// POST, so the address never appears in a URL, a browser history or a request log. Nothing is stored.

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { originRefusal } from "@/lib/rpcPolicy";
import { isAddress } from "@/lib/xray";
import { readXray, XrayError } from "@/lib/xrayRead";

const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request): Promise<Response> {
  if (originRefusal(request.headers.get("origin"), new URL(request.url).origin)) return answer({ error: "This only serves the X-ray page" }, 403);
  const text = await request.text();
  if (text.length > 200) return answer({ error: "Request too large" }, 413);
  let address: unknown;
  try {
    address = (JSON.parse(text) as { address?: unknown } | null)?.address;
  } catch {
    return answer({ error: "Invalid request" }, 400);
  }
  if (!isAddress(address)) return answer({ error: "That is not a wallet address. It starts with 0x and has 42 characters." }, 400);

  const { env } = await getCloudflareContext({ async: true });
  // XRAY_RPC_URL (optional secret): a separate key, so a busy X-ray cannot slow the app's own reads.
  const secrets = env as unknown as { XRAY_RPC_URL?: string; MAINNET_RPC_URL?: string };
  const rpcUrl = secrets.XRAY_RPC_URL || secrets.MAINNET_RPC_URL;
  if (!rpcUrl) return answer({ error: "Not available right now" }, 503);
  try {
    return answer(await readXray(rpcUrl, address));
  } catch (error) {
    // Only our own short messages; anything else could carry the RPC URL.
    console.error("x-ray read failed:", error instanceof XrayError ? error.message : "unexpected error");
    return answer({ error: "The chain did not answer. Try again in a moment." }, 502);
  }
}
