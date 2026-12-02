// /updates: the list of posts and the layout of one post (mock-mainnet.html, approved 2026-12-02).
// Built on the docs page frame (.docs, .doc) so it reads like the rest of the site.

import Link from "next/link";
import type { ReactNode } from "react";
import { MetaStrip } from "@/components/layouts";
import { UPDATES, formatPostDate, type UpdatePost } from "@/lib/updates";

export function UpdatesList() {
  return (
    <div className="wrap updates">
      <main className="doc">
        <p className="mono">Nuluvium · Updates</p>
        <h1 className="display">Updates</h1>
        <p className="lead">What changed, with real figures and their date. Newest first.</p>
        <ul className="update-list">
          {UPDATES.map((post) => (
            <li key={post.slug}>
              <time className="mono" dateTime={post.date}>{formatPostDate(post.date)}</time>
              <div>
                <Link href={`/updates/${post.slug}`}>{post.title}</Link>
                <p>{post.summary}</p>
              </div>
              <span className="mono update-tag">{post.tag}</span>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

/** One post: a heading, a lead and free-form body (figures, sections, lists). */
export function UpdatePage({ post, lead, children }: { post: UpdatePost; lead: string; children: ReactNode }) {
  return (
    <div className="wrap updates">
      <main className="doc update-post">
        <p className="mono"><Link className="text-link" href="/updates">Updates</Link> · {post.tag}</p>
        <h1 className="display">{post.title}</h1>
        <p className="lead">{lead}</p>
        <MetaStrip items={[formatPostDate(post.date), post.tag]} />
        {children}
        <p className="doc-links"><Link className="text-link" href="/updates">All updates</Link> · <Link className="text-link" href="/app">Go to app</Link></p>
      </main>
    </div>
  );
}

/** A row of dated figures. */
export function PostFigures({ items }: { items: Array<[label: string, value: string]> }) {
  return (
    <dl className="post-figs">
      {items.map(([label, value]) => (
        <div key={label}><dt className="mono">{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
}

export function PostSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  );
}
