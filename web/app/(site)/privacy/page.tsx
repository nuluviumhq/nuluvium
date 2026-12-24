// Ported from prototype/privacy.html. Layout: a short rulebook (LegalPage).
import type { Metadata } from "next";
import { SiteBehaviour } from "@/components/SiteBehaviour";
import { LegalPage } from "@/components/layouts";
import { SiteHeader } from "@/components/site";

export const metadata: Metadata = {
  title: "Privacy",
};

export default function Page() {
  return (
    <>
      <SiteHeader solid />
      <LegalPage
        draft="Updated · 24 Dec 2026"
        title="Privacy"
        lead="What Nuluvium hides, from whom, and what it keeps."
        notice="Written in plain words, not by a lawyer. It is not legal advice."
        sections={[
          { title: "What is hidden", text: <>The link between your wallet and your trades, between the pieces of one order, and the timing pattern of your orders, from other people reading the chain.</> },
          { title: "What is not hidden", text: <>Each piece is a public swap. Robinhood, which runs the chain&#39;s sequencer and issues the stock tokens, can see every address and can block any of them. Nuluvium does not promise privacy from them.</> },
          { title: "What is public by design", text: <>Your deposit is a public transaction from your wallet. The approved-set provider publishes which deposits it approved and which it refused, with the reason for each refusal, so anyone can check its decisions. The stats page shows totals over everyone, never single addresses.</> },
          { title: "What we keep", text: <>Nothing about your trades. Login is handled by Privy, which keeps your email or login wallet address, and for an email login the wallet it holds for you. Your Nuluvium keys, your notes, your fresh addresses and your orders stay in your browser or on your agent&#39;s machine; neither Nuluvium nor Privy receives them.</> },
          { title: "What passes through", text: <>To work, our services see some things for a moment without logging or storing them: the relayer receives each piece (its fresh address, token and amount) together with the IP address the request comes from, and our chain proxy sees the chain reads your browser makes and your IP address. Logs are turned off on the site, the relayers and the faucet. These services run on Cloudflare.</> },
          { title: "AI connectors", text: <>The read-only connector at mcp.nuluvium.com, which chat apps such as Claude add by URL, receives the questions the app sends it (a token, an amount, a time window) together with the IP address of the app&#39;s servers. It never asks for keys, recovery phrases or wallet addresses, keeps nothing, and has logs turned off. To answer, it reads public chain data through an RPC provider and our stats service. The local agent server (npx @nuluvium/mcp) runs on your machine and sends us only the pieces it routes through the relayer, as above.</> },
          { title: "Funding with Spice Flow", text: <>Optional. If you add USDG with Spice Flow, a separate window at www.nuluvium.com runs a checkout by Spicenet. Spicenet receives your Nuluvium login wallet address, the amount, the wallet you pay from and the login you use with it, and handles them under its own terms. The checkout also contacts other services, such as RPC providers, which see your IP address and the wallets it reads. The transfer to your wallet is public, so anyone can link the wallet you pay from to your login wallet. Spicenet never receives your Nuluvium keys, notes, fresh addresses or orders.</> },
          { title: "Wallet X-ray", text: <>The address you look up is sent to our server, which reads its public history through an RPC provider and sends you the result. We do not store or log the address, and a shared result carries only the grade.</> },
          { title: "Practice mode faucet", text: <>When you ask for test funds, the faucet keeps your wallet address and a salted hash of your IP address for one day, under separate keys, to enforce its daily limits. It does not record which IP asked for which wallet.</> },
          { title: "Screening", text: <>Deposits are approved only when neither the depositing wallet nor the wallet that funded it is on the OFAC sanctions list, the stock token issuer&#39;s blocklist or our own denylist. The web app is closed to visitors from restricted countries, judged by the country of the request.</> },
          { title: "Cookies and storage", text: <>Only what is needed to keep you logged in, set by Privy, and by Spicenet and its login if you use the funding window; the encrypted keys and orders kept in your browser; and a note that you accepted the mainnet risk notice for a wallet. No advertising or analytics trackers.</> },
          { title: "Contact", text: <>Questions about your data: <a className="text-link" href="mailto:nuluvium.hq@gmail.com">nuluvium.hq@gmail.com</a>.</> },
        ]}
      />
      <SiteBehaviour />
    </>
  );
}
