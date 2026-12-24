"use client";

// How to bring USDG and ETH to the login wallet (mainnet): the full address to copy, what the wallet
// holds now, and where both come from. Shown in the guide's first step (OnboardGuide.tsx) and in a
// dialog when a deposit needs more than the wallet holds (Overview.tsx).

import { useState } from "react";
import { formatUsdg } from "@/lib/chain";
import { BRIDGE_LINKS, SPICE_FLOW_CHAINS } from "@/lib/funding";
import { switchNetwork } from "@/lib/network";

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

export function AddFunds({ address, funds, onFund }: { address: string; funds: WalletFunds | null; onFund?: () => void }) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
    window.setTimeout(() => setCopied(null), 3000);
  };

  return (
    <div className="add-funds">
      <dl className="add-funds-now" aria-live="polite">
        <div><dt>USDG</dt><dd>{funds ? formatUsdg(funds.usdg) : "…"}</dd></div>
        <div><dt>ETH for gas</dt><dd>{funds ? formatEth(funds.eth) : "…"}</dd></div>
      </dl>
      {onFund && (
        <div className="add-funds-row">
          <button type="button" className="button" onClick={onFund}>Add USDG with Spice Flow</button>
          <p>Pay with funds you hold on another chain. USDG arrives in this wallet; you deposit it after that.</p>
          <ul className="chain-list" aria-label="Chains you can pay from">
            {SPICE_FLOW_CHAINS.map((chain) => (
              <li key={chain.id}><img src={chain.logo} alt="" width={20} height={20} />{chain.name}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="add-funds-row">
        <span className="mono">{onFund ? "Or send USDG to your wallet on Robinhood Chain" : "Your wallet on Robinhood Chain"}</span>
        <span className="addr-full">{address}</span>
        <button className={onFund ? "button outline" : "button"} type="button" onClick={() => void copy()}>
          <span aria-live="polite">{copied === "yes" ? "Copied" : copied === "failed" ? "Select it to copy" : "Copy address"}</span>
        </button>
      </div>
      <p>
        {onFund ? "Across also supports" : "Holding USDC or ETH on another chain? Bridge it with Across:"} <a className="text-link" href={BRIDGE_LINKS.usdg} target="_blank" rel="noreferrer">USDC to USDG</a> and{" "}
        <a className="text-link" href={BRIDGE_LINKS.eth} target="_blank" rel="noreferrer">ETH for gas</a>. Set the address above as the recipient. More routes are in{" "}
        <a className="text-link" href={BRIDGE_LINKS.official} target="_blank" rel="noreferrer">Robinhood Chain's bridge list</a>.
      </p>
      <p>
        No funds yet? <button className="text-link" type="button" onClick={() => switchNetwork("practice")}>Try it with free test funds</button>
      </p>
    </div>
  );
}
