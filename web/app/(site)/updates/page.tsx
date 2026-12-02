import type { Metadata } from "next";
import { SiteBehaviour } from "@/components/SiteBehaviour";
import { SiteHeader } from "@/components/site";
import { UpdatesList } from "@/components/updates";

export const metadata: Metadata = {
  title: "Updates",
  description: "What changed at Nuluvium, with real figures and their date.",
};

export default function Page() {
  return (
    <>
      <SiteHeader current="updates" solid />
      <UpdatesList />
      <SiteBehaviour />
    </>
  );
}
