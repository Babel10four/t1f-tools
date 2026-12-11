import { parseDelayedDollars, type DelayedFields, type DelayedKey } from "./delayed-purchase-entry";
import { normalizeDollars } from "./refinance-entry";

const wholeDollars = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** Format only a valid entry. Preserve entered cents and never repair invalid text. */
export function groupedDelayedDollars(raw: string): string | undefined {
  if (parseDelayedDollars(raw) === undefined) return undefined;
  const [whole, fraction] = normalizeDollars(raw).trim().split(".");
  return wholeDollars.format(Number(whole)) + (fraction ? "." + fraction : "");
}

function readAmount(raw: string, blank = "Not entered") {
  if (!raw.trim()) return blank;
  const grouped = groupedDelayedDollars(raw);
  return grouped === undefined ? "Check amount" : "$" + grouped;
}

function Entry({ label, field, value, note }: { label: string; field: DelayedKey; value: string; note?: string }) {
  return <div className="min-w-0">
    <dt><a className="text-sm text-[var(--brand)] underline underline-offset-2" href={"#delayed-" + field}>{label}</a></dt>
    <dd className="break-words font-semibold tabular-nums">{value}
      {note && <span className="block text-xs font-normal text-[var(--text-muted)]">{note}</span>}
    </dd>
  </div>;
}

export function DelayedPurchaseAmountCheck({ fields }: { fields: DelayedFields }) {
  const complete = fields.rehabPlan === "complete";
  const fundingNote = fields.rehabPlan === "financed" ? "T1F financing requested"
    : fields.rehabPlan === "self-funded" ? "Borrower-funded; not loan funds"
    : complete ? undefined : "Funding source not selected";
  return <section aria-labelledby="delayed-check-title" className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-soft)] p-4 print:hidden">
    <h3 id="delayed-check-title" className="font-semibold">Check your entries</h3>
    <p className="mt-1 text-sm text-[var(--text-muted)]">These are your inputs, not loan proceeds. Select a label to edit.</p>
    <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
      <Entry label="Original purchase price" field="purchasePrice" value={readAmount(fields.purchasePrice)} />
      <Entry label="Existing loan payoff" field="payoff" value={readAmount(fields.payoff)} />
      <Entry label="Rehab already paid" field="paidImprovements" value={readAmount(fields.paidImprovements)} />
      <Entry label="Remaining rehab" field={complete || !fields.rehabPlan ? "rehabPlan" : "remainingRehabCost"}
        value={complete ? "No remaining work" : readAmount(fields.remainingRehabCost)} note={fundingNote} />
      <Entry label="Requested total loan" field="requested" value={readAmount(fields.requested, "Size when generated")} />
    </dl>
  </section>;
}
