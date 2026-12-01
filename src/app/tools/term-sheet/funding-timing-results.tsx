import type { ReactNode } from "react";
import type { FundingTimingResult, FundingMoneyValue, FundingTimingOfferResult } from "@/lib/tools/funding-timing";

const wholeDollars = new Intl.NumberFormat("en-US");
const percent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const grid = "grid min-w-0 grid-cols-2 gap-x-3 sm:grid-cols-[minmax(0,1.45fr)_repeat(2,minmax(0,1fr))]";

function dollars(cents: number) {
  // All inputs are safe integer cents; do not lose a cent converting large values into float dollars.
  const absolute = BigInt(Math.abs(cents));
  const hundred = BigInt(100);
  const fraction = absolute % hundred;
  return `${cents < 0 ? "-" : ""}$${wholeDollars.format(absolute / hundred)}${fraction ? "." + String(fraction).padStart(2, "0") : ""}`;
}

function money(value: FundingMoneyValue) {
  if (value.status === "known") return dollars(value.cents);
  return value.status === "invalid" ? "Not confirmed — check inputs" : "Not confirmed";
}

function difference(value: FundingMoneyValue, period: string) {
  if (value.status !== "known") return "Can’t compare yet";
  if (value.cents === 0) return `Same amount ${period}`;
  return `${value.cents > 0 ? "Other offer" : "T1F"} +${dollars(Math.abs(value.cents))} ${period}`;
}

function ColumnHeads() {
  return (
    <div role="row" className={`${grid} sr-only px-3 py-2 text-xs font-semibold text-[var(--text-muted)] sm:not-sr-only sm:grid`}>
      <span role="columnheader">Funding measure</span>
      <span role="columnheader">T1F</span>
      <span role="columnheader">Other offer</span>
    </div>
  );
}

function Metric({ title, values, prominent = false, notes }: {
  title: string; values: [string, string]; prominent?: boolean; notes?: [string, string];
}) {
  return (
    <div role="row" className={`${grid} gap-y-1.5 border-t border-[var(--border-subtle)] px-3 py-2.5 ${prominent ? "bg-[var(--surface-soft)]" : ""}`}>
      <span role="rowheader" className="col-span-2 self-center text-sm font-medium sm:col-span-1">{title}</span>
      {values.map((value, i) => (
        <span role="cell" key={i} className="min-w-0 self-center">
          <span aria-hidden="true" className="block text-xs text-[var(--text-muted)] sm:hidden">{i ? "Other offer" : "T1F"}</span>
          <span className={`block break-words tabular-nums [overflow-wrap:anywhere] ${prominent ? "text-lg font-semibold" : "text-sm font-medium"}`}>{value}</span>
          {notes?.[i] ? <span className="block text-xs text-[var(--text-muted)]">{notes[i]}</span> : null}
        </span>
      ))}
    </div>
  );
}

function ComparisonTable({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div role="table" aria-label={name} className="overflow-hidden rounded-lg border border-[var(--border-subtle)]">
      <ColumnHeads />
      {children}
    </div>
  );
}

export function FundingTimingResults({ result, cutoffLabel }: {
  result: FundingTimingResult; cutoffLabel: string | null;
}) {
  const { t1f, other, deltas } = result;
  const deadline = cutoffLabel ?? "cutoff";
  function earlyNote(status: typeof t1f.earlyRehabStatus) {
    if (status === "confirmed_none") return "Confirmed none";
    if (status === "zero_holdback") return "No financed holdback";
    return "";
  }
  function percentage(value: number | null) {
    return value === null ? "Not confirmed" : `${percent.format(value)}%`;
  }
  function missing(side: FundingTimingOfferResult) {
    if (side.byCutoff.status === "invalid") return side.byCutoff.message ?? "Check inputs below.";
    if (side.byCutoff.status === "known") return "";
    if (result.purchasePrice.status !== "known") return "Enter the shared purchase price.";
    if (!cutoffLabel) return "Complete the shared cutoff.";
    if (!side.closesByCutoff) return "Confirm closing by cutoff.";
    if (side.acquisition.status !== "known") return "Enter the acquisition proceeds.";
    return "Confirm rehab availability.";
  }
  return (
    <div className="space-y-2.5">
      <h3 className="text-sm font-semibold">Funds at closing and by day one</h3>
      <ComparisonTable name="Funding timing results">
        <Metric title="Acquisition proceeds at closing" values={[money(t1f.acquisition), money(other.acquisition)]} />
        <Metric title={`Rehab funds available by ${deadline}`} values={[money(t1f.earlyRehab), money(other.earlyRehab)]}
          notes={[earlyNote(t1f.earlyRehabStatus), earlyNote(other.earlyRehabStatus)]} />
        <Metric prominent title={`Total loan funds available by ${deadline}, before fees`} values={[money(t1f.byCutoff), money(other.byCutoff)]}
          notes={[missing(t1f), missing(other)]} />
        <Metric title="Purchase price not covered at closing, before fees" values={[money(t1f.purchaseGap), money(other.purchaseGap)]} />
      </ComparisonTable>
      <dl aria-label="Differences between offers" className="grid grid-cols-2 gap-3 rounded-lg bg-[var(--surface-soft)] px-3 py-2.5">
        {([
          ["At closing", difference(deltas.acquisition, "at closing")],
          ["By cutoff", difference(deltas.byCutoff, "by cutoff")],
        ] as const).map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-[var(--text-muted)]">{label} · difference</dt>
            <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <details>
        <summary className="cursor-pointer rounded text-sm font-medium text-[var(--brand)] focus-visible:outline-2">More funding details</summary>
        <div className="mt-2">
          <ComparisonTable name="Additional funding details">
            <Metric title="Remaining rehab holdback after cutoff" values={[money(t1f.remainingHoldback), money(other.remainingHoldback)]} />
            <Metric title="Total loan commitment" values={[money(t1f.totalCommitment), money(other.totalCommitment)]}
              notes={[t1f.totalCommitment, other.totalCommitment].map((v) => v.status === "invalid" ? v.message ?? "Check inputs below." : "") as [string, string]} />
            <Metric title="Acquisition proceeds as % of purchase price" values={[percentage(t1f.acquisitionPercent), percentage(other.acquisitionPercent)]} />
            <Metric title="Funding available ÷ purchase price (includes rehab funds)" values={[percentage(t1f.byCutoffPercent), percentage(other.byCutoffPercent)]} />
          </ComparisonTable>
        </div>
      </details>
    </div>
  );
}
