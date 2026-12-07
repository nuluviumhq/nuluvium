#!/usr/bin/env node
// Nuluvium MCP server (stdio). Runs on the agent's own machine: the secret, the notes and the
// order schedule never leave it. Pieces are sent through the network's relayers (another one when one
// is down or refuses) to the Nuluvium Router, which takes the relayer fee (and on testnet's Router v2
// a 0.1% protocol fee) from the USDG of each piece. The agent never holds or pays NLV.
//
// Environment:
//   NULUVIUM_MNEMONIC   the agent's secret (BIP-39). Never printed or returned. When unset, the server
//                       reads NULUVIUM_MNEMONIC_FILE, else <NULUVIUM_HOME>/secret (written by `init`)
//   NULUVIUM_NETWORK    default "robinhood-mainnet" (real USDG); "robinhood-testnet" to practise
//   NULUVIUM_RPC_URL    optional own RPC (may hold an API key; never printed)
//   NULUVIUM_LOG_CHUNK  blocks per log query with NULUVIUM_RPC_URL (default 10000, Alchemy limit)
//   NULUVIUM_RELAYERS   optional comma-separated relayer URLs instead of the registry's list (each
//                       must still be active in the RelayerRegistry, or Router v2 refuses its pieces)
//   NULUVIUM_HOME       default ~/.nuluvium (order schedule; local only)
//   NULUVIUM_ARTIFACTS  circuit files folder. Default: testnet/artifacts when run from the source
//                       tree with the files there, else ~/.nuluvium/artifacts (downloaded once)

import { ensureArtifacts } from "./artifacts.ts";

// stdout carries the MCP protocol; anything a library prints must go to stderr.
console.log = console.error;
console.info = console.error;

// Reads the settings (and checks the network) before anything else runs.
const { artifacts, home, network, networkName } = await import("./config.ts");

// `npx -y @nuluvium/mcp --prepare`: one-time setup before adding the server to an MCP client. The
// first npx run installs the package (over a minute, longer than many clients wait for a server to
// start) and the circuit files are 23 MB; doing both here makes later starts take seconds.
// Needs no secret.
if (process.argv.includes("--prepare")) {
  await ensureArtifacts(artifacts, network.artifactsUrl, (message) => console.error(`[nuluvium] ${message}`));
  console.error(`[nuluvium] ready: package installed, circuit files in ${artifacts}. Add the server to your MCP client now.`);
  process.exit(0);
}

// `npx -y @nuluvium/mcp init` and `status`: guided setup for people new to the server (setup.ts).
// The server is not started; the process ends on its own once the command is done (calling
// process.exit while the RPC client's sockets are still closing aborts Node on Windows).
const command = process.argv[2];
if (command === "init" || command === "status") {
  const { runCli } = await import("./cli.ts");
  process.exitCode = await runCli(command, { network, networkName, home, artifacts, importSecret: process.argv.includes("--import") });
} else {
  await import("./serve.ts");
}
