import type { Metadata } from "next";
import { connection } from "next/server";
import { buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "KPI Command",
  description: "Open the existing sales performance dashboard.",
};

// Read only from trusted server configuration. Accept a published Site root,
// never a per-rep URL, an owner/preview path, or a link containing credentials.
function reportingUrl(): string | null {
  const url = process.env.T1F_KPI_DASHBOARD_URL?.trim();
  return url && /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.chatgpt\.site\/?$/.test(url)
    ? url
    : null;
}

export default async function KpiCommandPage() {
  await connection();
  const url = reportingUrl();
  return (
    <Card className="max-w-2xl p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--brand)]">Rep performance</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--text-primary)]">KPI Command</h1>
      <p className="mt-3 text-base leading-7 text-[var(--text-muted)]">
        Compare sales activity and results across reporting periods. Choose dates and see source coverage in the original dashboard.
      </p>
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClassName("primary", "md", "mt-6")}>
          Open dashboard <span className="sr-only">(opens in a new tab)</span><span aria-hidden>↗</span>
        </a>
      ) : (
        <p className="mt-6 text-sm text-[var(--text-muted)]">
          The dashboard link is not available in this workspace yet. You can still use your existing dashboard bookmark.
        </p>
      )}
    </Card>
  );
}
