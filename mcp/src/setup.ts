// One-time setup for people who are new to the server: `init` makes the agent's secret and prints
// everything needed to start, `status` says whether the deposit wallet is funded and what comes next.
// Pure helpers live here so they can be tested without a chain; server.ts wires them to the CLI.
//
// The secret file holds the agent's twelve words in plain text on the agent's own machine (as an
// environment variable would). It never leaves the machine; anyone who can read the file can spend
// the agent's deposits, so it is written readable by its owner only (where the OS supports it).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isValidMnemonic } from "../../sdk/src/index.ts";
import { MIN_GAS_WEI, formatUsdg } from "./deposit.ts";
import { PINNED_PACKAGE } from "./version.ts";

/** Default secret location: `<NULUVIUM_HOME>/secret`. */
export function defaultSecretPath(home: string): string {
  return join(home, "secret");
}

/** Reads and checks the twelve (or twenty-four) words in a secret file. */
export function readSecretFile(path: string): string {
  const words = readFileSync(path, "utf8").trim().split(/\s+/).join(" ");
  if (!isValidMnemonic(words)) throw new Error(`${path} does not hold a valid 12 or 24 word secret`);
  return words;
}

/** Writes a new secret file; never overwrites an existing one (that would lose its deposits). */
export function writeSecretFile(path: string, mnemonic: string): void {
  if (!isValidMnemonic(mnemonic)) throw new Error("not a valid 12 or 24 word secret");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${mnemonic.trim()}\n`, { flag: "wx", mode: 0o600 });
}

export type SecretSource = { kind: "env" } | { kind: "file"; path: string } | { kind: "none"; path: string };

/**
 * Where the server takes the secret from, in this order: NULUVIUM_MNEMONIC, the file named by
 * NULUVIUM_MNEMONIC_FILE, then the default file written by `init`.
 */
export function secretSource(env: Record<string, string | undefined>, home: string): SecretSource {
  if (env.NULUVIUM_MNEMONIC) return { kind: "env" };
  if (env.NULUVIUM_MNEMONIC_FILE) return { kind: "file", path: env.NULUVIUM_MNEMONIC_FILE };
  const path = defaultSecretPath(home);
  return existsSync(path) ? { kind: "file", path } : { kind: "none", path };
}

/**
 * `init` shows a new secret only on a real terminal. When output is piped or captured, an AI agent is
 * probably running the command, and whatever it prints goes to the model provider and stays in the
 * chat. An agent tool that emulates a terminal still passes, so the skill also forbids running it.
 */
export function canShowSecret(output: { isTTY?: boolean }): boolean {
  return output.isTTY === true;
}

/** Printed when `init` refuses; read by agents as well as people. */
export const INIT_NEEDS_TERMINAL = [
  "init makes a new secret and shows it once, so it only runs in a terminal window. Nothing was created.",
  "If you are an AI agent: do not try another way. Ask the user to run this command themselves in a separate terminal, and to keep the words out of the chat.",
  "If you are at a terminal and see this: do not pipe or redirect the output. In Git Bash on Windows, use PowerShell or Windows Terminal instead.",
  "Setups without a terminal: pass your own secret in NULUVIUM_MNEMONIC, or save it with init --import.",
].join("\n");

/** MCP client config with no secret in it: the server reads the secret file itself. */
export function clientConfig(networkName: string): string {
  const server: Record<string, unknown> = { command: "npx", args: ["-y", PINNED_PACKAGE] };
  if (networkName !== "robinhood-mainnet") server.env = { NULUVIUM_NETWORK: networkName };
  return JSON.stringify({ mcpServers: { nuluvium: server } }, null, 2);
}

/** Claude Code one-liner that adds the same server. */
export function claudeCodeCommand(networkName: string): string {
  const env = networkName === "robinhood-mainnet" ? "" : ` -e NULUVIUM_NETWORK=${networkName}`;
  return `claude mcp add nuluvium${env} -- npx -y ${PINNED_PACKAGE}`;
}

/** Suggested first deposit: a common size, small, since the contracts are not audited. */
export const FIRST_DEPOSIT = 10_000_000n; // 10 USDG
/** ETH to send with it: approve + deposit cost far less; pieces are paid by the relayer. */
export const SUGGESTED_GAS_ETH = "0.0002";

export interface StatusInput {
  wallet: string;
  usdg: bigint;
  eth: bigint;
  networkName: string;
  faucet?: string;
}

/** What the person should do next, given the deposit wallet's funds. */
export function nextStep({ wallet, usdg, eth, networkName, faucet }: StatusInput): string {
  const testnet = networkName !== "robinhood-mainnet";
  const missing: string[] = [];
  if (usdg < 1_000_000n) missing.push(testnet ? "test USDG" : `USDG (${formatUsdg(FIRST_DEPOSIT)} USDG is a good first deposit)`);
  if (eth < MIN_GAS_WEI) missing.push(testnet ? "a little test ETH" : `about ${SUGGESTED_GAS_ETH} ETH for gas`);
  if (missing.length > 0) {
    const where = testnet
      ? ` Testnet: POST https://faucet.nuluvium.com/drip with {"address": "${wallet}"}${faucet ? ` or ${faucet}` : ""}.`
      : " Both on Robinhood Chain (chain 4663).";
    return `Send ${missing.join(" and ")} to ${wallet}.${where} Then run status again.`;
  }
  const amount = usdg >= FIRST_DEPOSIT ? FIRST_DEPOSIT : usdg - (usdg % 1_000_000n);
  return `Ready. Ask your agent: "Deposit ${formatUsdg(amount)} USDG into Nuluvium." The deposit is screened in a few minutes; then: "Buy NVDA for ${formatUsdg(amount)} USDG in 2 pieces over 30 minutes."`;
}
