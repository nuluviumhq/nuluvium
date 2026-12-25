// @nuluvium/sdk: private routing on Robinhood Chain.
//   keys      one user secret → note keys and a fresh address per piece
//   notes     spendable notes rebuilt from the chain (nothing secret is stored)
//   planner   random piece sizes and times inside a window
//   proof     withdrawal proofs (Privacy Pools v1 circuits); Node folder prover in ./node.ts
//   asp       the approved set, checked against its CID and the on-chain root
//   relayer   relayers from the registry, quote, order and permit signatures, piece submission (fails over)
//   quote     minimum outputs from a Uniswap v3 quote (QuoterV2) at the Router's fee tier
//   routing   one piece end to end, or a whole plan on schedule
//   piece     one piece at most once: looks for it on chain before sending again
//   token-status  whether the listed stock tokens are paused or about to change (read all at once)
//   exit      ragequit a deposit back to its wallet; sell a fresh address's tokens for USDG

export { ROBINHOOD_MAINNET, ROBINHOOD_TESTNET, type NetworkConfig } from "./config.ts";
export { CURRENT_KEY_VERSION, KEY_MESSAGE_VERSION, depositAccount, freshAccount, isValidMnemonic, keyMessage, keysFromMnemonic, keysFromSignature, masterKeysOf, newMnemonic, type KeyVersion, type MasterKeys, type UserKeys } from "./keys.ts";
export { changeSecrets, depositSecrets, noteAfterWithdrawal, nullifierHash, recoverNotes, type Note, type NoteWithdrawal } from "./notes.ts";
export { planPieces, secureRandom, type PlanInput, type PlannedPiece } from "./planner.ts";
export { createUrlProver, formatProof, proveWithdrawal, type FormattedProof, type WithdrawalTerms } from "./proof.ts";
export { cidDigestHex, fetchApprovedSet, rootOf, type ApprovedSet } from "./asp.ts";
export {
  RelayerError,
  clearRelayerCache,
  getQuote,
  listRelayers,
  markRelayerFailed,
  markRelayerOk,
  protocolFeeFor,
  quoteFrom,
  registryEntries,
  relayerOrder,
  sendPiece,
  sendSell,
  signOrder,
  signPermit,
  type Order,
  type Quote,
  type RelayerEntry,
} from "./relayer.ts";
export { quoteSwap, quotedBuy, quotedSellMinimum, quoterAbi, withSlippage } from "./quote.ts";
export { executePiece, randomNonce, runPlan, type BuyTarget, type PieceResult, type RoutingContext, type RoutingEvent } from "./routing.ts";
export { pieceNonce, sendPieceOnce, swapIn, type LandedPiece, type PieceOutcome, type PieceToSend, type Swap } from "./piece.ts";
export { readTokenStatus, tokenNotices, type TokenNotice, type TokenStatus } from "./token-status.ts";
export { depositUsdg } from "./deposit.ts";
export { COMMON_DEPOSIT_SIZES, depositSizeAdvice, type DepositSizeAdvice } from "./sizes.ts";
export { CROWD_FINE_FROM, CROWD_THIN_BELOW, crowdAdvice, crowdOf, type Crowd, type CrowdAdvice, type CrowdLevel, type PoolDeposit } from "./crowd.ts";
export { proveRagequit, ragequitAbi, ragequitNote, sellAtQuote, sellFromFresh, type RagequitProof } from "./exit.ts";
export { chainFor, erc20Abi, publicClientFor, walletClientFor } from "./chain.ts";
