// Wallet X-ray: paste an address and see what anyone can read from it. The reading happens in
// read/route.ts; [grade]/page.tsx is the same page behind a shared result.
import type { Metadata } from "next";
import { XrayPage } from "@/components/XrayPage";

const image = { url: "/brand/x-ray/start.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "Wallet X-ray by Nuluvium: see what your wallet gives away" };

export const metadata: Metadata = {
  title: "Wallet X-ray",
  description: "Paste a Robinhood Chain address and see what anyone can read from it: holdings, trades, habits and where the money came from.",
  openGraph: { type: "website", siteName: "Nuluvium", locale: "en_US", url: "./", images: [image] },
  twitter: { card: "summary_large_image", site: "@NuluviumHQ", creator: "@NuluviumHQ", images: [image] },
};

export default function Page() {
  return <XrayPage />;
}
