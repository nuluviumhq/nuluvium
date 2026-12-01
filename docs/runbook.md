# Runbook: what to do when something goes wrong

For the owner-only mainnet run (phase C) and testnet. Every owner action is a Safe transaction that
both Safe owners sign; the deployer holds no role after the handover. Nothing here can move a
depositor's funds: a deposit can always be taken back by the wallet that made it (`ragequit`).

Addresses: `contracts/deployments/4663.json` (mainnet), `docs/testnet.md` (testnet).

## Stop swaps now: pause the Router

When: a swap does something unexpected, a stock token is frozen or delisted, a relayer key may be
leaked, or anything looks wrong and there is no time to find out why.

1. In app.safe.global, on the owner Safe: New transaction, Contract interaction, the Router address,
   function `pause()`. Both owners sign, then execute.
2. Check: `Router.paused()` returns `true`. Every `relayAndSwap` and sell now reverts; relayers
   refuse after their simulation fails, so they spend no gas.
3. Deposits and `ragequit` keep working (they are on the Entrypoint and pool, not the Router).
4. To resume: the same steps with `unpause()`.

## Stop new deposits being approved

When: the approved-set provider (ASP) misbehaves, or the run should stop taking money in.

- Quick: empty `ALLOWLIST` is not a stop (empty means everyone). Instead set `ALLOWLIST` to an
  address nobody controls (for example `0x000000000000000000000000000000000000dEaD`) and redeploy the
  ASP Worker (`npx -y wrangler@4 deploy --env mainnet` in `asp/`). New deposits are refused
  (`NOT_ALLOWLISTED`) and can be taken back; already approved deposits stay approved.
- Full stop of the ASP: `npx -y wrangler@4 triggers deploy --env mainnet` with no crons, or remove the
  Worker's `POSTMAN_KEY` secret. No new roots are posted.

## Wind the pool down

When: the run ends for good, or a problem in the pool itself.

- Safe transaction: Entrypoint `windDownPool(pool)`. The pool takes no new deposits. Existing
  deposits can still be withdrawn (approved ones through the Router while it runs) or taken back with
  `ragequit`. This cannot be undone.

## A depositor takes their money back (ragequit)

Works in every state above, with no help from Nuluvium: the wallet that made a deposit proves it
owns the note and gets back what is left of it.

- App: Overview, Deposits, Take back. MCP or SDK: `ragequitDeposit` / `proveRagequit` + `ragequit`.
- Needs the depositor's keys (recovery phrase or wallet signature) and a little ETH for gas.

## Replace a relayer key

When: a relayer key may be leaked, or its Worker is compromised.

1. Pause the Router if the key could have sent anything wrong (see above).
2. Make a new key (`viem` `generatePrivateKey`), keep it only in `.dev.vars`, and set it on the Worker:
   `npx -y wrangler@4 secret put RELAYER_KEY --env mainnet` (or `mainnet2`) in `relayer/`.
3. Move the old key's ETH to the new address. Router v1 lets any relayer send, so nothing else
   changes on chain. Unpause.

## Relayer runs out of gas

The Telegram alert fires below 0.0015 ETH. Send ETH to the relayer address shown in its `/quote`.
Below 0.0005 ETH the relayer refuses pieces; clients fail over to the other relayer.

## Lost device (owner)

- Email login: the recovery phrase restores the keys on a new device (at login: "I have a recovery phrase").
- Wallet login: the same wallet signature makes the same keys on any device.
- Notes are rebuilt from the chain with the keys; nothing is stored on a server. Orders still
  scheduled in the old browser are lost; their deposit stays in the shielded balance.

## Safe signer lost

The Safe is 2 of 2 on mainnet: with one key lost, no owner action is possible (pause, listing,
wind-down). Deposits are not affected: `ragequit` still works. Plan for this before it happens: keep
both signer keys backed up.

## After any incident

Write what happened, when, which transactions, and what was changed, in `docs/testnet.md` (testnet)
or the phase C log in `docs/tasks.md` (mainnet). Then decide whether the run continues.
