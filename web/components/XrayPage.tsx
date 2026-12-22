// The Wallet X-ray page, shared by /x-ray and the links people share (/x-ray/f).
import { SiteBehaviour } from "@/components/SiteBehaviour";
import { SiteFooter, SiteHeader } from "@/components/site";
import { WalletXray } from "@/components/WalletXray";

export function XrayPage() {
  return (
    <>
      <SiteHeader />
      <main>
        <div className="wrap">
          <section className="library-hero">
            <div className="inner">
              <p className="mono">Wallet X-ray · Robinhood Chain</p>
              <h1>What does your wallet give away?</h1>
              <p className="lead">Paste your address and see what anyone can read from it: what you hold, what you bought, and when you are likely to buy again.</p>
            </div>
          </section>
          <WalletXray />
        </div>
      </main>
      <SiteFooter />
      <SiteBehaviour />
    </>
  );
}
