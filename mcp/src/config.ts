// Settings shared by the MCP server and the setup commands, read once from the environment
// (see server.ts for the variables). NULUVIUM_RPC_URL is removed from the environment after reading.

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { missingArtifacts } from "./artifacts.ts";
import { NETWORKS } from "./networks.ts";

export const networkName = process.env.NULUVIUM_NETWORK ?? "robinhood-mainnet";
const baseNetwork = NETWORKS[networkName];
if (!baseNetwork) throw new Error(`unknown NULUVIUM_NETWORK ${networkName} (use ${Object.keys(NETWORKS).join(" or ")})`);
if (baseNetwork.config.deployBlock === 0n) throw new Error(`${baseNetwork.name} is not deployed yet`);
// Own RPC (e.g. Alchemy): needed where the public *.robinhood.com RPC is unreachable (some ISPs
// block the domain) or rate-limited. Alchemy accepts at most 10,000 blocks per log query.
const rpcOverride = process.env.NULUVIUM_RPC_URL;
export const network = rpcOverride
  ? {
      ...baseNetwork,
      config: {
        ...baseNetwork.config,
        rpcUrl: rpcOverride,
        logChunk: BigInt(process.env.NULUVIUM_LOG_CHUNK ?? 10_000),
      },
    }
  : baseNetwork;
delete process.env.NULUVIUM_RPC_URL; // may contain an API key
// Own relayer list (e.g. a relayer the agent runs itself); failover works across all of them.
const relayerOverride = process.env.NULUVIUM_RELAYERS?.split(",").map((url) => url.trim().replace(/\/$/, "")).filter(Boolean);
if (relayerOverride?.length) network.config = { ...network.config, relayerUrls: relayerOverride, registry: undefined };

export const home = process.env.NULUVIUM_HOME ?? join(homedir(), ".nuluvium");
const sourceArtifacts = fileURLToPath(new URL("../../testnet/artifacts", import.meta.url));
export const artifacts =
  process.env.NULUVIUM_ARTIFACTS ??
  (existsSync(sourceArtifacts) && missingArtifacts(sourceArtifacts).length === 0 ? sourceArtifacts : join(home, "artifacts"));
