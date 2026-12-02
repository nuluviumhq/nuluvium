import type { Metadata } from "next";
import Link from "next/link";
import { DocSection, DocsPage } from "@/components/docs";

export const metadata: Metadata = {
  title: "Getting started · Docs",
  description: "Log in with email or a wallet, add USDG and make your first deposit on Robinhood Chain.",
};

export default function Page() {
  return (
    <DocsPage slug="getting-started" variant="roman" lead="From a wallet to a shielded balance you can trade from, in about five minutes.">
      <DocSection n={1} title="What you need">
        <ul>
          <li>An email address, or a browser wallet such as MetaMask or Rabby.</li>
          <li>USDG on Robinhood Chain, and a little ETH there for the gas of your own transactions (approving, depositing).</li>
          <li>Or nothing at all: practice mode runs on testnet with free test tokens. Switch to Practice in the app&#39;s sidebar.</li>
          <li>To be somewhere Nuluvium is offered. See <Link className="text-link" href="/docs/fees-and-limits">Fees and limits</Link>.</li>
        </ul>
      </DocSection>
      <DocSection n={2} title="Log in">
        <p>Open the app and choose Log in. Login is handled by Privy: use your email or connect a wallet.</p>
        <p><strong>With email,</strong> Privy makes a wallet for you, used for your deposits. The first time on a device, the app makes your Nuluvium keys and shows a 12-word recovery phrase: write it down. It is the only way to use your balance on another device or after clearing this browser. Privy never sees it. On this device the app unlocks by itself next time.</p>
        <p><strong>With a wallet,</strong> it asks you to sign a message called &quot;Nuluvium key&quot;. It is not a transaction and costs nothing. The signature becomes your Nuluvium keys, in your browser. The first time, the app asks you to sign twice: it checks that your wallet signs the same way each time, so the same wallet always gives the same keys.</p>
        <p>Either way, your keys are made in your browser and never sent to a server.</p>
      </DocSection>
      <DocSection n={3} title="Add the network">
        <p>The app asks your wallet to add Robinhood Chain (chain 4663) and to switch to it; in practice mode, Robinhood Chain Testnet (chain 46630). The network it adds reads the chain through Nuluvium&#39;s own RPC address, so it works on networks that block robinhood.com. With an email login the wallet is already on the right network.</p>
      </DocSection>
      <DocSection n={4} title="Add funds">
        <p>Send USDG and a little ETH on Robinhood Chain to the wallet you logged in with; the Overview shows its address. With an email login, that is the wallet Privy made for you.</p>
        <p>In practice mode, choose Get test funds instead: the Nuluvium faucet sends 100 tUSDG and a little testnet ETH, once a day per wallet. You sign nothing and pay nothing.</p>
      </DocSection>
      <DocSection n={5} title="Deposit">
        <p>Enter an amount and choose Deposit. Before the first mainnet deposit, the app shows what to know: real money, contracts not audited yet, and that you can always take a deposit back yourself. Then your wallet asks for two transactions: an approval for the pool to take the USDG, then the deposit itself.</p>
        <p>Every deposit is a separate note in your shielded balance. Only your keys can spend it.</p>
      </DocSection>
      <DocSection n={6} title="Wait for approval">
        <p>The deposit shows &quot;waiting for approval&quot; until the approved-set provider has screened it. It checks every minute, so this usually takes a minute or two, and the page updates by itself. Then the deposit is part of your tradable balance.</p>
        <p>Next: <Link className="text-link" href="/docs/orders">place an order</Link>.</p>
      </DocSection>
    </DocsPage>
  );
}
