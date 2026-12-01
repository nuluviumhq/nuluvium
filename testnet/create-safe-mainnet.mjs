// Creates the mainnet owner Safe (SafeL2 1.4.1, 2 of 2) from the deployer key, the same way the
// testnet Safe was made (docs/testnet.md, "Owner roles to a Safe"). Prints the Safe address and
// writes it to ../contracts/deployments/4663.json. Reads MAINNET_DEPLOYER_KEY from ../.dev.vars and
// MAINNET_RPC_URL from the same file; prints neither.
//
// Usage (from testnet/): node create-safe-mainnet.mjs            (sends one transaction)
//                         node create-safe-mainnet.mjs --dry-run  (simulates only)

import { readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, createWalletClient, decodeEventLog, http, parseAbi, zeroAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const OWNERS = ["0x55cc2f170A05b244Aca408448733D2E32fC87f50", "0xDf8bb1e7f05A874adA19B189868571a290eB7262"];
const THRESHOLD = 2n;
// Canonical Safe 1.4.1 deployments (checked deployed on Robinhood Chain mainnet, docs/phase-c-plan.md).
const SAFE_L2 = "0x29fcB43b46531BcA003ddC8FCB67FFE91900C762";
const FACTORY = "0x4e1DCf7AD4e460CfD30791CCC4F9c8a4f820ec67";
const FALLBACK_HANDLER = "0xfd0732Dc9E303f09fCEf3a7388Ad10A83459Ec99";
const SALT_NONCE = 4663n; // any number; fixed so the address is the same if this is run twice by mistake

const env = (file, name) => {
  const line = readFileSync(file, "utf8").split(/\r?\n/).find((l) => l.startsWith(`${name}=`));
  if (!line) throw new Error(`${name} not found in ${file}`);
  return line.slice(name.length + 1).trim().replace(/^["']|["']$/g, "");
};

const chain = { id: 4663, name: "Robinhood Chain", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [] } } };
const transport = http(env("../.dev.vars", "MAINNET_RPC_URL"), { timeout: 20_000 });
const account = privateKeyToAccount(env("../.dev.vars", "MAINNET_DEPLOYER_KEY"));
const client = createPublicClient({ chain, transport });
const wallet = createWalletClient({ chain, transport, account });

const safeAbi = parseAbi([
  "function setup(address[] _owners, uint256 _threshold, address to, bytes data, address fallbackHandler, address paymentToken, uint256 payment, address paymentReceiver)",
  "function getOwners() view returns (address[])",
  "function getThreshold() view returns (uint256)",
]);
const factoryAbi = parseAbi([
  "function createProxyWithNonce(address _singleton, bytes initializer, uint256 saltNonce) returns (address proxy)",
  "event ProxyCreation(address indexed proxy, address singleton)",
]);
import { encodeFunctionData } from "viem";
const initializer = encodeFunctionData({
  abi: safeAbi,
  functionName: "setup",
  args: [OWNERS, THRESHOLD, zeroAddress, "0x", FALLBACK_HANDLER, zeroAddress, 0n, zeroAddress],
});

const { request, result: predicted } = await client.simulateContract({
  account,
  address: FACTORY,
  abi: factoryAbi,
  functionName: "createProxyWithNonce",
  args: [SAFE_L2, initializer, SALT_NONCE],
});
console.log(`Safe address: ${predicted}`);
if (process.argv.includes("--dry-run")) process.exit(0);

const hash = await wallet.writeContract(request);
const receipt = await client.waitForTransactionReceipt({ hash, timeout: 120_000 });
if (receipt.status !== "success") throw new Error(`Safe creation failed: ${hash}`);
const created = receipt.logs
  .map((log) => { try { return decodeEventLog({ abi: factoryAbi, ...log }); } catch { return null; } })
  .find((event) => event?.eventName === "ProxyCreation")?.args.proxy;
const safe = created ?? predicted;
const owners = await client.readContract({ address: safe, abi: safeAbi, functionName: "getOwners" });
const threshold = await client.readContract({ address: safe, abi: safeAbi, functionName: "getThreshold" });
console.log(`created in tx ${hash}`);
console.log(`owners ${owners.join(", ")}; threshold ${threshold}`);

const file = "../contracts/deployments/4663.json";
const deployment = JSON.parse(readFileSync(file, "utf8"));
deployment.safe = safe;
writeFileSync(file, `${JSON.stringify(deployment, null, 2)}\n`);
