"use client";

// The app's side of the Spice Flow funding window (app/fund). It sits in the app layout, above the
// pages, so moving to another page while the window is open does not cut it off: the window asks the
// app for its request again right before it submits (lib/fundingWindow.ts).
// It hands out the receiving wallet and the amount only, never keys, notes or orders.

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { readWalletFunds } from "@/lib/chain";
import { fundingRequest, origins, type FundingRequest } from "@/lib/fundingWindow";
import { useNetwork } from "@/lib/useNetwork";
import { useSession } from "./session";

interface FundingContext {
  /** Whether to offer the window at all (see PREVIEW_PARAM). */
  available: boolean;
  /** Opens the window. `target` is a deposit the wallet is short of; null lets the person edit `suggested`. */
  openFunding: (balance: bigint, target: bigint | null, suggested: bigint) => void;
  /** Goes up each time the window reports that USDG arrived. */
  arrivals: number;
}

// Hidden until a real transfer has gone through on the live site: /app?spiceflow=1 shows the button
// for this tab, and local development always does. Remove this gate to open it to everyone.
const PREVIEW_PARAM = "spiceflow";
const PREVIEW_KEY = "nuluvium.spiceflow.preview";

function previewWanted(): boolean {
  if (window.location.hostname === "localhost") return true;
  try {
    if (new URLSearchParams(window.location.search).get(PREVIEW_PARAM) === "1") window.sessionStorage.setItem(PREVIEW_KEY, "1");
    return window.sessionStorage.getItem(PREVIEW_KEY) === "1";
  } catch {
    return false; // storage blocked
  }
}

const Context = createContext<FundingContext | null>(null);

export function useFunding(): FundingContext {
  const context = useContext(Context);
  if (!context) throw new Error("useFunding must be used inside FundingProvider");
  return context;
}

const checkoutOrigin = () => origins.find((pair) => pair.app === window.location.origin)?.checkout;

export function FundingProvider({ children }: { children: React.ReactNode }) {
  const { session, toast } = useSession();
  const practice = useNetwork().id === "practice";
  const recipient = session?.address;
  const checkout = useRef<{ popup: Window; request: FundingRequest } | null>(null);
  const [arrivals, setArrivals] = useState(0);
  // Read after mount: the server cannot know, and both must render the same first.
  const [available, setAvailable] = useState(false);
  useEffect(() => setAvailable(previewWanted()), []);

  const openFunding = useCallback(
    (balance: bigint, target: bigint | null, suggested: bigint) => {
      if (practice || !recipient) return;
      const request = fundingRequest(recipient, balance, target, suggested);
      if (!request) return;
      const origin = checkoutOrigin();
      if (!origin) return toast("Spice Flow is unavailable on this site. Use the funding links below.");
      if (checkout.current && !checkout.current.popup.closed) {
        const previous = checkout.current.request;
        if (previous.amount !== request.amount || previous.target !== request.target) {
          return toast("Close your previous Spice Flow window before reviewing a different amount.");
        }
        return checkout.current.popup.focus();
      }
      const popup = window.open(`${origin}/fund`, "_blank", "popup,width=520,height=810");
      if (!popup) return toast("Allow pop-ups for Nuluvium to open Spice Flow.");
      checkout.current = { popup, request };
    },
    [practice, recipient, toast],
  );

  // Answers the window it opened, for the wallet it was opened for. Logging out or changing wallet ends that.
  useEffect(() => {
    if (practice || !recipient) return;
    const origin = checkoutOrigin();
    const receive = async (event: MessageEvent) => {
      const opened = checkout.current;
      if (!opened || event.origin !== origin || event.source !== opened.popup || opened.request.recipient !== recipient) return;
      if (event.data === "nuluvium:funded") return setArrivals((count) => count + 1);
      const port = event.ports[0];
      if (event.data !== "nuluvium:funding-request" || !port) return;
      const { target, amount } = opened.request;
      try {
        const balance = target === null ? 0n : (await readWalletFunds(recipient)).usdg;
        const current = fundingRequest(recipient, balance, target, amount);
        port.postMessage(checkout.current === opened && current?.amount === amount ? current : null);
      } catch {
        port.postMessage(null);
      } finally {
        port.close();
      }
    };
    window.addEventListener("message", receive);
    return () => {
      window.removeEventListener("message", receive);
      checkout.current = null;
    };
  }, [practice, recipient]);

  return <Context.Provider value={{ available, openFunding, arrivals }}>{children}</Context.Provider>;
}
