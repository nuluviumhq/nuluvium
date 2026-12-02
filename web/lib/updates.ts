// Posts on /updates, newest first. Each post is its own page under app/(site)/updates/<slug>.
// Figures in posts are real and dated; keep them as they were on the post's date.

export interface UpdatePost {
  slug: string;
  title: string;
  /** ISO date, shown as e.g. "2 Dec 2026". */
  date: string;
  tag: "Launch" | "Recap";
  summary: string;
}

export const UPDATES: UpdatePost[] = [
  {
    slug: "live-on-mainnet",
    title: "Nuluvium is live on mainnet",
    date: "2026-12-02",
    tag: "Launch",
    summary: "21 stock tokens, two relayers, real USDG. What is live, what we fixed on the way, and what to know before you deposit.",
  },
  {
    slug: "testnet-recap",
    title: "What testnet showed us",
    date: "2026-12-02",
    tag: "Recap",
    summary: "30 deposits, 11 wallets approved, 74 pieces bought and 13 sold. What held up, and what changed.",
  },
];

export const formatPostDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const postBySlug = (slug: string) => UPDATES.find((post) => post.slug === slug)!;
