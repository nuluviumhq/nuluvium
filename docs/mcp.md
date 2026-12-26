# Nuluvium MCP server (session 1.7, 2026-11-16)

`mcp/`: a stdio MCP server an AI agent runs **on its own machine**. The secret, the notes and the
order schedule never leave that machine; pieces go out through the Nuluvium relayers (the other one takes over when one is down or refuses).

Since 0.3.0 (2026-12-02) the default network is **Robinhood Chain mainnet** (`robinhood-mainnet`):
real USDG, open to everyone, no deposit cap. `NULUVIUM_NETWORK=robinhood-testnet` keeps the testnet
as a practice mode.

## Before you use real money
- Real money: orders spend real USDG and buy real stock tokens.
- The contracts are not audited. Deposit only what you can afford to lose.
- A deposit can always be taken back: the wallet that made it withdraws what is left (`ragequit`)
  with no help from Nuluvium, in every state in [runbook.md](runbook.md), paused included. The MCP
  server has no tool for it yet; use the SDK (`ragequitNote`) with the same mnemonic.
- Fee on mainnet: 0.10 USDG per piece to the relayer (Router v1, no protocol fee), taken from the
  piece's USDG. Gas for the two deposit transactions is paid in ETH by the deposit wallet.

## Tools
| Tool | Input | Does |
|---|---|---|
| `get_balance` | – | Shielded USDG per note with its ASP status (approved, waiting, rejected + reason), total and approved total, which notes are busy, the deposit wallet (address, USDG, ETH), tradable tokens |
| `deposit` | usdgAmount (at least 1; testnet at most 1,000) | Approve + deposit from the deposit wallet into a new note; waits for both transactions. An amount that is not a common size (10, 25, 50, 100, 250, 500, 1,000) gets a `sizeNote` with a split into common sizes (advice only) |
| `route_order` | token, usdgAmount, pieces (1–20, default 5), windowMinutes (1–1440, default 10), maxSlippagePercent (0.1–5, default 1, below a fresh quote) | Plans random piece sizes and times, stores the order, sends pieces in the background; returns at once. Reply includes `crowd` (wallets with approved deposits, level, warning while under 20) |
| `cancel_order` | orderId | Cancels pieces not sent yet |
| `get_orders` | onlyOpen | Orders and the status of every piece |
| `get_fills` | orderId (optional) | Executed pieces: USDG spent, fee, tokens received, fresh address, tx link |
| `get_holdings` | – | Holdings rebuilt from the chain (fresh address i,k of every deposit, one multicall): totals per token, per address, USDG left by sells, sells of this run |
| `sell` | token, percent (1–100, default 100), windowMinutes (default 10), maxSlippagePercent (default 1) | Each fresh address holding the token sells its share via the relayer (`sellAtQuote`, gasless, permit) at random times in the window; USDG stays on the address. Refuses tokens already being sold. Sells are scheduled in memory: a restart drops unsent ones (tokens stay, sell again) |
| `cancel_sell` | sellId (optional) | Cancels one or all scheduled sells |

`get_balance` was added to the planned four (user approved 2026-11-16): an agent cannot size an
order without it. `deposit` added 2026-11-17.

