# Nuluvium

[![CI](https://github.com/nuluviumhq/nuluvium/actions/workflows/ci.yml/badge.svg)](https://github.com/nuluviumhq/nuluvium/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-Apache--2.0-1f4d3a)](LICENSE)
[![npm](https://img.shields.io/npm/v/@nuluvium/mcp?label=%40nuluvium%2Fmcp&color=cb3837)](https://www.npmjs.com/package/@nuluvium/mcp)
[![npm ai-sdk](https://img.shields.io/npm/v/@nuluvium/ai-sdk?label=%40nuluvium%2Fai-sdk&color=cb3837)](https://www.npmjs.com/package/@nuluvium/ai-sdk)

[![chain](https://img.shields.io/badge/chain-Robinhood%20Chain%204663-c8e64a)](https://nuluvium.com/docs/contracts)
[![Router source](https://img.shields.io/badge/Router-verified%20on%20Sourcify-2e7d32)](https://repo.sourcify.dev/4663/0x70E7d97bD23f4A1f60CEE47317Ed6617DD7F8FF2)
[![Router on RobinScan](https://img.shields.io/badge/Router-verified%20on%20RobinScan-2e7d32)](https://robin.etherscan.io/address/0x70E7d97bD23f4A1f60CEE47317Ed6617DD7F8FF2#code)
[![Privacy Pools](https://img.shields.io/badge/Privacy%20Pools-v1.3.0%20unchanged-555)](docs/review.md)
[![ERC-8004](https://img.shields.io/badge/ERC--8004-agent%20%2328589-6b4fbb)](https://robin.etherscan.io/token/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432?a=28589)

[![MCP Registry](https://img.shields.io/badge/MCP%20Registry-com.nuluvium%2Fmcp-2563eb)](https://registry.modelcontextprotocol.io/v0/servers?search=com.nuluvium/mcp)
[![nuluviumhq/nuluvium MCP server](https://glama.ai/mcp/servers/nuluviumhq/nuluvium/badges/score.svg)](https://glama.ai/mcp/servers/nuluviumhq/nuluvium)
[![Nuluvium on mcptry](https://mcptry.com/badge/com.nuluvium/mcp)](https://mcptry.com/servers/com.nuluvium/mcp)
[![ClawHub](https://img.shields.io/badge/ClawHub-nuluvium-1f4d3a)](https://clawhub.ai/nuluviumhq/skills/nuluvium)
[![Nuluvium on HEY Research Lab](https://heyresearch.xyz/api/badge/nuluvium?style=pill)](https://heyresearch.xyz/project/nuluvium?utm_source=badge&utm_medium=readme)

The privacy layer for onchain stocks on Robinhood Chain.

Nuluvium routes stock token orders for people and AI agents through fresh addresses, paid from a
shielded USDG balance, so trades do not trace back to the wallet or the strategy behind them.

- Site and app (mainnet, with a practice mode on testnet): https://nuluvium.com
- Docs: https://nuluvium.com/docs
- Reviewing the code? Start with [docs/review.md](docs/review.md): how to build and test everything,
  what each claim rests on, who holds which key, and the known gaps.

> **Live on Robinhood Chain mainnet.** Deposits are real USDG and are not capped:
> deposit only what you can afford to lose. A deposit can always be taken back by the wallet that made
> it. Testnet stays open as a practice mode with test tokens.

## How it works

1. **Shield.** USDG is deposited into a shielded pool, a fork of
   [Privacy Pools](https://github.com/0xbow-io/privacy-pools-core) v1.3.0 whose contracts and
   circuits are used unchanged.
2. **Screen.** An approved-set provider checks every deposit (sanctions list, the stock token
   issuer's blocklist, a denylist; caps in practice mode) and posts the root of the approved set on chain.
3. **Prove.** For each piece of an order, the client makes a zero-knowledge proof that it owns an
   approved deposit, without saying which one.
4. **Route.** A relayer sends the proof to the Nuluvium Router, which releases the piece's USDG,
   swaps it on a public Uniswap v3 pool and sends the stock tokens to a fresh address.

On mainnet (Router v1) each piece pays only the relayer's gas fee, 0.10 USDG today, and the app and
SDK use Nuluvium's two relayers. On testnet, Router v2 also runs the planned relayer model: relayers
bond NLV in a relayer registry (tNLV, a no-value test token), and each piece pays a 0.1% protocol fee
in USDG, half to the relayer that sent it and half to the treasury Safe. Traders never hold, pay or
prove NLV. The NLV token is live on Robinhood Chain mainnet at
`0xAA26a276d39465dBCFC4e8051be5829d4A12C6aD`; using Nuluvium never needs it. In v1, removing a relayer or slashing its bond is a decision of the Safe signers.

An order is split into pieces of random size at random times within a window. Readers of the chain
see the pieces, not that they belong together or to whom.

What Nuluvium does **not** do: it never matches orders, no contract of it holds stock tokens, and it
is private from other readers of the chain, **not from Robinhood**, which runs the chain and issues
the stock tokens. Keys, notes and order schedules stay on the user's device or the agent's machine;
no server stores the link between a user and their fresh addresses.

## Repository

| Folder | What it is |
|---|---|
| `contracts/` | Foundry project: `NuluviumRouter` (v1) and `NuluviumRouterV2`, `RelayerRegistry`, `TestNLV`, test USDG, deploy scripts and tests. Privacy Pools and forge-std are git submodules in `contracts/lib/`. |
| `asp/` | Approved-set provider, a Cloudflare Worker (cron screening, approved set, root posting). |
| `relayer/` | Relayer, a Cloudflare Worker with a Durable Object queue (`GET /quote`, `POST /piece`, `POST /sell`). |
| `stats/` | Public stats, a Cloudflare Worker: every 10 minutes it counts pool and Router events, the approved set and the relayer into totals (`GET /stats`), shown on `/stats`. |
| `faucet/` | Testnet faucet, a Cloudflare Worker at faucet.nuluvium.com: a little test ETH (only for a wallet with almost none) and 100 test USDG, once a day per wallet. |
| `sdk/` | `@nuluvium/sdk` in TypeScript: keys, notes rebuilt from the chain, proofs, planning, routing, ragequit and sells. |
| `mcp/` | MCP server for AI agents (stdio), runs on the agent's machine. |
| `ai-sdk/` | `@nuluvium/ai-sdk`: the MCP server's tools for the Vercel AI SDK (`generateText({ tools })`). |
| `web/` | Site, docs and web app: Next.js on Cloudflare Workers (OpenNext). |
| `testnet/` | Scripts that drove the testnet runs, with their records in `testnet/runs/`. |
| `docs/` | Technical notes: `router.md`, `sdk.md`, `mcp.md`, `testnet.md` (addresses, runs, findings). |

## Getting started

Requirements: Node.js 22.18 or newer (the SDK and MCP server run TypeScript directly), and
[Foundry](https://book.getfoundry.sh/) for the contracts.

```bash
git clone --recurse-submodules https://github.com/nuluviumhq/nuluvium.git
cd nuluvium
```

Everything at once (lint, every typecheck and test suite; CI runs the same):

```bash
npm ci && for p in contracts sdk mcp ai-sdk relayer asp stats faucet web; do (cd $p && npm ci); done
npm run check
```

Contracts:

```bash
cd contracts && npm install && forge test
FORK_TESTS=true forge test   # also the tests that fork Robinhood Chain (needs network access)
```

SDK and MCP server:

```bash
cd sdk && npm install && npm test
cd ../mcp && npm install && npm test
```

Circuit files for proofs (copied from the Privacy Pools submodule, once):

```bash
cd testnet && npm install && node setup-artifacts.mjs
```

Web app (http://localhost:3000 by default):

```bash
cd web && npm install && npm run dev
```

## Use it from an AI agent

The MCP server is on npm as [`@nuluvium/mcp`](https://www.npmjs.com/package/@nuluvium/mcp). Once:
`npx -y @nuluvium/mcp --prepare` (installs it and downloads the circuit files), then add
`"command": "npx", "args": ["-y", "@nuluvium/mcp"]` to your MCP client (setup in [mcp/README.md](mcp/README.md)).
With the Vercel AI SDK, [`@nuluvium/ai-sdk`](ai-sdk/README.md) starts the same server and returns its tools
for `generateText({ tools })` (guide: [nuluvium.com/docs/agents/ai-sdk](https://nuluvium.com/docs/agents/ai-sdk)).
Give the agent its own mnemonic in its environment, never in a file. The server runs on mainnet
(real USDG) by default; set `NULUVIUM_NETWORK=robinhood-testnet` to practise with test tokens:

```bash
export NULUVIUM_MNEMONIC="twelve words made for the agent"
export NULUVIUM_NETWORK="robinhood-mainnet"           # default; robinhood-testnet to practise
export NULUVIUM_RPC_URL="https://your-rpc"            # optional, if your network blocks robinhood.com
```

**Claude Code plugin.** This repository is also a plugin marketplace. The `nuluvium` plugin adds the
MCP server and a skill that explains setup, the tools and the safety rules:

```
/plugin marketplace add nuluviumhq/nuluvium
/plugin install nuluvium@nuluvium
```

**Hermes Agent plugin.** The same folder is a portable plugin for Hermes Agent (server and skill, the server marked untrusted so Hermes asks before every call that spends):

```
hermes plugins install https://github.com/nuluviumhq/nuluvium/tree/main/plugins/nuluvium
hermes plugins enable nuluvium
```

**Agent skill.** The same skill ([plugins/nuluvium/skills/nuluvium/SKILL.md](plugins/nuluvium/skills/nuluvium/SKILL.md))
follows the open Agent Skills format, for Hermes Agent, Codex and other agents:
`npx skills add nuluviumhq/nuluvium`, or in Hermes `hermes skills install well-known:https://nuluvium.com/.well-known/skills/nuluvium`.

From a clone of this repository, the root `.mcp.json` runs the server from source instead. The server offers `get_balance`, `deposit`,
`route_order`, `cancel_order`, `get_orders` and `get_fills`. Details: [docs/mcp.md](docs/mcp.md).

## Status

Live on Robinhood Chain mainnet since 2026-12-01 ([docs/mainnet.md](docs/mainnet.md)): Privacy Pools
v1.3.0 unchanged, Router v1 with 21 stock tokens priced from Uniswap v3, two relayers, the
approved-set provider and the stats Worker. Open to everyone since 2026-12-02, with no deposit caps.
The owner roles (Router owner, Entrypoint `OWNER_ROLE`) are held by a Safe 2-of-2 and the deployer
holds no role ([docs/review.md](docs/review.md)). Testnet ran first and stays as a practice mode
([docs/testnet.md](docs/testnet.md)); the relayer model (tNLV, RelayerRegistry, Router v2 with the
protocol fee) runs there. Not done yet: relayers run by independent operators.
What changed and when: [CHANGELOG.md](CHANGELOG.md).

## Security

The contracts are not audited. Deposit only what you can afford to lose; a deposit can always be taken back (`ragequit`).

Found a vulnerability? Please report it privately through
[Report a vulnerability](https://github.com/nuluviumhq/nuluvium/security/advisories/new)
(GitHub Security tab), not in a public issue.

## License

[Apache-2.0](LICENSE). The Privacy Pools contracts and circuits in `contracts/lib/privacy-pools-core`
are by 0xbow under Apache-2.0 and are used unchanged.
