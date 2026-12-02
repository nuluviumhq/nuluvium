"use client";

// Shown once per wallet before its first mainnet deposit (decided 2026-12-02, mock-mainnet.html):
// real money, contracts not audited, and what always stays in the person's hands. The answer is kept
// on this device only; with storage blocked the notice simply shows again next time.

import { useState } from "react";
import { switchNetwork } from "@/lib/network";
import { Dialog } from "./Dialog";

const acceptedKey = (address: string) => `nuluvium.risk-accepted:${address.toLowerCase()}`;

export function riskAccepted(address: string): boolean {
  try {
    return window.localStorage.getItem(acceptedKey(address)) === "1";
  } catch {
    return false;
  }
}

function rememberAccepted(address: string): void {
  try {
    window.localStorage.setItem(acceptedKey(address), "1");
  } catch {
    // storage blocked: asked again next time
  }
}

const Icon = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

interface RiskNoticeProps {
  open: boolean;
  /** The wallet the notice is accepted for. */
  address: string | null;
  onClose: () => void;
  /** Called after the box is ticked and Continue pressed; the answer is already saved. */
  onAccept: () => void;
}

export function RiskNotice({ open, address, onClose, onAccept }: RiskNoticeProps) {
  const [agreed, setAgreed] = useState(false);
  return (
    <Dialog open={open} onClose={onClose} title="Before your first deposit" lead="This is mainnet. Deposits are real USDG.">
      <ul className="risk-points">
        <li>
          <Icon><circle cx="10" cy="10" r="7.5" /><path d="M10 6v5M10 13.5v.5" /></Icon>
          <span><b>Contracts not audited yet.</b> A bug could cost what you deposit. Only deposit what you can afford to lose.</span>
        </li>
        <li>
          <Icon><path d="M4 10.5l4 4 8-9" /></Icon>
          <span><b>You can always take a deposit back</b> yourself, with no help from Nuluvium.</span>
        </li>
        <li>
          <Icon><rect x="4.5" y="8.5" width="11" height="8" rx="1.5" /><path d="M7 8.5V6.5a3 3 0 016 0v2" /></Icon>
          <span><b>Your keys stay on this device.</b> Lose them and the recovery phrase or your wallet is the only way back.</span>
        </li>
        <li>
          <Icon><path d="M10 3l6 2.5v4.5c0 3.5-2.6 6-6 7-3.4-1-6-3.5-6-7V5.5L10 3z" /></Icon>
          <span><b>Deposits are screened.</b> Funds from sanctioned or blocked addresses are refused and can only be taken back.</span>
        </li>
      </ul>
      <label className="risk-agree">
        <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
        <span>I understand the risks and am not in a country where Nuluvium is not offered.</span>
      </label>
      <div className="risk-actions">
        <button className="text-link" type="button" onClick={() => switchNetwork("practice")}>Try practice mode first</button>
        <button
          className="button"
          type="button"
          disabled={!agreed}
          onClick={() => {
            if (address) rememberAccepted(address);
            onAccept();
          }}
        >
          Continue to deposit
        </button>
      </div>
    </Dialog>
  );
}
