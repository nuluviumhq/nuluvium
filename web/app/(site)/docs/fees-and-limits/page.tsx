import type { Metadata } from "next";
import Link from "next/link";
import { DocSection, DocsPage } from "@/components/docs";
import { ReceiptCard } from "@/components/layouts";

export const metadata: Metadata = {
  title: "Fees and limits · Docs",
  description: "The relayer fee, deposits, order limits and where Nuluvium is not offered, on mainnet and in practice mode.",
};

export default function Page() {
  return (
    <DocsPage slug="fees-and-limits" lead="What a piece costs, how much you can deposit, and where the app is not offered.">
      <ReceiptCard
        title="One piece, worked out"
        rows={[
          ["Relayer fee", "The larger of 0.10 USDG and gas + 20%"],
          ["Today", "0.10 USDG a piece"],
          ["Protocol fee", "None on mainnet"],
          ["Gas for the piece", "Paid by the relayer"],
          ["NLV needed to trade", "None"],
          ["Smallest deposit", "1 USDG"],
          ["Deposit cap on mainnet", "None"],
        ]}
        foot={["Paid in USDG from the piece", "Not audited yet"]}
      />
      <DocSection n={1} title="Relayer fee">
        <p>Each piece pays the relayer a fee in USDG from your shielded balance: the larger of 0.10 USDG and the piece&#39;s gas cost plus 20%. Gas on Robinhood Chain costs cents, so today the fee is 0.10 per piece. The app shows the total for all pieces before you route.</p>
        <p>The relayer pays the gas of every piece; the fresh addresses never need ETH. Selling from a fresh address pays the same fee, out of the USDG the sale brings. Your own wallet transactions (approving, depositing, taking a deposit back) pay their gas in ETH on Robinhood Chain; a little is enough.</p>
      </DocSection>
      <DocSection n={2} title="Protocol fee">
        <p>Mainnet runs Router v1, which takes no protocol fee: the relayer fee is the only cost of a piece, apart from the pool&#39;s own swap fee and price impact.</p>
        <p>In practice mode (testnet), Router v2 also takes a protocol fee of 0.1% of each piece&#39;s USDG: on a buy, of the USDG the piece spends; on a sale, of the USDG the sale brings. Half goes to the relayer that sent the piece, the other half to the treasury, the same Safe that owns the contracts. The split is fixed in the Router contract and shows in every swap&#39;s event on chain. The app shows the fees before you route, and your price limit already allows for them.</p>
        <p>Fees are paid in USDG from the piece. You never hold, pay or prove NLV to trade.</p>
      </DocSection>
      <DocSection n={3} title="Relayer bonds">
        <p>Mainnet has no relayer registry yet: the Router v1 accepts pieces from any relayer, and the app and SDK use Nuluvium&#39;s two. The order is signed by the fresh address, so a relayer cannot change it.</p>
        <p>In practice mode, only relayers that bonded NLV in the relayer registry can send pieces; the Router v2 refuses any other sender. The bond is 1,000 tNLV, a test token from a faucet with no value, so it shows how the model works without gating anything economically. A relayer that wants its bond back waits 7 days after asking. In v1, removing a relayer or slashing its bond is a decision of the Safe signers, not automatic. Registration is open; the Safe&#39;s removal is the control.</p>
        <p>The fees are paid for work: only relayer operators earn, for the pieces they send. Holding NLV without running a relayer earns nothing.</p>
      </DocSection>
      <DocSection n={4} title="Deposits">
        <p>Mainnet deposits are not capped. The contracts are not audited yet, so deposit only what you can afford to lose. The smallest deposit the pool accepts is 1 USDG.</p>
        <p>In practice mode the approved-set provider approves at most 1,000 tUSDG per deposit and 25,000 in total. A deposit that is not approved cannot be traded; it can still be taken back to the wallet that made it (see <Link className="text-link" href="/docs/faq">Questions</Link>).</p>
      </DocSection>
      <DocSection n={5} title="Order limits">
        <div className="scroll-x">
          <table className="rows narrow">
            <thead><tr><th>Limit</th><th>Web app</th><th>Agents (MCP)</th></tr></thead>
            <tbody>
              <tr><td>Pieces per order</td><td>3, 5 or 8</td><td>1 to 20</td></tr>
              <tr><td>Time window</td><td>10 min, 30 min, 2 h or 6 h</td><td>1 minute to 24 hours</td></tr>
              <tr><td>Price protection per piece</td><td>1%</td><td>1% by default, adjustable</td></tr>
              <tr><td>Largest order</td><td colSpan={2}>Your largest approved deposit</td></tr>
              <tr><td>Tokens</td><td colSpan={2}>21 stock tokens on mainnet (see <Link className="text-link" href="/docs/contracts">Contracts</Link>); MSTK, a mock stock, in practice mode</td></tr>
            </tbody>
          </table>
        </div>
      </DocSection>
      <DocSection n={6} title="Where Nuluvium is not offered">
        <p>The site is readable everywhere. The app and its API refuse visitors from these places, using the country Cloudflare detects for the request:</p>
        <ul>
          <li>The United States and its territories. Stock tokens are not for US persons.</li>
          <li>The places on the stock token issuer&#39;s prohibited list: Belarus, Cuba, Iran, Myanmar, North Korea, Russia, South Sudan, Sudan, Syria, Ukraine and Venezuela.</li>
          <li>Canada, Switzerland and the United Kingdom, which the issuer restricts.</li>
          <li>The European Union, until a legal opinion on the rules for it is in.</li>
          <li>Tor, where the country cannot be known.</li>
        </ul>
        <p>A VPN gets around a country check, which is why deposits are screened as well.</p>
      </DocSection>
    </DocsPage>
  );
}
