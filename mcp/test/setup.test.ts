import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { newMnemonic } from "../../sdk/src/index.ts";
import { MIN_GAS_WEI } from "../src/deposit.ts";
import { canShowSecret, claudeCodeCommand, clientConfig, defaultSecretPath, nextStep, readSecretFile, secretSource, writeSecretFile } from "../src/setup.ts";
import { PINNED_PACKAGE } from "../src/version.ts";

const wallet = "0x0000000000000000000000000000000000000001";
const tempHome = () => mkdtempSync(join(tmpdir(), "nuluvium-setup-"));

test("a secret file is written once, read back, and never overwritten", () => {
  const home = tempHome();
  const path = defaultSecretPath(home);
  const words = newMnemonic();
  writeSecretFile(path, words);
  assert.equal(readSecretFile(path), words);
  assert.throws(() => writeSecretFile(path, newMnemonic()), /EEXIST/);
  assert.equal(readSecretFile(path), words);
  if (process.platform !== "win32") assert.equal(statSync(path).mode & 0o777, 0o600);
});

test("a new secret is shown on a terminal only", () => {
  assert.equal(canShowSecret({ isTTY: true }), true);
  assert.equal(canShowSecret({ isTTY: false }), false);
  assert.equal(canShowSecret({}), false); // Node leaves isTTY undefined on pipes and files
});

test("init with captured output, as when an agent runs it, makes and prints no secret", () => {
  const home = tempHome();
  const env: NodeJS.ProcessEnv = { ...process.env, NULUVIUM_HOME: home, NULUVIUM_NETWORK: "robinhood-testnet" };
  delete env.NULUVIUM_MNEMONIC;
  delete env.NULUVIUM_MNEMONIC_FILE;
  const server = fileURLToPath(new URL("../src/server.ts", import.meta.url));
  const run = spawnSync(process.execPath, [server, "init"], { env, encoding: "utf8", timeout: 60_000 });
  assert.equal(run.status, 1);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, /Ask the user to run this command themselves/);
  assert.equal(existsSync(defaultSecretPath(home)), false);
});

test("invalid secrets are refused on write and on read", () => {
  const home = tempHome();
  assert.throws(() => writeSecretFile(join(home, "a"), "not twelve words"), /valid 12 or 24 word/);
  const bad = join(home, "b");
  writeFileSync(bad, "abandon ".repeat(12));
  assert.throws(() => readSecretFile(bad), /does not hold a valid/);
});

test("the secret comes from the environment, then the named file, then the default file", () => {
  const home = tempHome();
  assert.deepEqual(secretSource({}, home), { kind: "none", path: defaultSecretPath(home) });
  writeSecretFile(defaultSecretPath(home), newMnemonic());
  assert.deepEqual(secretSource({}, home), { kind: "file", path: defaultSecretPath(home) });
  assert.deepEqual(secretSource({ NULUVIUM_MNEMONIC_FILE: "/elsewhere" }, home), { kind: "file", path: "/elsewhere" });
  assert.deepEqual(secretSource({ NULUVIUM_MNEMONIC: "x", NULUVIUM_MNEMONIC_FILE: "/elsewhere" }, home), { kind: "env" });
});

test("client config carries no secret; testnet adds only the network", () => {
  const mainnet = JSON.parse(clientConfig("robinhood-mainnet"));
  assert.deepEqual(mainnet, { mcpServers: { nuluvium: { command: "npx", args: ["-y", PINNED_PACKAGE] } } });
  const testnet = JSON.parse(clientConfig("robinhood-testnet"));
  assert.deepEqual(testnet.mcpServers.nuluvium.env, { NULUVIUM_NETWORK: "robinhood-testnet" });
  assert.doesNotMatch(clientConfig("robinhood-testnet"), /MNEMONIC/);
  assert.equal(claudeCodeCommand("robinhood-mainnet"), `claude mcp add nuluvium -- npx -y ${PINNED_PACKAGE}`);
  assert.match(claudeCodeCommand("robinhood-testnet"), /-e NULUVIUM_NETWORK=robinhood-testnet --/);
});

test("next step names what is missing, then gives the first prompts", () => {
  const empty = nextStep({ wallet, usdg: 0n, eth: 0n, networkName: "robinhood-mainnet" });
  assert.match(empty, /Send USDG \(10 USDG is a good first deposit\) and about 0\.0002 ETH/);
  assert.ok(empty.includes(wallet));
  const noGas = nextStep({ wallet, usdg: 50_000_000n, eth: 0n, networkName: "robinhood-mainnet" });
  assert.match(noGas, /^Send about 0\.0002 ETH/);
  const ready = nextStep({ wallet, usdg: 50_000_000n, eth: MIN_GAS_WEI, networkName: "robinhood-mainnet" });
  assert.match(ready, /Deposit 10 USDG into Nuluvium/);
  const small = nextStep({ wallet, usdg: 4_500_000n, eth: MIN_GAS_WEI, networkName: "robinhood-mainnet" });
  assert.match(small, /Deposit 4 USDG/);
  const testnet = nextStep({ wallet, usdg: 0n, eth: 0n, networkName: "robinhood-testnet" });
  assert.match(testnet, /faucet\.nuluvium\.com\/drip/);
});
