// Figures as the stats page read them on 2 Dec 2026 (testnet, test tokens). Keep them as they were.
import type { Metadata } from "next";
import { SiteBehaviour } from "@/components/SiteBehaviour";
import { SiteHeader } from "@/components/site";
import { PostFigures, PostSection, UpdatePage } from "@/components/updates";
import { postBySlug } from "@/lib/updates";

const post = postBySlug("testnet-recap");

export const metadata: Metadata = { title: `${post.title} · Updates`, description: post.summary };

export default function Page() {
  return (
    <>
      <SiteHeader current="updates" solid />
      <UpdatePage post={post} lead="Nuluvium ran on Robinhood Chain testnet from November, with test tokens. These are the totals as the stats page read them on 2 December.">
        <PostFigures
          items={[
            ["Deposits", "30"],
            ["Wallets approved", "11"],
            ["Pieces bought", "74"],
            ["Pieces sold", "13"],
            ["Routed", "475 tUSDG"],
            ["Refused", "2"],
          ]}
        />
        <PostSection title="What held up">
          <ul>
            <li>Every piece reached a fresh address that the buyer&#39;s wallet never funded.</li>
            <li>87 swaps went through the two relayers at 0.10 USDG each.</li>
            <li>The approval check refused 2 deposits (one over the cap, one denylisted), each with its reason. Refused deposits can only be taken back.</li>
          </ul>
        </PostSection>
        <PostSection title="What changed for mainnet">
          <ul>
            <li>Real USDG and 21 stock tokens, instead of test tokens.</li>
            <li>Two bugs only mainnet could show: USDG&#39;s signing domain, and the first approval root. Both are in the <a className="text-link" href="/updates/live-on-mainnet">launch post</a>.</li>
          </ul>
        </PostSection>
        <p className="footnote">Testnet stays open as practice mode in the app: switch to Practice in the app&#39;s sidebar.</p>
      </UpdatePage>
      <SiteBehaviour />
    </>
  );
}
