"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { requestFromApp, type FundingRequest } from "@/lib/fundingWindow";

const Funding = dynamic(() => import("./Funding"), {
  ssr: false,
  loading: () => <p role="status">Loading Spice Flow…</p>,
});

export default function Page() {
  const [request, setRequest] = useState<FundingRequest>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    requestFromApp().then((value) => { if (active) setRequest(value); }, (reason) => {
      if (active) setError(reason.message);
    });
    return () => { active = false; };
  }, []);

  return (
    <main className="funding-window">
      <section className="app-card add-funds">
        <span className="wordmark">Nuluvium</span>
        <h1 className="title">Add USDG with Spice Flow</h1>
        {request ? <Funding request={request} /> : <p role="status">{error || "Checking your Nuluvium wallet…"}</p>}
        <button className="text-link" type="button" onClick={() => window.close()}>Close window</button>
      </section>
    </main>
  );
}
