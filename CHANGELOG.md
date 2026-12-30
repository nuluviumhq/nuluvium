# Changelog

What changed in Nuluvium, newest first. Until 2026-12-01 everything ran on Robinhood Chain testnet with test tokens.
Package versions on npm are named where a release went out with the change.

## 2026-12-30

- **@nuluvium/mcp 0.6.5**: setup commands and configs printed by `init`, `status` and error messages name
  the exact version, so a later run does not install a newer one unasked. Update by changing the number.
- **Plugin**: the Claude Code config is pinned too, and the README now says what the relayer, the RPC
  service and the approved-set provider can see. It said before that fresh addresses are not sent to a
  server, which was wrong: the relayer and the RPC service receive them.
- **Docs, terms, the agents page and the read-only connector** now say the same: relayers get each piece
  with your IP address, so pieces from one connection can be grouped, and Nuluvium runs both mainnet relayers.

## 2026-12-26

- **@nuluvium/mcp 0.6.4**: published by the release workflow on GitHub, so npm shows which commit and
  workflow built it (provenance). The npm page has status badges and the MCP Registry entry has an icon.
  The server itself works as in 0.6.3.
- **Add USDG from another chain with Spice Flow.** The funding window by Spicenet is open to everyone on
  mainnet. The USDG arrives in the user's own wallet on Robinhood Chain; depositing it into Nuluvium is a
  separate step. ETH for gas still comes from a bridge.

## 2026-12-25

- **@nuluvium/mcp 0.6.3 and the app: a piece is never bought twice.** When a piece landed but the relayer's answer or an RPC read was
  lost, the app and the MCP server could send it again from the change note. They now look for the piece
  on chain before every try, by a nonce only the user's keys can derive. This also covers a restart, a
  second tab and a restored backup.
- **Paused stock tokens.** New orders and sells of a token its issuer has paused are refused with the
  reason; pieces of a running order wait and go out after it is unpaused. A paused price feed or a split
  during the order is shown as a notice.

## 2026-12-23

- **@nuluvium/mcp 0.6.2**: `init` refuses to make a new secret when its output is not a terminal, so an
  AI agent that runs it cannot print the twelve words into a chat. Nothing is written in that case.
  `init --import`, `status` and existing secrets work as before.
- **Skill, docs and connector**: the user runs `init` in their own terminal, never the agent.

## 2026-12-21

- **Read-only remote MCP server** at https://mcp.nuluvium.com/mcp (Streamable HTTP, no sign-in): chat
  apps such as Grok, ChatGPT and Claude can add Nuluvium as a connector by URL. Six tools list the
  markets, quote an order in pieces, suggest deposit sizes, show the crowd size and link the contracts.
  It never takes keys or wallet addresses and cannot trade; trading stays in the local server.
- **@nuluvium/mcp 0.6.1**: README says plainly that the contracts are not audited; the registry entry
  lists the remote server next to the npm package. Every tool now says whether it only reads (readOnlyHint) or can spend
  (destructiveHint), so clients such as Hermes ask before deposits, orders and sells but not before
  balance checks.

## 2026-12-02

- **@nuluvium/ai-sdk 0.2.0**: starts @nuluvium/mcp 0.3, so AI SDK agents run on mainnet by default
  (`network: "robinhood-testnet"` or `NULUVIUM_NETWORK` to practise).
- **Site and app open on mainnet.** The app runs on mainnet by default with real USDG and a practice
  mode on testnet; a risk notice comes before the first mainnet deposit. Mainnet deposits are not
  capped and need no invitation. New /updates page with the launch notes and a testnet recap.
- **@nuluvium/mcp 0.3.0: mainnet by default.** The MCP server now runs on Robinhood Chain mainnet with
  real USDG unless `NULUVIUM_NETWORK=robinhood-testnet` is set (testnet stays as a practice mode).
  Mainnet has no deposit cap; testnet keeps 1,000 USDG per deposit. Fee on mainnet: 0.10 USDG per
  piece. Mainnet transaction links go to Blockscout. The contracts are not audited; a deposit can
  always be taken back by the wallet that made it (`ragequit`).

## 2026-11-26

