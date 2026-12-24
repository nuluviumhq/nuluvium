// Ported from prototype/roadmap.html. Layout: the numbered timeline of the docs pages (.doc.timeline),
// with one picture per stage (.stage-art: a .painting with a centred hook line).
// Content follows docs/roadmap.md; keep it to what is public (no targets, budgets or dates promised).
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteBehaviour } from "@/components/SiteBehaviour";
import { MetaStrip } from "@/components/layouts";
import { SiteHeader } from "@/components/site";

export const metadata: Metadata = {
  title: "Roadmap",
  description: "What is live on Nuluvium, what we work on next, and what comes after.",
};

type Stage = {
  title: string;
  summary: string;
  items: ReactNode[];
  // Pictures: scripts/generate-images.mjs roadmap-* (Bruegel style), duotone via scripts/duotone-art.py.
  art: { src: string; alt: string };
  hook: string;
};

const STAGES: Stage[] = [
  {
    title: "Live now",
    summary: "Stock tokens bought and sold from fresh addresses, by people in the app and by AI agents.",
    items: [
      "Shielded USDG balance, open to everyone on mainnet, with a clean-funds check on every deposit",
      "21 stock tokens, each bought in pieces from fresh addresses through two relayers that take over from each other",
      "Selling too: each fresh address sells its own holding, from the app or by an agent, which can spread the sells over a window",
      <>MCP server for agents: set up in 5 minutes with <code>npx -y @nuluvium/mcp init</code></>,
      "A read-only connector for chat apps, to look at markets and quotes before you set anything up",
      "Wallet X-ray: paste an address and see what anyone can read from it",
      "A warning before each order while only a few wallets use the pool",
      "Practice mode with free test tokens",
    ],
    art: { src: "/art/roadmap-live-duo.webp", alt: "A busy harbour town at work, boats leaving the quay in every direction, in green duotone" },
    hook: "Buy without being followed.",
  },
  {
    title: "Up next · to mid January",
    summary: "Making a full round trip private, not only the buy.",
    items: [
      "Sale proceeds back into the shielded balance, so a round trip never touches your wallet",
      "Limit and recurring orders, run on your own machine",
      "Crowd hours: shared time windows, so pieces from many people land together",
      "A live count of the wallets using the pool, on the home page",
    ],
    art: { src: "/art/roadmap-building-duo.webp", alt: "A stone bridge half built, the way back still in scaffolding with a treadwheel crane, in green duotone" },
    hook: "A private way back out.",
  },
  {
    title: "After that · to mid February",
    summary: "Trust that does not depend on us.",
    items: [
      "The app also served from IPFS, so it stays reachable without our servers",
      "Open relayers: anyone can run one by bonding NLV and earn the fees of the pieces they send (being built)",
      "Private payments: pay any address from the shielded balance, and let agents pay for APIs (x402) without linking their wallet",
    ],
    art: { src: "/art/roadmap-next-duo.webp", alt: "A chain of watchtowers along a coast, each keeper lighting a signal fire, in green duotone" },
    hook: "Trust nobody has to take on faith.",
  },
  {
    title: "Later",
    summary: "Picked one at a time, by what people ask for.",
    items: [
      "An ETH shielded pool",
      "Viewing keys and reports you can share with an accountant, and no one else",
      "A \"route privately\" button other Robinhood Chain apps can add",
      "More chains with stock tokens",
    ],
    art: { src: "/art/roadmap-later-duo.webp", alt: "Figures on a cliff watching ships sail out towards distant islands, in green duotone" },
    hook: "Further than one pool.",
  },
];

export default function Page() {
  const number = (index: number) => String(index + 1).padStart(2, "0");
  return (
    <>
      <SiteHeader solid />
      <main className="wrap doc timeline">
        <p className="mono">Roadmap · Updated 24 Dec 2026</p>
        <h1 className="display">What we are building</h1>
        <p className="lead">Nuluvium has run on Robinhood Chain mainnet since 2 December. Here is what is live, what we work on next, and what comes after. Each step ships when its checks pass, not on a date.</p>
        <MetaStrip items={["Live on mainnet since 2 Dec 2026", `${STAGES.length} stages`, "Plans, not promises"]} />
        {STAGES.map((stage, index) => (
          <section key={stage.title}>
            <h2><span className="n">{number(index)}</span>{stage.title}</h2>
            <p>{stage.summary}</p>
            <ul>
              {stage.items.map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}
            </ul>
            <div className="painting stage-art">
              {/* eslint-disable-next-line @next/next/no-img-element -- painting, sized by CSS like the footer art */}
              <img className="art" src={stage.art.src} alt={stage.art.alt} loading="lazy" />
              <p className="hook">{stage.hook}</p>
            </div>
          </section>
        ))}
        <p className="footnote">Nuluvium routes orders through public pools; it does not match buyers with sellers. Privacy is from other readers of the chain, not from Robinhood. Nothing here is investment advice.</p>
        <p className="doc-links"><Link className="text-link" href="/">Back to the site</Link> · <Link className="text-link" href="/docs/security">Known limits</Link> · <Link className="text-link" href="/for-agents">For agents</Link></p>
      </main>
      <SiteBehaviour />
    </>
  );
}
