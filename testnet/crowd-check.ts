// Prints the mainnet crowd (wallets with approved deposits) and its warning, from the chain and the
// ASP. Reads only, through MAINNET_RPC_URL from ../.dev.vars (Alchemy: 10,000 blocks per getLogs,
// so the scan is capped at MAX_REQUESTS chunks).
import { readFileSync } from "node:fs";
import { ROBINHOOD_MAINNET, crowdAdvice, crowdOf, fetchApprovedSet, publicClientFor } from "../sdk/src/index.ts";
import { poolLogs } from "../sdk/src/chain.ts";

const MAX_REQUESTS = 1_000;
const vars = readFileSync(new URL("../.dev.vars", import.meta.url), "utf8");
const rpcUrl = vars.match(/^MAINNET_RPC_URL=(.*)$/m)?.[1]?.trim();
if (!rpcUrl) throw new Error("MAINNET_RPC_URL missing in .dev.vars");
const config = { ...ROBINHOOD_MAINNET, rpcUrl, logChunk: 10_000n };
const client = publicClientFor(config);
const chunks = Number(((await client.getBlockNumber()) - config.deployBlock) / config.logChunk) + 1;
if (chunks > MAX_REQUESTS) throw new Error(`${chunks} getLogs requests needed, cap is ${MAX_REQUESTS}`);
const [logs, set] = await Promise.all([poolLogs(client, config, ["Deposited"]), fetchApprovedSet(client, config)]);
const deposits = logs.map((log) => ({ label: log.args._label as bigint, depositor: log.args._depositor as string }));
const crowd = crowdOf(deposits, set.labels);
console.log({ getLogsRequests: chunks, deposits: deposits.length, ...crowd }, crowdAdvice(crowd));
