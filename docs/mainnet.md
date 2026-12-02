# Mainnet (phase C, owner-only run)

Robinhood Chain mainnet, chain 4663. Deployed 2026-12-01 from the deployer
`0x1966dE6169550391Fcf479418397c5A81Cc57B1d` (`contracts/script/DeployMainnet.s.sol`, rehearsed on a
mainnet fork first). Only the owner deposits in this run: the approved-set provider approves only the
owner's wallet, with caps of 100 USDG per deposit and 1,000 USDG in total. Nothing here is audited.
What to do when something goes wrong: [runbook.md](runbook.md).

| Contract | Address |
|---|---|
| Shielded pool (Privacy Pools v1.3.0, USDG) | `0x46c999f2E8932568508EcdBB75e8A31fc626646b` |
| Entrypoint (Privacy Pools, proxy) | `0x53434dc7a0aaad3F60c5a57774837dbce64a3Bf7` |
| Entrypoint implementation | `0xdB7493F3Eb4674eABE6B507B54AB85cb526e3c75` |
| Withdrawal proof verifier | `0x636E7b8cAfa5e957a997bA1451E4E78B3A4F6b18` |
| Deposit proof verifier (ragequit) | `0xbA2205f19F3E84fEF0E51BE9788f41a11f89280b` |
| NuluviumRouter (v1: no protocol fee, any relayer) | `0x70E7d97bD23f4A1f60CEE47317Ed6617DD7F8FF2` |
| Owner Safe 2-of-2 (SafeL2 1.4.1) | `0x6989882E4000b101696B02d81D5BC714171D9dd6` |
| USDG | `0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168` |
| Uniswap SwapRouter02 / QuoterV2 | `0xCaf681a66D020601342297493863E78C959E5cb2` / `0x33e885eD0Ec9bF04EcfB19341582aADCb4c8A9E7` |

Pool scope `13682659716543466542946129181970375048908930175606642975055904513151937729705`; first deploy
transaction in L2 block 127,286,634. Deploy gas: 28 transactions, 0.00019 ETH.

Keys (addresses only; the keys stay out of the repo): ASP postman `0x494B107720c1a601768785993BaDb41f2310EfF1`,
relayer 1 `0x17C919cc2C644A8547cde3A95E18825c0fe60beb`, relayer 2 `0x1Aae4aEc08Da03b40478291cEfA2733b844473B7`.

Listed stock tokens (21, each at the Uniswap v3 USDG tier that gave the most tokens for 100 USDG):
`contracts/deployments/4663-tokens.json`.

## Ownership

1. Deploy: the deployer owns the Router and holds the Entrypoint `OWNER_ROLE`.
2. `HandoverMainnet.s.sol`: Router `transferOwnership(Safe)` (pending) and Entrypoint
   `grantRole(OWNER_ROLE, Safe)`.
3. Safe batch `contracts/deployments/4663-safe-batch.json` (Transaction Builder in app.safe.global,
   both owners sign): Router `acceptOwnership()` and Entrypoint `revokeRole(OWNER_ROLE, deployer)`.
   After it, the deployer holds no role.

Done 2026-12-01: the Safe batch is executed (Safe nonce 1). Router owner = Safe, no pending owner; the Safe holds the
Entrypoint `OWNER_ROLE` and the deployer holds none (checked on chain).

## Services (deployed 2026-12-01)

| Service | URL | Worker |
|---|---|---|
| Approved-set provider (owner-only allowlist, caps 100 / 1,000 USDG) | https://asp-mainnet.nuluvium.com | darkpool-asp-mainnet |
| Relayer 1 | https://relayer-mainnet.nuluvium.com | darkpool-relayer-mainnet |
| Relayer 2 | https://relayer2-mainnet.nuluvium.com | darkpool-relayer-2-mainnet |

Relayer fee: 0.10 USDG per piece (minimum fee; gas costs about 0.08 USDG worth at 0.02 gwei). No protocol fee on Router v1.

## Stats Worker (mainnet)

`stats/` with `--env mainnet`: Worker darkpool-stats-mainnet at https://stats-mainnet.nuluvium.com (`GET /stats`),
own KV namespace, cron every 10 minutes, secret `PRIVATE_RPC_URL` (Alchemy mainnet). Same JSON as the testnet
Worker at stats.nuluvium.com, plus `chainId`, `network` = "Robinhood Chain" and a `detail` block. Amounts are
decimal strings in token units (USDG has 6 decimals). Router v1, so `protocol` stays at zero.

While fewer than 5 distinct addresses have deposited (`MIN_DEPOSITORS_FOR_DETAIL`), `detail.shown` is false and
`routed["24h"]`, `routed["7d"]`, `routed.all.byToken` and `pieceSizes` are `null`: with a tiny crowd they would
describe one person's pieces. All-time totals, `crowd`, `flows`, `cleanFunds`, `relayer` and `headline` stay.
The web page shows "shown once 5 depositors have used the pool" in place of those parts.

Deploy (ask the user first): `cd stats && npx -y wrangler@4 secret put PRIVATE_RPC_URL --env mainnet`, then
`npx -y wrangler@4 deploy --env mainnet`. The first runs catch up from block 127,286,634 (350,000 blocks per run).
