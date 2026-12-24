import type { Address } from "viem";
import { CANONICAL_HOST, FUNDING_HOST } from "./canonical.ts";

export interface FundingRequest {
  recipient: Address;
  amount: bigint;
  // A deposit shortfall is fixed. The onboarding amount is editable.
  target: bigint | null;
}

export const origins = [
  { app: `https://${CANONICAL_HOST}`, checkout: `https://${FUNDING_HOST}` },
  // Run the same build on each Privy app's registered development origin.
  { app: "http://localhost:3047", checkout: "http://localhost:5174" },
];

export function fundingRequest(recipient: Address, balance: bigint, target: bigint | null, suggested: bigint): FundingRequest | null {
  const amount = target === null ? suggested : target - balance;
  return amount > 0n ? { recipient, amount, target } : null;
}

// The opener answers only its own checkout. The address stays out of URLs and browser history.
export function requestFromApp(): Promise<FundingRequest> {
  const origin = origins.find((pair) => pair.checkout === window.location.origin)?.app;
  const app = window.opener;
  const unavailable = new Error("Open Spice Flow from your Nuluvium wallet to continue.");
  if (!origin || !app || app.closed || window.top !== window) return Promise.reject(unavailable);
  return new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    const timer = window.setTimeout(() => {
      port1.close();
      reject(unavailable);
    }, 15_000);
    port1.onmessage = ({ data }: MessageEvent<FundingRequest | null>) => {
      clearTimeout(timer);
      port1.close();
      if (data) resolve(data);
      else reject(new Error("Your balance or wallet changed. Review the amount in Nuluvium."));
    };
    app.postMessage("nuluvium:funding-request", origin, [port2]);
  });
}
