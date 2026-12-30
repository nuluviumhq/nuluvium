# Nuluvium plugin

Lets an agent trade stock tokens on Robinhood Chain (NVDA, TSLA, AAPL, SPY and 17 more) without
its trades tracing back to its wallet. The agent keeps a shielded USDG balance (Privacy Pools), and
each order is split into pieces of random size, sent at random times, each bought from a fresh
address through a relayer. Privacy is from other readers of the chain, not from Robinhood.

The plugin adds two things:

- **The Nuluvium MCP server** (`@nuluvium/mcp`, pinned in `mcp.json` and `.mcp.json`), started locally with `npx`.
  It has 9 tools: `get_balance`, `deposit`, `route_order`, `cancel_order`, `get_orders`,
  `get_fills`, `get_holdings`, `sell`, `cancel_sell`.
- **The `nuluvium` skill** ([skills/nuluvium/SKILL.md](skills/nuluvium/SKILL.md)): setup, the tools,
  and the rule that the agent confirms every amount with the user before it spends.

The same folder is a Claude Code plugin (`.claude-plugin/`, `.mcp.json`) and a portable Agent
Plugins v1 package for Hermes Agent (`plugin.json`, `mcp.json`).

## Install

Hermes Agent:

```sh
hermes plugins install https://github.com/nuluviumhq/nuluvium/tree/main/plugins/nuluvium
hermes plugins enable nuluvium
```

Once the Hermes plugin catalog lists it, `hermes plugins install nuluvium` works too.

Claude Code:

```
/plugin marketplace add nuluviumhq/nuluvium
/plugin install nuluvium@nuluvium
```

Then make the agent's secret once (Node.js 22.18 or newer). **Run this yourself in a separate
terminal, never through the agent:** it prints the secret, which must not end up in a chat.

```sh
npx -y @nuluvium/mcp@0.6.5 init
```

This writes twelve new words to `~/.nuluvium/secret`, prints them once and prints the agent's
deposit wallet. Write the words down offline: they are the only way to reach the deposits. Fund the
deposit wallet with USDG and about 0.0002 ETH for gas on Robinhood Chain, then check with
`npx -y @nuluvium/mcp@0.6.5 status`.

Settings, passed through from your environment (Hermes: the profile `.env`) when set:

| Variable | |
|---|---|
| `NULUVIUM_MNEMONIC` | optional. The agent's twelve words; if unset the server reads `~/.nuluvium/secret` |
| `NULUVIUM_NETWORK` | `robinhood-mainnet` (default, real USDG) or `robinhood-testnet` (free test tokens) |
| `NULUVIUM_RPC_URL` | optional own RPC, where your network blocks `*.robinhood.com` |

## What to know before installing

- **Real money.** On mainnet, `deposit`, `route_order` and `sell` spend real USDG and buy or sell
  real stock tokens. The contracts are not audited. Only deposit what you can afford to lose.
- **Approvals.** In Hermes the server is marked `untrusted`, so Hermes asks before every tool that
  can change something (`deposit`, `route_order`, `cancel_order`, `sell`, `cancel_sell`); reading
  tools are marked read-only. The skill also tells the agent to confirm amounts first. In cron and
  headless runs Hermes refuses those calls.
- **Network calls.** The server talks to the Robinhood Chain RPC (or your own), the Nuluvium
  relayers (`relayer-mainnet.nuluvium.com`, `relayer2-mainnet.nuluvium.com`) and the approved-set
  provider (`asp-mainnet.nuluvium.com`). On first start it downloads the Privacy Pools circuit
  files (about 23 MB) from Nuluvium and checks each against a pinned SHA-256 hash. See "Who can see
  what" below.
- **Local files.** The server reads the agent's secret from `NULUVIUM_MNEMONIC` or
  `~/.nuluvium/secret` (written by `init`), and keeps the order schedule and circuit files in
  `~/.nuluvium/`. The secret, the notes and the schedule are never sent anywhere. Fresh addresses are:
  the relayer and the RPC service need them (next section).
- **Background work.** After `route_order` or `sell`, pieces are sent at random times inside the
  order's window while the server process runs. Stopping Hermes pauses buy orders, which continue on
  the next start; sells not sent yet are dropped (the tokens stay on their fresh addresses).
- **Who may use it.** Not for US persons or people in the EU, the UK, Canada, Switzerland or the
  stock token issuer's prohibited countries. The server does not check this. See the
  [terms](https://nuluvium.com/terms).
- No telemetry.

## Who can see what

Trades are private from people reading the chain. The services the server calls see more than that:

- **The relayer** receives each buy or sell it sends: the fresh address, the token, the amount, the price
  limit, the proof or signature, and the IP address of the machine. It is not told the deposit wallet,
  which deposit pays, or that two pieces belong to one order. But pieces from the same IP address at
  nearby times can be grouped. Each piece picks one of two relayers at random. **Nuluvium runs both
  today**, so treat them as one party. Their request logs are switched off and they store no orders;
  you have to take our word for that.
- **The RPC service** sees the IP address and every chain read. It is Robinhood's public RPC unless you
  set `NULUVIUM_RPC_URL`. The server asks it for a price for each piece's token and amount, for the
  deposit wallet's balance (`get_balance`), and for the balances of all the agent's fresh addresses in
  one request (`get_holdings`). **So whoever runs the RPC can tie the fresh addresses to each other and
  to the deposit wallet.** It is never sent the secret or the notes.
- **The approved-set provider**, also run by Nuluvium, sees the IP address and a download of the whole
  approved set, not which deposit is yours.

To give away less, point `NULUVIUM_RPC_URL` at a node you run yourself. A provider you pay sees the same
reads as the public RPC. A VPN hides your IP address, but not that requests belong together.

Docs: [nuluvium.com/docs/agents](https://nuluvium.com/docs/agents). Source:
[github.com/nuluviumhq/nuluvium](https://github.com/nuluviumhq/nuluvium). License: Apache-2.0.
