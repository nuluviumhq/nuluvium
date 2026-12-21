"use client";

// The token's contract address with a copy button, an explorer link and the launchpad link.
// Renders nothing until lib/token.ts has an address.

import { useState } from "react";
import { explorerAddress } from "@/lib/contracts";
import { launchedToken } from "@/lib/token";

export function TokenAddress({ className }: { className?: string }) {
  const token = launchedToken();
  const [copied, setCopied] = useState(false);
  if (!token) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(token.address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard can be blocked; the address stays selectable.
    }
  };

  return (
    <div className={["token-address", className].filter(Boolean).join(" ")}>
      <p className="mono">${token.symbol} contract</p>
      <div className="command-pill">
        <code>{token.address}</code>
        <button type="button" className={copied ? "done" : undefined} onClick={copy} aria-label={`Copy the $${token.symbol} contract address`}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="links">
        <a className="text-link" href={explorerAddress(token.address, "mainnet")} target="_blank" rel="noreferrer">Explorer</a>
        {token.launchpadUrl ? (
          <>
            <i>·</i>
            <a className="text-link" href={token.launchpadUrl} target="_blank" rel="noreferrer">Pons</a>
          </>
        ) : null}
      </p>
    </div>
  );
}
