// `npx -y @nuluvium/mcp init` and `npx -y @nuluvium/mcp status`, for a person at a terminal (not the
// MCP protocol). Output goes to stdout; the secret is printed once, by `init`, only when it is
// new and only on a real terminal (canShowSecret in setup.ts).

import { existsSync } from "node:fs";
import { formatEther } from "viem";
import { depositAccount, erc20Abi, keysFromMnemonic, newMnemonic, publicClientFor } from "../../sdk/src/index.ts";
import { ensureArtifacts } from "./artifacts.ts";
import { formatUsdg } from "./deposit.ts";
import type { Network } from "./networks.ts";
import {
  FIRST_DEPOSIT,
  INIT_NEEDS_TERMINAL,
  SUGGESTED_GAS_ETH,
  canShowSecret,
  claudeCodeCommand,
  clientConfig,
  defaultSecretPath,
  nextStep,
  readSecretFile,
  secretSource,
  writeSecretFile,
} from "./setup.ts";
import { PINNED_PACKAGE } from "./version.ts";

export interface CliContext {
  network: Network;
  networkName: string;
  home: string;
  artifacts: string;
  /** `init --import`: store the secret given in NULUVIUM_MNEMONIC instead of making a new one. */
  importSecret: boolean;
}

const print = (text = "") => process.stdout.write(`${text}\n`);

/** Runs a command and returns the process exit code (0 when it worked). */
export async function runCli(command: "init" | "status", context: CliContext): Promise<number> {
  try {
    if (command === "init") await init(context);
    else await status(context);
    return 0;
  } catch (error) {
    // viem messages can carry the RPC URL (with an API key): print the short form, URLs removed.
    const short = (error as { shortMessage?: string }).shortMessage;
    const message = short ?? (error instanceof Error ? error.message : String(error));
    process.stderr.write(`[nuluvium] ${message.replace(/https?:\/\/\S+/g, "<rpc>")}\n`);
    return 1;
  }
}

async function init({ network, networkName, home, artifacts, importSecret }: CliContext): Promise<void> {
  const path = process.env.NULUVIUM_MNEMONIC_FILE ?? defaultSecretPath(home);
  let mnemonic: string;
  let created = false;

  if (existsSync(path)) {
    mnemonic = readSecretFile(path);
    print(`Already set up: the agent's secret is in ${path} (kept as it is).`);
  } else if (importSecret) {
    const given = process.env.NULUVIUM_MNEMONIC;
    if (!given) throw new Error("init --import stores the secret in NULUVIUM_MNEMONIC; set it first");
    writeSecretFile(path, given);
    mnemonic = given;
    print(`Secret from NULUVIUM_MNEMONIC saved to ${path}.`);
  } else {
    // Checked before anything is written: a saved secret nobody has seen would have no backup.
    if (!canShowSecret(process.stdout)) throw new Error(INIT_NEEDS_TERMINAL);
    mnemonic = newMnemonic();
    writeSecretFile(path, mnemonic);
    created = true;
  }
  delete process.env.NULUVIUM_MNEMONIC;

  const wallet = depositAccount(keysFromMnemonic(mnemonic)).address;

  if (created) {
    print("New agent secret made. Write these 12 words down and keep them offline:");
    print();
    print(`  ${mnemonic}`);
    print();
    print(`They are saved in ${path} on this machine only. They are the only way to reach the`);
    print("agent's deposits: Nuluvium cannot recover them. Anyone who can read that file can spend them.");
  }

  print();
  print("Circuit files (about 23 MB, downloaded once):");
  await ensureArtifacts(artifacts, network.artifactsUrl, (message) => print(`  ${message}`));
  print(`  ready in ${artifacts}`);

  print();
  print(`1. Fund the agent's deposit wallet on ${network.name}:`);
  print(`   ${wallet}`);
  if (networkName === "robinhood-mainnet") {
    print(`   Send USDG (${formatUsdg(FIRST_DEPOSIT)} USDG is a good first deposit) and about ${SUGGESTED_GAS_ETH} ETH for gas.`);
    print("   Real money, contracts not audited: start small.");
  } else {
    print(`   Test funds: POST https://faucet.nuluvium.com/drip with {"address": "${wallet}"}`);
  }
  print();
  print("2. Add the server to your MCP client (no secret goes in the config).");
  print(`   Claude Code:  ${claudeCodeCommand(networkName)}`);
  print("   Claude Desktop, Cursor and others, in the client's MCP config:");
  for (const line of clientConfig(networkName).split("\n")) print(`   ${line}`);
  print();
  print("3. Check the wallet and get your first prompt:");
  print(`   npx -y ${PINNED_PACKAGE} status${networkName === "robinhood-mainnet" ? "" : ` (with NULUVIUM_NETWORK=${networkName})`}`);
  print();
  print("Not for US persons or people in the EU, UK, Canada, Switzerland or the issuer's prohibited");
  print("countries. Terms: https://nuluvium.com/terms");
}

async function status({ network, networkName, home }: CliContext): Promise<void> {
  const source = secretSource(process.env, home);
  if (source.kind === "none") throw new Error(`no secret yet: the user runs "npx -y ${PINNED_PACKAGE} init" in their own terminal first (not through an agent)`);
  const mnemonic = source.kind === "env" ? (process.env.NULUVIUM_MNEMONIC as string) : readSecretFile(source.path);
  delete process.env.NULUVIUM_MNEMONIC;
  const wallet = depositAccount(keysFromMnemonic(mnemonic)).address;

  const client = publicClientFor(network.config);
  const [eth, usdg] = await Promise.all([
    client.getBalance({ address: wallet }),
    client.readContract({ address: network.config.usdg, abi: erc20Abi, functionName: "balanceOf", args: [wallet] }) as Promise<bigint>,
  ]);

  print(`${network.name}, deposit wallet ${wallet}`);
  print(`  USDG: ${formatUsdg(usdg)}`);
  print(`  ETH:  ${formatEther(eth)}`);
  print();
  print(nextStep({ wallet, usdg, eth, networkName, faucet: network.faucet }));
}
