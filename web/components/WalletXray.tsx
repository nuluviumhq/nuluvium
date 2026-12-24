"use client";

// The X-ray form and its result. The address goes to our server in a POST body and is not kept
// there, in the URL or on this device.

import Link from "next/link";
import { type FormEvent, useRef, useState } from "react";
import { explorerAddress } from "@/lib/contracts";
import { GRADES, type Holding, isAddress, shortAddress, shortNumber, type Xray } from "@/lib/xray";

type State = { step: "idle" } | { step: "reading" } | { step: "failed"; message: string } | { step: "done"; xray: Xray };

const day = (unix: number) => new Date(unix * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const moment = (unix: number) => `${new Date(unix * 1000).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).replace(" at", ",")} UTC`;

function shareUrl(xray: Xray): string {
  const text = `I X-rayed my Robinhood Chain wallet. Readability grade: ${xray.grade}, ${GRADES[xray.grade].title.toLowerCase()}.\n\nWhat does yours give away?`;
  return `https://x.com/intent/tweet?${new URLSearchParams({ text, url: `https://nuluvium.com/x-ray/${xray.grade.toLowerCase()}` })}`;
}

function Holdings({ holdings }: { holdings: Holding[] }) {
  if (holdings.length === 0) return <p className="xray-empty">Nothing of value found in this wallet.</p>;
  return (
    <dl>
      {holdings.slice(0, 12).map((holding) => (
        <div key={`${holding.symbol}-${holding.amount}`}>
          <dt>{holding.symbol}{holding.kind === "stock" ? <small>{holding.name}</small> : null}</dt>
          <dd>{shortNumber(holding.amount)}</dd>
        </div>
      ))}
      {holdings.length > 12 ? <div><dt>And {holdings.length - 12} more</dt><dd /></div> : null}
    </dl>
  );
}

function Result({ xray }: { xray: Xray }) {
  const { title, line } = GRADES[xray.grade];
  const { funding } = xray;
  return (
    <>
      <header className="xray-verdict">
        <p className="xray-grade" aria-hidden="true">{xray.grade}</p>
        <div>
          <p className="mono">Readability grade {xray.grade} · {shortAddress(xray.address)}</p>
          <h2 className="display">{title}</h2>
          <p className="lead">{line}</p>
          {xray.isContract ? <p className="xray-empty">This address is a contract, not a personal wallet.</p> : null}
        </div>
      </header>

      <div className="xray-grid">
        <section>
          <h3 className="title">What it holds</h3>
          <div className="ledger"><Holdings holdings={xray.holdings} /></div>
        </section>
        <section>
          <h3 className="title">What its habits say</h3>
          {xray.patterns.length ? (
            <ul className="xray-patterns">{xray.patterns.map((pattern) => <li key={pattern}>{pattern}</li>)}</ul>
          ) : (
            <p className="xray-empty">{xray.tradeCount === 0 ? "No trades to learn from." : "Too few trades to see a habit yet."}</p>
          )}
          <h3 className="title">Where its money came from</h3>
          {funding ? (
            <p className="xray-funding">
              First funded on {day(funding.time)} with {shortNumber(funding.amount)} {funding.symbol}, from {funding.fromContract ? "the contract" : "the wallet"}{" "}
              <a className="text-link" href={explorerAddress(funding.from, "mainnet")} target="_blank" rel="noreferrer">{shortAddress(funding.from)}</a>.
            </p>
          ) : (
            <p className="xray-empty">No first payment found.</p>
          )}
        </section>
      </div>

      <section className="xray-trades">
        <h3 className="title">What it bought and sold</h3>
        {xray.trades.length ? (
          <>
            <ol>
              {xray.trades.map((trade, index) => (
                <li key={`${trade.time}-${index}`}>
                  <span className="mono soft">{moment(trade.time)}</span>
                  <span>{trade.side === "buy" ? "Bought" : "Sold"} {shortNumber(trade.amount)} {trade.symbol}</span>
                  <span className="pay">{trade.pay ? `${shortNumber(trade.pay.amount)} ${trade.pay.symbol}` : "price not visible"}</span>
                </li>
              ))}
            </ol>
            <p className="xray-empty">
              {xray.tradeCount > xray.trades.length ? `The newest ${xray.trades.length} of ${xray.tradeCount.toLocaleString("en-US")} trades found. ` : ""}
              {xray.complete ? "" : "This wallet has more history than one X-ray reads, so older trades are left out."}
            </p>
          </>
        ) : (
          <p className="xray-empty">No trades found.</p>
        )}
      </section>

      <footer className="xray-out">
        <div>
          <h3 className="title">All of this is public.</h3>
          <p>Anyone can see it, copy it or trade ahead of it. Buy in pieces from fresh addresses instead, and your trades don&#39;t trace back to you.</p>
        </div>
        <p className="button-row">
          <Link className="button" href="/app/trade">Try Nuluvium</Link>
          <a className="button outline" href={shareUrl(xray)} target="_blank" rel="noreferrer">Share on X</a>
        </p>
        <p className="fine">The shared post carries your grade only, not your address.</p>
      </footer>
    </>
  );
}

export function WalletXray() {
  const [address, setAddress] = useState("");
  const [state, setState] = useState<State>({ step: "idle" });
  const result = useRef<HTMLDivElement>(null);

  const read = async (event: FormEvent) => {
    event.preventDefault();
    const wallet = address.trim();
    if (!isAddress(wallet)) {
      setState({ step: "failed", message: "That is not a wallet address. It starts with 0x and has 42 characters." });
      return;
    }
    setState({ step: "reading" });
    try {
      const response = await fetch("/x-ray/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: wallet }) });
      const body = (await response.json()) as Xray | { error: string };
      if ("error" in body) {
        setState({ step: "failed", message: body.error });
        return;
      }
      setState({ step: "done", xray: body });
      requestAnimationFrame(() => result.current?.focus());
    } catch {
      setState({ step: "failed", message: "Could not reach the server. Check your connection and try again." });
    }
  };

  return (
    <div className="xray">
      <form className="xray-form" onSubmit={read}>
        <label className="mono" htmlFor="xray-address">Your wallet address</label>
        <div className="xray-control">
          <input
            id="xray-address"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="0x…"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-describedby="xray-note"
            aria-invalid={state.step === "failed" || undefined}
          />
          <button className="button" type="submit" disabled={state.step === "reading"}>{state.step === "reading" ? "Reading" : "Read wallet"}</button>
        </div>
        <p className="fine" id="xray-note">No login and no wallet connection. We do not store the address you look up.</p>
        <p className="xray-status" role="status">{state.step === "failed" ? state.message : state.step === "reading" ? "Reading public transfers…" : ""}</p>
      </form>
      {state.step === "done" ? (
        <article className="xray-card" ref={result} tabIndex={-1} aria-label="X-ray result"><Result xray={state.xray} /></article>
      ) : null}
    </div>
  );
}
