// Ported from prototype/terms.html. Layout: a short rulebook (LegalPage).
import type { Metadata } from "next";
import { SiteBehaviour } from "@/components/SiteBehaviour";
import { LegalPage } from "@/components/layouts";
import { SiteHeader } from "@/components/site";

export const metadata: Metadata = {
  title: "Terms of use",
};

export default function Page() {
  return (
    <>
      <SiteHeader solid />
      <LegalPage
        draft="Updated · 30 Dec 2026"
        title="Terms of use"
        lead="The rules for using Nuluvium, in plain words."
        notice="Written in plain words, not by a lawyer. It is not legal advice."
        sections={[
          { title: "What Nuluvium is", text: <>Nuluvium is a privacy layer for stock tokens on Robinhood Chain. It routes your orders to existing public pools from fresh addresses, paid from a shielded USDG balance. It does not match buyers with sellers, it does not hold your stock tokens, it is not a broker or an exchange, and it gives no investment advice.</> },
          { title: "Who may use it", text: <>You may not use Nuluvium if you are a US person, or if you are in or a resident of the United States or its territories, the European Union, the United Kingdom, Canada, Switzerland, or a country on the stock token issuer&#39;s prohibited list (including Cuba, Iran, North Korea, Russia, Syria and Venezuela). The web app is closed to visitors from these places. The MCP server, the SDK and other agent tools run on your own machine and are not blocked by country: if you use them, checking that you are allowed to is your responsibility, and these terms apply in full.</> },
          { title: "Screening", text: <>A deposit can only be spent after it is approved. It is refused when the wallet that made it, or the wallet that sent it the USDG, is on the OFAC sanctions list, is blocked by the stock token issuer, or is on our own denylist. A refused deposit can only be taken back. We may refuse any deposit.</> },
          { title: "Your shielded balance", text: <>USDG you deposit sits in the shielded pool contract. The contracts are not audited and deposits are not capped on mainnet: deposit only what you can afford to lose. You can always take back the part of a deposit you have not spent, from the wallet that made it, without our help. Practice mode uses test tokens on the testnet; they have no value.</> },
          { title: "Your orders", text: <>An order is split into pieces sent within the window you choose. Each piece is a normal swap on a public pool and is final once it lands. Prices can move between pieces, and each swap pays the pool&#39;s own fee and any price impact. Cancelling stops only the pieces that have not gone out. Pieces are sent only while the app or the agent is running.</> },
          { title: "Your keys and your agents", text: <>Your Nuluvium keys and notes stay on your device or your agent&#39;s machine. We cannot see them and cannot recover them. Our services do receive your fresh addresses when they send your orders or read balances, as the <a className="text-link" href="/privacy">privacy page</a> explains. Keep your own backup: if you lose your recovery phrase, your agent&#39;s mnemonic or your login wallet, we cannot restore your balance. An agent that trades for you acts as you, and you are responsible for its orders.</> },
          { title: "Fees", text: <>Each piece pays a relayer fee in USDG, at least 0.10 USDG, shown before you route the order. The relayer pays the gas. There is no protocol fee on mainnet today. You never need the NLV token to use Nuluvium.</> },
          { title: "Your responsibilities", text: <>Use only funds that are lawfully yours. Do not use Nuluvium to get around sanctions or any law that applies to you. You are responsible for your own taxes.</> },
          { title: "Risks and limits", text: <>Stock tokens and USDG are issued by third parties that can pause, block or burn them. Robinhood runs the chain and can see every address. Smart contracts, relayers and the chain can fail or stop. You can lose money. Nuluvium is not affiliated with Robinhood.</> },
          { title: "No warranty", text: <>Nuluvium is provided as it is, without any warranty. To the extent the law allows, we are not liable for any loss from using it, including losses from bugs, failed or delayed pieces, price moves, or actions of the chain, the token issuers or other third parties.</> },
          { title: "Code and changes", text: <>The code is open source under the Apache-2.0 licence, which is separate from these terms. We may change these terms; the date at the top shows the latest version, and using Nuluvium after a change means you accept it. Questions: <a className="text-link" href="mailto:nuluvium.hq@gmail.com">nuluvium.hq@gmail.com</a>.</> },
        ]}
      />
      <SiteBehaviour />
    </>
  );
}