## Deposit wallet
The mnemonic's account 0 (`m/44'/60'/0'/0/0`, SDK `depositAccount`) pays for deposits; fresh
addresses use account 1, so the two never meet. The agent (or its owner) sends USDG and a little ETH
to it. A deposit is public and links this wallet to the amount, not to what the note pays for later.
Before sending, the tool checks the amount (at least 1 USDG; on testnet at most 1,000, the testnet
ASP's per-deposit cap, set per network as `depositCap` in `mcp/src/networks.ts`) and that the wallet
holds the USDG and at least 0.00001 ETH; otherwise it answers with what to send and where.

## Rules
- One order is paid from one note (the smallest free, ASP-approved note that covers it); a note is
  busy while an order on it is open. A note still waiting for the ASP (about a minute after a
  deposit) is skipped; when only a waiting note covers the order, `route_order` says to retry
  shortly. The approved set is checked against its CID and the root on chain (one retry). v1 limit: an order cannot exceed the largest note.
- Before each piece the note is rebuilt from the chain (`recoverNotes`), so a restart, a crash or a
  piece sent elsewhere cannot desync it. Pieces of one note run one after another.
- Each piece is retried up to 3 times (20 s apart), then marked failed. Before every try, and before it
  is marked failed, the piece is looked for on chain: the nonce of its signed order comes from the
  secret, the order and the piece number, so a piece that landed while the relayer's answer or an RPC
  read was lost is found by it and never bought twice, also after a restart (`sdk/src/piece.ts`).
- Stock tokens can be paused by their issuer. `route_order` and `sell` refuse a paused token; a piece or
  sell that comes due during a pause waits and is tried again every 5 to 15 minutes until the token is
  unpaused or the order is cancelled (`waiting` in the replies). A paused price feed, or a split that
  falls inside the order, comes back as `tokenNotices` and stops nothing. The status is read for all
  listed tokens in one call, so the read does not show which one is traded. Trading halts that exist
  only in Robinhood's API are not checked.
- Orders live in `~/.nuluvium/orders-<network>.json` (atomic writes). No secrets in it, but it links
  the fresh addresses of an order: local only.
- Only allowlisted tokens (mainnet: the 21 stock tokens with a Uniswap v3 USDG pool,
  `contracts/deployments/4663-tokens.json`; testnet: MSTK mock at a fixed price). Each piece's minimum is a fresh
  QuoterV2 quote at the Router's tier less `maxSlippagePercent` (testnet: a stand-in quoter for the
  mock); the relayers refuse more than 5% below their own quote.
- stdout carries the protocol; the server sends all logs to stderr. It deletes the mnemonic from its
  environment after reading it (env var or secret file) and never returns it.

## Use it (0.4.0: start in 5 minutes)
1. `npx -y @nuluvium/mcp init`: makes a new secret for the agent, saves it in `~/.nuluvium/secret`
   (plain text, owner-only `0600` where the OS supports it; on Windows the user folder's default
   permissions), prints the twelve words once, downloads the circuit files and prints the deposit
   wallet and the client config. Never overwrites an existing secret file. Since 0.6.2 it refuses to
   make a new secret when stdout is not a terminal (an agent ran it, or the output is piped), so the
   words do not land in a chat. `init --import` saves the
   secret given in `NULUVIUM_MNEMONIC` instead of making a new one.
2. Fund the deposit wallet: on mainnet real USDG (10 is a good first deposit) and about 0.0002 ETH on
   Robinhood Chain; on testnet `POST https://faucet.nuluvium.com/drip` with `{"address": "..."}`
   gives 100 test USDG and a little test ETH once a day.
3. Add the server to the MCP client, with no secret in the config: `claude mcp add nuluvium -- npx -y
   @nuluvium/mcp` (Claude Code), or `"nuluvium": { "command": "npx", "args": ["-y", "@nuluvium/mcp"] }`
   in any client's MCP settings. To practise first, add `"env": { "NULUVIUM_NETWORK": "robinhood-testnet" }`.
   If your network blocks `*.robinhood.com`, also set `NULUVIUM_RPC_URL` to your own RPC, or use a VPN.
4. `npx -y @nuluvium/mcp status`: the wallet's USDG and ETH and the next step. Once ready:
   "Deposit 10 USDG into Nuluvium.", then "Buy NVDA for 10 USDG in 2 pieces over 30 minutes."
   (testnet: MSTK instead of NVDA).

Secret sources, in order: `NULUVIUM_MNEMONIC`, the file named by `NULUVIUM_MNEMONIC_FILE`, then
`<NULUVIUM_HOME>/secret`. `--prepare` (install + circuit files, no secret) still works for setups that
pass the secret another way. Code: `setup.ts` (pure helpers, tested), `cli.ts` (init, status),
`config.ts` (settings), `serve.ts` (the server); `server.ts` only dispatches. The setup commands
end without `process.exit`: exiting while viem's sockets close aborts Node on Windows (libuv assert).

Transaction links point to Blockscout (`robinhoodchain.blockscout.com`) on mainnet, the explorer in
viem's `robinhood` chain definition.

From a clone of this repository, the root `.mcp.json` runs the server from source instead
(`npm install` in `sdk/` and `mcp/`, and `node setup-artifacts.mjs` in `testnet/` once).

## npm package `@nuluvium/mcp` (published 2026-11-19, 0.1.0)
- `npm pack` in `mcp/` runs `prepack`: `tsconfig.build.json` compiles `src/` and the SDK sources it
  imports into `dist/` (Node does not run TypeScript from `node_modules`), and copies `LICENSE`.
  The package is about 27 kB, 23 files; `mcp/README.md` is its npm page.
- Circuit files are not in the package: on first run they are downloaded (about 23 MB, once) from
  the web app's `/artifacts/` into `~/.nuluvium/artifacts` (`src/artifacts.ts`, temp file + rename).
  The Privacy Pools SDK checks each against its pinned SHA-256 before proving, so the host is not
  trusted. Run from the source tree, `testnet/artifacts` is used when complete.
- `npx -y @nuluvium/mcp --prepare` installs the package and downloads the circuit files, then
  exits (no secret needed). A cold npx install took 77 s here, longer than MCP clients wait for a
  server to start; after `--prepare` the server connected in 10 to 22 s.
