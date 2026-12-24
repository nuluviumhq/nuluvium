"use client";

// How to bring USDG and ETH to the login wallet (mainnet): the full address to copy, what the wallet
// holds now, and where both come from. Shown in the guide's first step (OnboardGuide.tsx) and in a
// dialog when a deposit needs more than the wallet holds (Overview.tsx).

import { useState } from "react";
import { formatUsdg } from "@/lib/chain";
import { BRIDGE_LINKS, SPICE_FLOW_CHAINS, SPICE_FLOW_URL } from "@/lib/funding";
import { switchNetwork } from "@/lib/network";
import { shortAddress } from "@/lib/wallet";

export interface WalletFunds {
  usdg: bigint;
  eth: bigint;
}

/** Wei as ETH with up to 6 decimals, rounded down; dust reads "under 0.000001", never "0". */
function formatEth(wei: bigint): string {
  if (wei === 0n) return "0";
  const micro = wei / 1_000_000_000_000n;
  if (micro === 0n) return "under 0.000001";
  const decimals = (micro % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return `${micro / 1_000_000n}${decimals ? `.${decimals}` : ""}`;
}

export function AddFunds({ address, funds, onFund, showFunds = true }: { address: string; funds: WalletFunds | null; onFund?: () => void; showFunds?: boolean }) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied("yes");
      window.setTimeout(() => setCopied(null), 3000);
    } catch {
      setCopied("failed"); // the full address shows instead, to select by hand
    }
  };

  return (
    <div className="add-funds">
      {showFunds && (
        <dl className="add-funds-now" aria-live="polite">
          <div><dt>USDG</dt><dd>{funds ? formatUsdg(funds.usdg) : "…"}</dd></div>
          <div><dt>ETH for gas</dt><dd>{funds ? formatEth(funds.eth) : "…"}</dd></div>
        </dl>
      )}
      {onFund && (
        <>
          <div className="add-funds-pay">
            <button type="button" className="button full" onClick={onFund}>Pay from another chain</button>
            <div className="add-funds-chains">
              <ChainLogos />
              <small>
                with <a className="text-link spice-link" href={SPICE_FLOW_URL} target="_blank" rel="noreferrer"><img src="/chains/spice-flow.svg" alt="" width={11} height={16} />Spice Flow</a>
              </small>
            </div>
          </div>
          <span className="add-funds-or">or send USDG on Robinhood Chain</span>
        </>
      )}
      <div className="add-funds-address">
        <div>
          {onFund ? null : <span className="mono">Your wallet on Robinhood Chain</span>}
          <span className="addr-full" title={address}>{copied === "failed" ? address : shortAddress(address)}</span>
        </div>
        <button className={onFund ? "button outline" : "button"} type="button" onClick={() => void copy()}>
          <span aria-live="polite">{copied === "yes" ? "Copied" : copied === "failed" ? "Select it to copy" : "Copy address"}</span>
        </button>
      </div>
      <p>
        {/* Spice Flow already brings USDG, but not ETH. */}
        {onFund ? (
          <>Need ETH for gas? <a className="text-link" href={BRIDGE_LINKS.eth} target="_blank" rel="noreferrer">Bridge it with Across</a> to this address. </>
        ) : (
          <>Bridging with Across? Set this address as the recipient: <a className="text-link" href={BRIDGE_LINKS.usdg} target="_blank" rel="noreferrer">USDG</a>, <a className="text-link" href={BRIDGE_LINKS.eth} target="_blank" rel="noreferrer">ETH for gas</a>. </>
        )}
        <a className="text-link" href={BRIDGE_LINKS.official} target="_blank" rel="noreferrer">Other bridges</a>
      </p>
      {funds?.usdg === 0n && (
        <p>
          No funds yet? <button className="text-link" type="button" onClick={() => switchNetwork("practice")}>Try it with free test funds</button>
        </p>
      )}
    </div>
  );
}

/** The chains Spice Flow takes funds from, as a row of logos. The names are read out and shown on hover. */
export function ChainLogos() {
  return (
    <span className="chain-logos" role="img" aria-label={SPICE_FLOW_CHAINS.map((chain) => chain.name).join(", ")}>
      {SPICE_FLOW_CHAINS.map((chain) => (
        <img key={chain.id} src={chain.logo} alt="" title={chain.name} width={22} height={22} />
      ))}
    </span>
  );
}
