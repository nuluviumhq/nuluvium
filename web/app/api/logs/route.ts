// Logs API proxy for practice mode: the testnet pool's older history from the explorer, in one or two
// requests instead of about 700 RPC log queries (the testnet RPC serves 10,000 blocks per query).
// The SDK reads only the newest blocks from /api/rpc and falls back to the RPC alone if this fails.
// Rules: lib/logsPolicy.ts. Public explorer data; nothing is stored or logged here.

import { isBlockedCountry } from "@/lib/geo";
// The config entry only: the full SDK pulls in snarkjs/WebAssembly, which Workers cannot compile.
import { ROBINHOOD_TESTNET } from "@nuluvium/sdk/config";
import { logsUpstream } from "@/lib/logsPolicy";

const refuse = (message: string, status: number) => Response.json({ status: "0", message, result: null }, { status });

export async function GET(request: Request): Promise<Response> {
  // Second line of the country check (custom-worker.ts is the first): Cloudflare sets this header.
  if (isBlockedCountry(request.headers.get("cf-ipcountry"))) return refuse("Nuluvium is not available in your country", 451);
  const upstream = logsUpstream(new URL(request.url).searchParams, ROBINHOOD_TESTNET.pool);
  if ("refusal" in upstream) return refuse(upstream.refusal, 400);
  try {
    const response = await fetch(upstream.url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) return refuse(`explorer answered ${response.status}`, 502);
    return new Response(await response.text(), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
  } catch {
    return refuse("explorer unreachable", 502);
  }
}