- The ASP's status can point at the previous set for up to about a minute after it posts a new root
  (Cloudflare KV spreads writes slowly). Since 2026-11-18 the SDK then takes the CID from the chain's
  `RootUpdated` event; if that read fails too, the server uses the last set that matched the chain,
  and before any match `get_balance` shows statuses as `unknown` and `route_order` asks to retry.
- Checked 2026-11-17 by running the packed file through npx (`--package=<file> nuluvium-mcp`) with an
  empty home: download, `deposit` 2 (note 11, approved in 20 s), `route_order` 2 USDG in 2 pieces
  ([1](https://explorer.testnet.chain.robinhood.com/tx/0x86113c1411aa2498696ce2caa58185fb8fc00a3eca953830940962a2ce2728c5),
  [2](https://explorer.testnet.chain.robinhood.com/tx/0x278af22267e83dc96117c2347cdcae95860b07fdc69df3f2e3364ce8dcbdd8fd)),
  both done. `npx <file path>` does not work (npx treats a path as a command); the registry name will.
- Published 2026-11-19 as 0.1.0 by the npm account `nuluvium` (brand email, 2FA). npm's staged
  publishing also left a `0.0.0-stage` placeholder version (2 files) next to it; `latest` is 0.1.0.
  Checked from the registry with an empty cache: `npx -y @nuluvium/mcp --prepare` in 60 s (install +
  circuit files); then the server over stdio via `npx -y @nuluvium/mcp`: connected in 52 s cold, 14 s
  warm, 6 tools, `get_balance` read the test wallet.
- 0.1.1 (2026-11-20): same code, adds `mcpName` for the official MCP Registry.
- 0.2.0 (2026-11-23): relayers from the RelayerRegistry (falls back to the built-in list; `NULUVIUM_RELAYERS`
  still overrides), orders for Router v2, `get_fills` shows the 0.1% protocol fee; viem 2.57.17.
- 0.3.0 (2026-12-02): mainnet is the default network (`robinhood-testnet` stays selectable); no
  deposit cap on mainnet (testnet keeps 1,000 USDG, now a per-network `depositCap`); mainnet links
  go to Blockscout.
- Next version: bump `version` in `mcp/package.json` **and** both versions in `mcp/server.json`, then
  commit, push main and push the tag `mcp-v<version>` (`ai-sdk-v<version>` for `@nuluvium/ai-sdk`).
  `.github/workflows/release.yml` checks that the tag matches the version and is on main, runs the
  tests and publishes to npm with provenance. npm trusts that workflow (Trusted publishing in the
  package settings on npmjs.com), so nobody logs in and no token is stored. Then publish to the
  registry (below).
- By hand, if the workflow cannot be used: `npm publish` from `mcp/`, logged in as `nuluvium` with 2FA.
  A logged-out or expired login fails with a misleading 404.

## Official MCP Registry (`com.nuluvium/mcp`, live since 2026-11-20)
- Entry: `mcp/server.json`; check with
  `curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=com.nuluvium/mcp"`.
- Ownership of the `com.nuluvium/*` namespace is proven by an apex TXT record on nuluvium.com
  (`v=MCPv1; k=ed25519; p=...`). Keep it. The matching private key is kept outside the repo by
  the account owner; without it a new key and TXT record are needed.
- Publish a new version from `mcp/` after the npm publish (the registry checks the npm package's
  `mcpName`): `mcp-publisher validate`, then `mcp-publisher login dns --domain nuluvium.com
  --private-key <hex>`, then `mcp-publisher publish`. mcp-publisher 1.8.9 has no `--dry-run`:
  `validate` is the dry run. Published versions cannot be deleted, only marked deprecated
  (`mcp-publisher status`).

## Tests
- `cd mcp && npm test`: order status, store persistence, deposit rules, note approval and choice, circuit file download.
- `testnet/mcp-deposit-check.ts`: funds the test agent's deposit wallet, drives `deposit`, then
  `route_order` on the still-waiting note, then waits for the ASP.
- `testnet/mcp-client.ts`: drives the server over stdio like an agent's client (results in
  `docs/testnet.md`).
- `testnet/mcp-sell-check.ts` (0.5.0, 2026-12-15): get_holdings, sell 50% of MSTK over 1 minute, a second
  sell refused while the first runs, poll until done. First run: 21 sells over both relayers, all done,
  0.219 MSTK sold, USDG on the fresh addresses 2.80 -> 40.10 (testnet). Tiny holdings pay the flat
  0.10 relayer fee: a 0.45 USDG sell lost 22%.
