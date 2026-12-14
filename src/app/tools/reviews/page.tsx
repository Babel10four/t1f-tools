import type { Metadata } from "next";
import Link from "next/link";
import { renderReport } from "./document";
import { loadLibrary, type ReviewQuery } from "./library";
import { PrintReview } from "./print-review";
import "./reviews.css";

export const metadata: Metadata = {
  title: "Rep Reviews",
  robots: { index: false, follow: false },
};

const monthFormat = new Intl.DateTimeFormat("en-US", {
  month: "long", year: "numeric", timeZone: "UTC",
});

function monthTitle(month: string) {
  return monthFormat.format(new Date(month + "-01T00:00:00Z"));
}

function href(month: string, view?: string | null) {
  return "/tools/reviews?month=" + month + (view ? "&view=" + encodeURIComponent(view) : "");
}

export default async function RepReviewsPage({ searchParams }: { searchParams: Promise<ReviewQuery> }) {
  const library = await loadLibrary(await searchParams);
  if (!library) {
    return (
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-chrome)] p-6">
        <h1 className="text-xl font-semibold">Rep Monthly Reviews</h1>
        <p className="mt-2">Reviews are unavailable in this workspace. Try again later on T1F.tools.</p>
      </section>
    );
  }
  const { current, months, view, selected, roster } = library;
  const isManager = view === "manager";
  const Heading = selected ? "p" : "h1";
  return (
    <div className="review-library">
      <div className="mb-5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Heading className="text-2xl font-semibold tracking-tight">Rep Monthly Reviews</Heading>
          <nav aria-label="Review month" className="review-months">
            {months.map(month => (
              <Link prefetch={false} key={month} href={href(month, view)}
                aria-current={current === month ? "true" : undefined}>
                {monthTitle(month)}
              </Link>
            ))}
          </nav>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)]">
          <nav className="review-views" aria-label="Review view">
            <Link prefetch={false} href={href(current)} aria-current={!isManager ? "page" : undefined}>
              Rep reviews
            </Link>
            <Link prefetch={false} href={href(current, "manager")} aria-current={isManager ? "page" : undefined}>
              Manager overview
            </Link>
          </nav>
          {selected && <div className="pb-2"><PrintReview /></div>}
        </div>
      </div>

      {selected ? (
        <>
          {!isManager && (
            <nav aria-label="Switch rep" className="review-people mb-5 print:hidden">
              {roster.map(({ slug, label }) => (
                <Link prefetch={false} key={slug} href={href(current, slug)}
                  aria-current={slug === view ? "page" : undefined}>{label}</Link>
              ))}
            </nav>
          )}
          <article className="monthly-report" aria-label={selected.label + " · " + monthTitle(current)}>
            {renderReport(selected.content)}
          </article>
        </>
      ) : !months.includes(current) ? (
        <p>No reviews are available for this month. <Link className="underline" href="/tools/reviews">Open the latest month</Link></p>
      ) : (
        <>
          {view && <p role="status" className="mb-4">That review isn’t available for {monthTitle(current)}. Choose a review below.</p>}
          <h2 className="text-xl font-semibold tracking-tight">{monthTitle(current)}</h2>
          <p className="mt-1 mb-5 text-sm text-[var(--text-muted)]">
            Choose a rep to see their results, coaching focus and next steps.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {roster.map(({ slug, label }) => (
              <Link key={slug} prefetch={false} href={href(current, slug)}
                className="group flex items-center gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-chrome)] p-5 shadow-sm transition-colors hover:border-[var(--brand)]">
                <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-[var(--brand-muted)] text-lg font-semibold text-[var(--brand)]">
                  {label[0]}
                </span>
                <span className="font-semibold">{label}</span>
                <span aria-hidden="true" className="ml-auto text-xl text-[var(--brand)]">→</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
