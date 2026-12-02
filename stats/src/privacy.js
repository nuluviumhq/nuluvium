// Keeps the stats page from describing one person's trades while the crowd is tiny.
//
// With one or two depositors, a 24 h window, the per-token split or the piece-size histogram is in
// effect a list of that person's pieces (amount, token and time). Until the pool has at least
// `minDepositors` distinct depositing addresses, those parts are withheld; all-time totals stay
// (the pool balance and deposits are public on chain anyway). Pure: no chain, no KV.

/** Distinct depositing addresses in the running totals (src/totals.js). */
export const countDepositors = (totals) => new Set(totals.deposits.map(([, depositor]) => depositor)).size;

/**
 * Returns the summary with the fine-grained parts set to null while depositors < minDepositors,
 * plus a `detail` block that says whether they are shown. Does not change the input.
 * @param {object} summary from summarize()
 * @param {{depositors: number, minDepositors: number}} crowd
 */
export function withholdDetail(summary, { depositors, minDepositors }) {
  const shown = depositors >= minDepositors;
  const detail = { shown, minDepositors };
  if (shown) return { ...summary, detail };
  const { byToken: _byToken, ...allTime } = summary.routed.all;
  return {
    ...summary,
    routed: { "24h": null, "7d": null, all: { ...allTime, byToken: null } },
    pieceSizes: null,
    detail,
  };
}