- **@nuluvium/mcp 0.2.1**: the `deposit` tool suggests common sizes and adds a `sizeNote` with a split
  into common sizes when an amount is odd (advice only). The server reports its real version.

## 2026-11-25

### Site
- Landing: one real testnet order written out as a dated log, every transaction linked.
- Landing: "The one promise" band: no server knows which addresses are yours.
- Landing: an Owner Safe card next to Private / Not private / Testnet: it can pause swaps, never
  move a deposit or tokens.
- Landing hero: the title no longer clips the bottom of p and y.
- Stats: one tabbed panel (Pieces, Deposits, Relayers) with column charts; the relayer chart marks
  the gas alert line.

### App
- Overview: a step-by-step "Start here" guide at the top (test funds, deposit, clean-funds check,
  first order). Each step has one action and "Show me"; the guide moves on by itself from chain
  state and folds away when all four are done.
- Brand lockups for the login modal.

## 2026-11-24

- **Reason codes for refused deposits.** The approved-set provider publishes a stable code with every
  refusal (`OVER_DEPOSIT_CAP`, `OVER_TOTAL_CAP`, `SANCTIONED`, `ISSUER_BLOCKED`, `DENYLISTED`,
  `SOURCE_*`). The app explains a refused deposit in plain words with what to do next; stats count
  refusals by code.
- **Deposit-size guidance.** The app suggests common deposit sizes (10, 25, 50, 100, 250, 500, 1,000)
  and how to split an odd amount, so amounts are harder to pick out while the pool is small.
  `depositSizeAdvice` is in the SDK.

## 2026-11-23

- **Relayer model on testnet**: `TestNLV` (tNLV, test token), `RelayerRegistry` (bond to register,
  unbond delay, the owner Safe can slash and remove) and Router v2 with a 0.1% protocol fee per piece,
  split between the relayer that sent it and the treasury Safe. Relayers 1 and 2 are bonded; the SDK,
  MCP server and app pick relayers from the registry and keep failover. Slashing is a Safe decision
  in this version.
- **@nuluvium/mcp 0.2.0**: relayers from the registry, Router v2, protocol fee in `get_fills`.
- **@nuluvium/ai-sdk 0.1.0**: Nuluvium's tools for the Vercel AI SDK (`generateText({ tools })`),
  with a guide at nuluvium.com/docs/agents/ai-sdk.
- viem 2.57.17 across the SDK, MCP server and web app.

## 2026-11-22

- App: a split login screen (painting on the left; email code or wallet on the right) replaces the
  unlock modal; unlocking shows progress and stage messages.
- Fix: email logins could wait forever for the embedded wallet (newer wallet type not recognised;
  the wallet is now created if login did not create it).
- Docs and stats list both relayers, with each relayer's gas balance.
- Web dependencies: npm audit fix (46 to 14 findings; the rest triaged in `docs/review.md`).

## 2026-11-21

- Owner roles (Router owner, Entrypoint owner) held by a Safe 2-of-2.
- Quoted minimum out for every piece (Uniswap QuoterV2), checked again by the relayer.
- Second relayer with client failover; gas float alert for each relayer.
- Approved-set provider: screens the source of funds one hop back; approved sets pinned to IPFS.
- Stats: running totals instead of every event.
- Proof page reads the owner from the chain.
- Inner pages: one layout per page.

## 2026-11-20

- Landing: one idea per screen, duotone art, an opening sequence, reveal on scroll, transitions
  between pages.
- Approved-set provider commits every posted set to the approved-sets archive.
- **@nuluvium/mcp 0.1.1** in the MCP Registry as `com.nuluvium/mcp`.
- Web Worker bundle from 2.5 MB to 1.2 MB gzip (SDK kept out of the server bundle).

## 2026-11-19

- First public release: private routing for stock tokens on Robinhood Chain testnet. Shielded USDG
  balance (Privacy Pools v1.3.0, unchanged), approved-set provider, relayer, Nuluvium Router, SDK, web
  app and docs.
- Testnet faucet and "Get test funds" in the app.
- **@nuluvium/mcp 0.1.0**: MCP server for agents (`npx -y @nuluvium/mcp`).
