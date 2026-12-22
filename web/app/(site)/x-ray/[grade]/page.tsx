// Where a shared X-ray result lands: /x-ray/f and so on. The link names a grade, never a wallet.
import type { Metadata } from "next";
import { XrayPage } from "@/components/XrayPage";
import { GRADES, type Grade } from "@/lib/xray";

type Props = { params: Promise<{ grade: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(GRADES).map((grade) => ({ grade: grade.toLowerCase() }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const grade = (await params).grade.toUpperCase() as Grade;
  const title = `Readability ${grade}: ${GRADES[grade].title.toLowerCase()} · Wallet X-ray`;
  const image = { url: `/brand/x-ray/${grade.toLowerCase()}.jpg`, width: 1200, height: 630, type: "image/jpeg", alt: `Wallet X-ray by Nuluvium. Readability grade ${grade}: ${GRADES[grade].title}` };
  return {
    title,
    description: "Paste a Robinhood Chain address and see what anyone can read from it.",
    openGraph: { type: "website", siteName: "Nuluvium", locale: "en_US", url: "./", images: [image] },
    twitter: { card: "summary_large_image", site: "@NuluviumHQ", creator: "@NuluviumHQ", images: [image] },
  };
}

export default function Page() {
  return <XrayPage />;
}
