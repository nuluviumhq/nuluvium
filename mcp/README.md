# @nuluvium/mcp

[![npm](https://img.shields.io/npm/v/@nuluvium/mcp?label=npm&color=cb3837)](https://www.npmjs.com/package/@nuluvium/mcp)
[![license](https://img.shields.io/badge/license-Apache--2.0-1f4d3a)](https://github.com/nuluviumhq/nuluvium/blob/main/LICENSE)
[![MCP Registry](https://img.shields.io/badge/MCP%20Registry-com.nuluvium%2Fmcp-2563eb)](https://registry.modelcontextprotocol.io/v0/servers?search=com.nuluvium/mcp)
[![nuluviumhq/nuluvium MCP server](https://glama.ai/mcp/servers/nuluviumhq/nuluvium/badges/score.svg)](https://glama.ai/mcp/servers/nuluviumhq/nuluvium)
[![Nuluvium on mcptry](https://mcptry.com/badge/com.nuluvium/mcp)](https://mcptry.com/servers/com.nuluvium/mcp)

MCP server that lets an AI agent trade stock tokens on Robinhood Chain without its trades tracing
back to it. The agent keeps a shielded USDG balance; each order is split into pieces of random size,
sent at random times, each bought from a fresh address through the Nuluvium relayer.

It runs **on the agent's own machine**: the secret, the notes and the order schedule never leave it.
Privacy is from other readers of the chain, not from Robinhood. The relayer sees each piece it sends and
your IP address, and the RPC service can tie the fresh addresses to the deposit wallet:
[who can see what](https://github.com/nuluviumhq/nuluvium/tree/main/plugins/nuluvium#who-can-see-what).

**Runs on Robinhood Chain mainnet with real USDG** (since 0.3.0). Open to everyone, no deposit cap.
Testnet stays available as a practice mode with test tokens (see [Practice on testnet](#practice-on-testnet)).

## Before you use real money

- **This is real money.** Orders spend real USDG and buy real stock tokens.
- **Only deposit what you can afford to lose.** The contracts are not audited.
- **Your deposit can always be taken back.** The wallet that made a deposit can withdraw what is
  left of it (`ragequit`) at any time, with no help from Nuluvium, even if Nuluvium is paused or
  gone. The MCP server has no tool for it yet: use the SDK (`ragequitNote`) with the same secret.
- **Fees:** 0.10 USDG per piece, paid to the relayer from the piece's USDG. You also pay a little
  ETH for gas on the two deposit transactions.
- **Check that you may use it.** Nuluvium is not for US persons or for people in the EU, the UK,
  Canada, Switzerland or the stock token issuer's prohibited countries. The web app blocks those
  countries; this server runs on your machine and does not, so checking is up to you. Using it means
  you accept the [terms](https://nuluvium.com/terms).

## Start in 5 minutes

Node.js 22.18 or newer.

**1. Make the agent's secret** (once, on the machine the agent runs on). Run it yourself in your own
terminal, never through the agent: it prints the secret, which must not end up in a chat.

```sh
npx -y @nuluvium/mcp init
```

This makes a new twelve-word secret for the agent, saves it in `~/.nuluvium/secret`, prints it
once, downloads the circuit files (about 23 MB) and prints the agent's deposit wallet and the client
config. **Write the twelve words down and keep them offline:** they are the only way to reach the
agent's deposits, and Nuluvium cannot recover them. Already have a secret? Put it in
`NULUVIUM_MNEMONIC` and run `init --import` to save it to the file instead. `init` never
overwrites an existing secret file, and it refuses to make a new secret when its output is piped or
captured, as it is when an agent runs it.

**2. Fund the deposit wallet.** Send it USDG (10 USDG is a good first deposit) and about 0.0002 ETH
for gas, both on Robinhood Chain (chain 4663).

**3. Add the server to your MCP client.** No secret goes in the config: the server reads the file.

```sh
claude mcp add nuluvium -- npx -y @nuluvium/mcp
```

Claude Desktop (`claude_desktop_config.json`), Cursor, Codex and others:

```json
{
  "mcpServers": {
    "nuluvium": {
      "command": "npx",
      "args": ["-y", "@nuluvium/mcp"]
    }
  }
}
```

**4. Check and start:**

```sh
npx -y @nuluvium/mcp status
```

`status` shows the wallet's USDG and ETH and says what is missing. Once it says ready, ask your agent:

1. "Deposit 10 USDG into Nuluvium." (screened in a few minutes)
2. "Show my Nuluvium balance."
3. "Buy NVDA for 10 USDG in 2 pieces over 30 minutes."

**About the secret file.** It holds the twelve words in plain text, like an environment variable
would. Anyone who can read it can spend the agent's deposits. On macOS and Linux it is written
readable by its owner only (`0600`); on Windows it gets the default permissions of your user folder.
Keep the machine's disk encrypted and back up the words, not the file.

### Settings

The server takes the secret from `NULUVIUM_MNEMONIC` if set, else from the file in
`NULUVIUM_MNEMONIC_FILE`, else from `~/.nuluvium/secret`. Make a new secret for the agent, never
one of your own wallets'.

| Variable | |
|---|---|
| `NULUVIUM_MNEMONIC` | optional. The agent's secret. Removed from the process environment after reading; never returned |
| `NULUVIUM_MNEMONIC_FILE` | optional. A file holding the secret (default `<NULUVIUM_HOME>/secret`, written by `init`) |
| `NULUVIUM_NETWORK` | default `robinhood-mainnet`; `robinhood-testnet` to practise |
| `NULUVIUM_RPC_URL` | optional own RPC (for networks that block `*.robinhood.com`) |
| `NULUVIUM_HOME` | default `~/.nuluvium` (secret, order schedule and circuit files; local only) |
| `NULUVIUM_ARTIFACTS` | optional folder with the circuit files |

`npx -y @nuluvium/mcp --prepare` only installs the package and downloads the circuit files (no
secret needed), for setups that pass the secret another way. The Privacy Pools SDK checks every
circuit file against its pinned SHA-256 hash before proving.

## Tools

| Tool | Does |
|---|---|
| `get_balance` | Shielded USDG per note with its status (approved, waiting, rejected), the deposit wallet, tradable tokens |
| `deposit` | Moves USDG from the deposit wallet into the shielded balance (at least 1 USDG; common sizes such as 100 blend in better) |
| `route_order` | Buys a stock token in pieces over a time window; returns at once, pieces go out in the background. The reply says how many wallets the pieces hide among (`crowd`) and warns while that is small |
| `cancel_order` | Cancels pieces not sent yet |
| `get_orders` | Orders and the status of every piece |
| `get_fills` | Executed pieces: USDG spent, fee, tokens received, fresh address, transaction |
| `get_holdings` | Stock tokens held, per token and per fresh address, USDG left on fresh addresses by sells, recent sells |
| `sell` | Sells a held token (all or a percent): each fresh address sells its own part through the relayer, at random times inside a window; no gas needed |
| `cancel_sell` | Cancels sells not sent yet |

The deposit wallet is the secret's first address (`m/44'/60'/0'/0/0`): send it real USDG and a
little ETH for gas on Robinhood Chain, then call `deposit`. A deposit is public; what the note pays
for later is not linked to it. Orders run while the server runs. USDG from a sell stays on its fresh address (not back in the shielded balance yet); each sell pays one relayer fee, so tiny holdings lose a large share. Tradable on mainnet: 21 stock tokens
with a Uniswap USDG pool (NVDA, TSLA, AAPL, SPY, QQQ and more; `get_balance` lists them).

## Practice on testnet

Set `NULUVIUM_NETWORK` to `robinhood-testnet` to try everything with test tokens first: one mock
stock (MSTK at a fixed price), test USDG and a little test ETH from the Nuluvium faucet
(`POST https://faucet.nuluvium.com/drip` with `{"address": "<deposit wallet>"}`, once a day). Testnet
deposits are capped at 1,000 test USDG each. Orders of each network are kept apart (`~/.nuluvium/orders-<network>.json`).

```sh
NULUVIUM_NETWORK=robinhood-testnet npx -y @nuluvium/mcp status
claude mcp add nuluvium -e NULUVIUM_NETWORK=robinhood-testnet -- npx -y @nuluvium/mcp
```

The same secret works on both networks (`init` once).

Docs: [github.com/nuluviumhq/nuluvium](https://github.com/nuluviumhq/nuluvium/blob/main/docs/mcp.md).
License: Apache-2.0.
