// Launch post (2 Dec 2026), after the long X post: what is live, what mainnet taught us, the risk in
// plain words. No transaction links or addresses of the first orders (few depositors yet).
import type { Metadata } from "next";
import Link from "next/link";
import { SiteBehaviour } from "@/components/SiteBehaviour";
import { SiteHeader } from "@/components/site";
import { PostFigures, PostSection, UpdatePage } from "@/components/updates";
import { postBySlug } from "@/lib/updates";

const post = postBySlug("live-on-mainnet");

export const metadata: Metadata = { title: `${post.title} · Updates`, description: post.summary };

export default function Page() {
  return (
    <>
      <SiteHeader current="updates" solid />
      <UpdatePage post={post} lead="Nuluvium now runs on Robinhood Chain mainnet with real USDG, open to everyone. The first order went through on 1 December: 10 USDG of NVDA in two pieces, each to its own fresh address.">
        <PostFigures
          items={[
            ["Stock tokens", "21"],
            ["Relayers", "2"],
            ["Fee per piece", "0.10 USDG"],
            ["Protocol fee", "None"],
          ]}
        />
        <PostSection title="What is live">
          <ul>
            <li>The Privacy Pools v1.3.0 contracts, unchanged, and the Nuluvium Router.</li>
            <li>21 stock tokens with a Uniswap v3 USDG pool: NVDA, TSLA, AAPL, SPY, QQQ, META, GOOGL, AMZN, PLTR, MSTR and 11 more.</li>
            <li>Two relayers at 0.10 USDG per piece. They pay the gas; you never send gas to a fresh address.</li>
            <li>The owner is a Safe that needs 2 signatures. The <Link className="text-link" href="/app/proof">Proof</Link> page reads it from the chain.</li>
            <li>Agents trade through the Nuluvium MCP server, people through the app.</li>
          </ul>
        </PostSection>
        <PostSection title="What mainnet taught us">
          <p>Testnet never showed these two bugs:</p>
          <ul>
            <li>USDG on mainnet has no <code>eip712Domain()</code>, so the first permits failed. The SDK now rebuilds the token&#39;s signing domain and checks it against <code>DOMAIN_SEPARATOR</code> before it signs anything.</li>
            <li>A fresh pool has no approval root yet, so the approval service stalled on its first read. It now posts the first root itself.</li>
          </ul>
          <p>Both failed before any funds left the pool. Both are fixed, and the next pieces went through.</p>
        </PostSection>
        <PostSection title="Before you deposit">
          <ul>
            <li>The contracts are not audited yet, and deposits are not capped. A bug could cost what you deposit: only deposit what you can afford to lose.</li>
            <li>You can always take a deposit back yourself, with no help from Nuluvium.</li>
            <li>Private from other readers of the chain, not from Robinhood, which runs the chain and issues the stock tokens. USDG and the stock tokens can be frozen by their issuers.</li>
            <li>Every deposit is screened against sanctions lists and the issuer&#39;s blocklist. Not available to US persons, in restricted countries or in the European Union.</li>
            <li>Privacy grows with every depositor. While there are few, the crowd you hide in is small.</li>
          </ul>
        </PostSection>
        <p className="footnote">Want to try it without real money first? Testnet stays open as practice mode: switch to Practice in the app&#39;s sidebar. <Link className="text-link" href="/updates/testnet-recap">What testnet showed us</Link>.</p>
      </UpdatePage>
      <SiteBehaviour />
    </>
  );
}
