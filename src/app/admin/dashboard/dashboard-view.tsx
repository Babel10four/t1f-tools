import Link from "next/link";
import {
  DASHBOARD_WINDOW_PRESETS,
  type DashboardKpis,
} from "@/lib/analytics/dashboard";
import { DashboardUsageCharts } from "./dashboard-usage-charts";

type Props = {
  kpis: DashboardKpis;
};

function ActivityLogTable({ events }: { events: DashboardKpis["recentEvents"] }) {
  if (events.length === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        No events in this window.
      </p>
    );
  }
  return (
    <div
      className="max-h-[28rem] overflow-auto rounded-md border border-zinc-100 dark:border-zinc-800"
      data-testid="admin-activity-log"
    >
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="sticky top-0 bg-zinc-50 text-xs dark:bg-zinc-900">
          <tr>
            <th className="px-2 py-1.5 font-medium text-zinc-600 dark:text-zinc-300">
              Time (UTC)
            </th>
            <th className="px-2 py-1.5 font-medium text-zinc-600 dark:text-zinc-300">
              event_type
            </th>
            <th className="px-2 py-1.5 font-medium text-zinc-600 dark:text-zinc-300">
              tool_key
            </th>
            <th className="px-2 py-1.5 font-medium text-zinc-600 dark:text-zinc-300">
              route
            </th>
            <th className="px-2 py-1.5 font-medium text-zinc-600 dark:text-zinc-300">
              role
            </th>
            <th className="px-2 py-1.5 font-medium text-zinc-600 dark:text-zinc-300">
              status
            </th>
            <th className="px-2 py-1.5 font-medium text-zinc-600 dark:text-zinc-300">
              metadata
            </th>
          </tr>
        </thead>
        <tbody>
          {events.map((row) => (
            <tr
              key={row.id}
              className="border-t border-zinc-100 dark:border-zinc-800"
            >
              <td className="whitespace-nowrap px-2 py-1.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                {row.createdAtIso.slice(0, 19).replace("T", " ")}
              </td>
              <td className="px-2 py-1.5 font-mono text-[11px] text-zinc-800 dark:text-zinc-200">
                {row.eventType}
              </td>
              <td className="px-2 py-1.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                {row.toolKey ?? "—"}
              </td>
              <td className="px-2 py-1.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                {row.route}
              </td>
              <td className="px-2 py-1.5 text-zinc-600 dark:text-zinc-400">{row.role}</td>
              <td className="px-2 py-1.5 text-zinc-600 dark:text-zinc-400">{row.status}</td>
              <td className="max-w-[min(28rem,40vw)] break-words px-2 py-1.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                {row.metadataPreview || "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AddressTable({
  title,
  rows,
  emptyHint,
  testId,
}: {
  title: string;
  rows: DashboardKpis["termSheetCollateralAddresses"];
  emptyHint: string;
  testId: string;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/40">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        {title}
      </h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">{emptyHint}</p>
      ) : (
        <div
          className="mt-2 max-h-72 overflow-y-auto rounded-md border border-zinc-100 dark:border-zinc-800"
          data-testid={testId}
        >
          <table className="w-full min-w-[200px] text-left text-sm">
            <thead className="sticky top-0 bg-zinc-50 text-xs dark:bg-zinc-900">
              <tr>
                <th className="px-2 py-1.5 font-medium text-zinc-600 dark:text-zinc-300">
                  Time (UTC)
                </th>
                <th className="px-2 py-1.5 font-medium text-zinc-600 dark:text-zinc-300">
                  Address
                </th>
                <th className="px-2 py-1.5 font-medium text-zinc-600 dark:text-zinc-300">
                  Role
                </th>
                <th className="px-2 py-1.5 font-medium text-zinc-600 dark:text-zinc-300">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr
                  key={`${row.createdAtIso}-${i}-${row.address.slice(0, 24)}`}
                  className="border-t border-zinc-100 dark:border-zinc-800"
                >
                  <td className="px-2 py-1.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                    {row.createdAtIso.slice(0, 19).replace("T", " ")}
                  </td>
                  <td className="px-2 py-1.5 text-zinc-900 dark:text-zinc-100">
                    {row.address}
                  </td>
                  <td className="px-2 py-1.5 text-zinc-600 dark:text-zinc-400">{row.role}</td>
                  <td className="px-2 py-1.5 text-zinc-600 dark:text-zinc-400">{row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: number | string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/40">
      <div className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
        {value}
      </div>
      {hint ? (
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{hint}</p>
      ) : null}
    </div>
  );
}

function SalesEngagement({ sales }: { sales: DashboardKpis["sales"] }) {
  return (
    <section aria-labelledby="sales-tool-engagement">
      <h2 id="sales-tool-engagement" className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
        Sales Tool Engagement
      </h2>
      <p className="mb-3 mt-1 text-xs text-zinc-600 dark:text-zinc-300">
        Rep workspace activity in the Term Sheet Creator. These are interactions, not
        unique deals, individual reps or verified borrower objections. Admin activity is excluded.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard label="Scenarios compared" value={sales.compared} hint="Two T1F options compared side by side" />
        <KpiCard label="Option B selected" value={sales.selected} />
        <KpiCard label="Exports after comparison" value={sales.exported} hint="PDF downloads and copied terms" />
        <KpiCard label="Objections explored" value={sales.concerns} />
        <KpiCard
          label="Objection-to-action rate"
          value={sales.rate === null ? "—" : sales.rate + "%"}
          hint={sales.actions + " next steps clicked ÷ " + sales.concerns + " objections selected in this window"}
        />
        <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/40">
          <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Most selected objections
          </h3>
          {!sales.concerns ? (
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">No objections selected.</p>
          ) : (
            <ol className="mt-2 space-y-1 text-sm">
              {sales.topics.filter((topic) => topic.selections > 0).map((topic) => (
                <li className="flex justify-between gap-2" key={topic.label}>
                  <span>{topic.label}</span>
                  <span className="font-medium tabular-nums">{topic.selections}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
      <h3 className="mt-5 text-sm font-medium text-zinc-800 dark:text-zinc-200">Quote follow-through</h3>
      <p className="mb-3 mt-1 text-xs text-zinc-600 dark:text-zinc-300">
        Copies show preparation, not emails sent, CRM saves or conversions. Quotes and copies can fall in different reporting windows.
      </p>
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:col-span-2">
          <KpiCard label="Follow-up emails copied" value={sales.followUps} hint="Message copies, including repeats. Subjects excluded." />
          <KpiCard
            label="Quote-to-follow-up activity"
            value={sales.followUpRate === null ? "—" : sales.followUpRate + "%"}
            hint={`First message copies: ${sales.firstCopies} · Original quotes: ${sales.quoted}`}
          />
          <KpiCard label="Competitor comparisons completed" value={sales.competitor} hint="Reviewed comparisons using the current T1F quote." />
          <KpiCard label="CRM notes copied" value={sales.crm} />
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/40">
          <h4 className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Copies by follow-up type
          </h4>
          {!sales.followUps ? (
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">No follow-up messages copied.</p>
          ) : (
            <ol className="mt-2 space-y-1 text-sm">
              {sales.objectives.map(({ label, copies }) => (
                <li className="flex justify-between gap-2" key={label}>
                  <span>{label}</span>
                  <span className="font-medium tabular-nums">{copies}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}

function BorrowerConversion({ conversion }: { conversion: DashboardKpis["conversion"] }) {
  const copies = {
    "Borrower emails": conversion.emails,
    "CRM notes": conversion.notes,
    "Follow-up tasks": conversion.tasks,
    "Internal requests": conversion.requests,
  };
  return (
    <section aria-labelledby="borrower-conversion">
      <h2 id="borrower-conversion" className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
        Borrower Conversion
      </h2>
      <p className="mb-3 mt-1 text-xs text-zinc-600 dark:text-zinc-300">
        Rep activity in No Deal Yet and Smart Next Steps. Counts include repeat actions, not admin tests.
        They don’t measure unique borrowers, emails sent, tasks created or applications submitted.
      </p>
      <div className="grid gap-3 lg:grid-cols-3">
        <KpiCard label="No Deal Yet uses" value={conversion.uses} hint="First topic selected in each conversation." />
        <KpiCard label="Dated follow-ups prepared" value={conversion.prepared} hint="Drafts prepared with a follow-up date." />
        <KpiCard label="Application invitations copied" value={conversion.invitations} hint="Borrower email copies for Ready to apply." />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/40">
          <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Most selected topics
          </h3>
          {conversion.topics.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">No topics selected.</p>
          ) : (
            <ol className="mt-2 space-y-1 text-sm">
              {conversion.topics.map(({ label, selections }) => (
                <li className="flex justify-between gap-2" key={label}>
                  <span>{label}</span>
                  <span className="font-medium tabular-nums">{selections}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/40">
          <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Smart Next Steps copies
          </h3>
          <dl className="mt-2 space-y-1 text-sm">
            {Object.entries(copies).map(([label, count]) => (
              <div key={label} className="flex justify-between gap-2">
                <dt>{label}</dt>
                <dd className="font-medium tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function ApplicationReadiness({ readiness }: { readiness: DashboardKpis["readiness"] }) {
  return (
    <section aria-labelledby="application-readiness">
      <h2 id="application-readiness" className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
        Application Readiness
      </h2>
      <p className="mb-3 mt-1 text-xs text-zinc-600 dark:text-zinc-300">
        Rep activity in the Borrower Submission Assistant. Counts include repeat checks and copies, not admin tests.
        They don’t measure unique files, emails sent, submissions or approvals.
      </p>
      <div className="grid gap-3 lg:grid-cols-3">
        <KpiCard label="Submission checks performed" value={readiness.checks} />
        <KpiCard label="Flagged for internal review" value={readiness.flagged}
          hint="Checks with an internal question, with or without missing documents." />
        <KpiCard label="Checks with no outstanding items" value={readiness.clean}
          hint="No missing documents or internal questions reported." />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/40">
          <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Most frequently missing documents
          </h3>
          {readiness.documents.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">No documents marked missing.</p>
          ) : (
            <ol className="mt-2 space-y-1 text-sm">
              {readiness.documents.map(({ label, checks }) => (
                <li className="flex justify-between gap-2" key={label}>
                  <span>{label}</span>
                  <span className="font-medium tabular-nums">{checks}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/40">
          <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Follow-up and handoff
          </h3>
          <dl className="mt-2 space-y-1 text-sm">
            <div className="flex justify-between gap-2">
              <dt>Missing-item emails copied</dt>
              <dd className="font-medium tabular-nums">{readiness.emails}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Loan expert handoffs copied</dt>
              <dd className="font-medium tabular-nums">{readiness.handoffs}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

export function AdminDashboardView({ kpis }: Props) {
  const { totals, dbAvailable } = kpis;
  if (!dbAvailable) {
    return (
      <div className="flex flex-col gap-4" data-testid="admin-dashboard">
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Dashboard
        </h1>
        <div
          className="text-sm text-amber-900 dark:text-amber-100"
          data-testid="admin-dashboard-db-unavailable"
        >
          <p>
            Postgres is not connected — the <code className="rounded bg-amber-100 px-1 text-xs dark:bg-amber-950/60">DATABASE_URL</code>{" "}
            environment variable is missing or invalid on this deployment. The admin
            dashboard, rule configuration, and document library all need the same
            database.
          </p>
          <p className="mt-2">
            On <strong>Vercel</strong>: Project → Settings → Environment Variables → add{" "}
            <code className="rounded bg-amber-100 px-1 text-xs dark:bg-amber-950/60">DATABASE_URL</code>{" "}
            (e.g. from Neon or Supabase) for Production, redeploy, then run migrations (
            <code className="rounded bg-amber-100 px-1 text-xs dark:bg-amber-950/60">npm run db:push</code>{" "}
            locally against that URL, or apply <code className="rounded bg-amber-100 px-1 text-xs dark:bg-amber-950/60">drizzle/*.sql</code>{" "}
            in order, including <code className="rounded bg-amber-100 px-1 text-xs dark:bg-amber-950/60">0003_events.sql</code>{" "}
            for analytics events).
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6" data-testid="admin-dashboard">
      <div>
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Dashboard
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Shared-password sessions — no named users. Counts and address lists use UTC
          timestamps from the <code className="rounded bg-zinc-100 px-1 text-xs dark:bg-zinc-800">events</code> table. See README if analytics writes fail silently.
        </p>
      </div>

      <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/40">
        <h2 className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Reporting window
        </h2>
        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
          Current view: <strong>{kpis.windowDays}</strong> calendar days rolling from now
          (UTC).
        </p>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Presets approximate days / weeks / months. All charts below use the same window.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {DASHBOARD_WINDOW_PRESETS.map((d) => {
            const active = kpis.windowDays === d;
            const label =
              d === 7
                ? "7 days"
                : d === 30
                  ? "30 days (~1 mo)"
                  : d === 90
                    ? "90 days (~3 mo)"
                    : "180 days (~6 mo)";
            return (
              <Link
                key={d}
                href={`/admin/dashboard?window=${d}`}
                className={`rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "border-[var(--brand)] bg-[var(--brand-muted)] text-[var(--brand)]"
                    : "border-zinc-300 bg-zinc-50 text-zinc-800 hover:bg-zinc-100 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-900"
                }`}
                aria-current={active ? "true" : undefined}
              >
                {label}
              </Link>
            );
          })}
        </div>
      </section>

      <SalesEngagement sales={kpis.sales} />
      <BorrowerConversion conversion={kpis.conversion} />
      <ApplicationReadiness readiness={kpis.readiness} />

      <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/40">
        <h2 className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Utilization charts
        </h2>
        <p className="mb-4 mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Sales Tool Engagement, Borrower Conversion and Application Readiness events are excluded from these charts and the activity log.
          The bar chart totals other events; the stacked chart
          shows the dominant <code className="font-mono text-[11px]">event_type</code>{" "}
          values per UTC day.
        </p>
        <DashboardUsageCharts
          toolUsageByDay={kpis.toolUsageByDay}
          stackedUsageByDay={kpis.stackedUsageByDay}
          chartStackKeys={kpis.chartStackKeys}
        />
      </section>

      <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/40">
        <h2 className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Activity log
        </h2>
        <p className="mb-3 mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Newest first (up to 200 rows in the selected window). Metadata is truncated for
          display.
        </p>
        <ActivityLogTable events={kpis.recentEvents} />
      </section>

      <section>
        <h2 className="mb-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Deal Sheet &amp; cash-to-close usage
        </h2>
        <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">
          Successful runs in the selected window. Property addresses appear when users
          enter the optional &quot;Subject property address&quot; field on the Term Sheet or
          Cash to Close tools (logged on the server).
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <KpiCard
            label="Term Sheet (Deal Sheet) builder runs"
            value={totals.termSheetPreviewRuns}
            hint="deal_analyze_run + tool_key term_sheet — preview / HTML path"
          />
          <KpiCard
            label="Cash-to-close estimator runs"
            value={totals.cashToCloseRuns}
            hint="cash_to_close_run + tool_key cash_to_close_estimator (legacy cash_to_close counted)"
          />
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Logged property addresses
        </h2>
        <div className="grid gap-6 lg:grid-cols-2">
          <AddressTable
            title="Term Sheet builder (collateral address)"
            rows={kpis.termSheetCollateralAddresses}
            emptyHint="No successful term-sheet runs with a logged address in this window."
            testId="admin-address-term-sheet"
          />
          <AddressTable
            title="Cash-to-close (collateral address)"
            rows={kpis.cashToCloseCollateralAddresses}
            emptyHint="No cash-to-close events with a logged address in this window."
            testId="admin-address-cash-to-close"
          />
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Tool &amp; API activity
        </h2>
        <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">
          Analyze-backed tools are counted as <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[11px] dark:bg-zinc-800">deal_analyze_run</code>{" "}
          (or <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[11px] dark:bg-zinc-800">pricing_check_run</code> /{" "}
          <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[11px] dark:bg-zinc-800">cash_to_close_run</code>) plus a specific{" "}
          <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[11px] dark:bg-zinc-800">tool_key</code> — not as one combined “all analyze” total.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <KpiCard
            label="Successful logins"
            value={totals.sessionLogins}
            hint="session_login + success (shared-password auth)"
          />
          <KpiCard
            label="Deal Structuring Copilot runs"
            value={totals.loanStructuringAssistantRuns}
            hint="deal_analyze_run + tool_key loan_structuring_assistant"
          />
          <KpiCard
            label="Deal Analyzer runs"
            value={totals.dealAnalyzerRuns}
            hint="deal_analyze_run + tool_key deal_analyzer"
          />
          <KpiCard
            label="Pricing checks"
            value={totals.pricingCheckRuns}
            hint="pricing_check_run + tool_key pricing_calculator"
          />
          <KpiCard label="Credit copilot" value={totals.creditCopilotQuestions} />
          <KpiCard
            label="Term sheet terms API events (reserved)"
            value={totals.termSheetTermsApiEvents}
            hint="term_sheet_generated — POST /api/deal/terms; not the preview KPI"
          />
          <KpiCard
            label="Property analyze API"
            value={totals.propertyAnalyzeRuns}
            hint="property_analyze_run"
          />
          <KpiCard
            label="Property valuation API"
            value={totals.propertyValuationRuns}
            hint="property_valuation_run"
          />
          <KpiCard
            label="Market intel API"
            value={totals.intelMarketRuns}
            hint="intel_market_run"
          />
          <KpiCard
            label="Borrower intel API"
            value={totals.intelBorrowerRuns}
            hint="intel_borrower_run"
          />
          <KpiCard
            label="Prospect intel API"
            value={totals.intelProspectRuns}
            hint="intel_prospect_run"
          />
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Admin &amp; config
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <KpiCard label="Document uploads" value={totals.documentUploads} />
          <KpiCard label="Document publishes" value={totals.documentPublishes} />
          <KpiCard label="Rule set updates" value={totals.ruleSetUpdates} />
          <KpiCard
            label="Errors (window)"
            value={kpis.errorsInWindow}
            hint="status=error in events"
          />
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Published policy / config (CONTENT-001 / CONFIG-001)
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <KpiCard
            label="Published documents"
            value={kpis.publishedDocumentCount}
          />
          <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/40">
            <div className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Published rule sets
            </div>
            {kpis.publishedRuleSets.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-500">None</p>
            ) : (
              <ul
                className="mt-2 max-h-40 list-inside list-disc overflow-y-auto text-sm text-zinc-800 dark:text-zinc-200"
                data-testid="published-rule-sets-list"
              >
                {kpis.publishedRuleSets.map((r) => (
                  <li key={`${r.ruleType}-${r.versionLabel}`}>
                    <span className="font-mono text-xs">{r.ruleType}</span> —{" "}
                    {r.versionLabel}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Tool usage by day (UTC)
        </h2>
        <div
          className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-700"
          data-testid="tool-usage-by-day"
        >
          <table className="w-full min-w-[240px] text-left text-sm">
            <thead className="bg-zinc-50 dark:bg-zinc-900/80">
              <tr>
                <th className="px-3 py-2 font-medium text-zinc-700 dark:text-zinc-300">
                  Day
                </th>
                <th className="px-3 py-2 font-medium text-zinc-700 dark:text-zinc-300">
                  Events
                </th>
              </tr>
            </thead>
            <tbody>
              {kpis.toolUsageByDay.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-3 py-3 text-zinc-500">
                    No events in window
                  </td>
                </tr>
              ) : (
                kpis.toolUsageByDay.map((row) => (
                  <tr
                    key={row.day}
                    className="border-t border-zinc-100 dark:border-zinc-800"
                  >
                    <td className="px-3 py-2 font-mono text-xs">{row.day}</td>
                    <td className="px-3 py-2 tabular-nums">{row.count}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Events by tool_key
        </h2>
        <div
          className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-700"
          data-testid="tool-usage-by-tool"
        >
          <table className="w-full min-w-[240px] text-left text-sm">
            <thead className="bg-zinc-50 dark:bg-zinc-900/80">
              <tr>
                <th className="px-3 py-2 font-medium text-zinc-700 dark:text-zinc-300">
                  tool_key
                </th>
                <th className="px-3 py-2 font-medium text-zinc-700 dark:text-zinc-300">
                  Events
                </th>
              </tr>
            </thead>
            <tbody>
              {kpis.toolUsageByToolKey.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-3 py-3 text-zinc-500">
                    No keyed events
                  </td>
                </tr>
              ) : (
                kpis.toolUsageByToolKey.map((row) => (
                  <tr
                    key={String(row.toolKey)}
                    className="border-t border-zinc-100 dark:border-zinc-800"
                  >
                    <td className="px-3 py-2 font-mono text-xs">
                      {row.toolKey ?? "—"}
                    </td>
                    <td className="px-3 py-2 tabular-nums">{row.count}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
