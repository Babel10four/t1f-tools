import type { LoanAssistantFields } from "../loan-structuring-assistant/build-deal-analyze-request";
import { purchaseRequestedLoanSuggestedString, type PurchaseSuggestionPolicy } from "../loan-structuring-assistant/requested-loan-suggest";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2,
});

// Purchase inputs are plain numbers on the wire. Don't make an entry such as
// "$50,000" appear usable here when the existing purchase form won't submit it.
function cents(raw: string, allowZero = false): number | null {
  const value = raw.trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const amount = Number((whole || "0") + fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && (allowZero || amount > 0) ? amount : null;
}

function Row({ label, target, value }: { label: string; target: string; value: number | string }) {
  return <div className="min-w-0">
    <dt><a className="text-sm text-[var(--brand)] underline underline-offset-2" href={"#" + target}>{label}</a></dt>
    <dd className="font-semibold tabular-nums">{typeof value === "number" ? usd.format(value / 100) : value}</dd>
  </div>;
}

export function PurchaseAmountCheck({ fields, calculator, hasPreview }: {
  fields: LoanAssistantFields;
  calculator?: PurchaseSuggestionPolicy;
  hasPreview: boolean;
}) {
  const price = cents(fields.purchasePrice);
  const reserve = cents(fields.rehabBudget, true);
  const request = cents(fields.requestedLoanAmount);
  // Consult the form's existing suggestion only to avoid presenting an
  // unsupported split. Never use it as a replacement request or a quote.
  const suggestion = purchaseRequestedLoanSuggestedString(fields, calculator);
  const suggested = suggestion === null ? null : cents(suggestion);
  const split = request !== null && reserve !== null ? request - reserve : null;
  const checkedSplit = price !== null && split !== null && split >= 0 && split <= price
    && request !== null && suggested !== null && request <= suggested ? split : null;
  const pending = hasPreview ? "See generated term sheet" : "Calculated when you generate";
  let note: string | null = null;
  if (price === null) note = "Enter a positive purchase price to check the split.";
  else if (reserve === null) note = "Enter the rehab budget to check the split.";
  else if (fields.requestedLoanAmount.trim() && request === null) note = "Check the requested loan amount.";
  else if (split !== null && split < 0) note = "The requested loan is less than the rehab budget. Check both entries.";
  else if (split !== null && split > price) note = "The requested funds toward the purchase exceed the purchase price. Check the request and rehab budget.";
  else if (request !== null && suggested !== null && request > suggested) note = "The request is above the form’s suggested loan amount. Use the generated term sheet for the funding split.";
  return <section aria-labelledby="purchase-check-title" className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-soft)] p-4 print:hidden">
    <h2 id="purchase-check-title" className="font-semibold">Check the purchase amounts</h2>
    <p className="mt-1 text-sm text-[var(--text-muted)]">This is the borrower’s request, not a quote. Future rehab draws are included in the total, not paid at closing. Select a label to edit.</p>
    <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
      <Row label="Requested toward the purchase at closing" target="purchase-requested" value={checkedSplit ?? pending} />
      <Row label="Requested reserve for future rehab draws" target="purchase-rehab" value={reserve ?? (fields.rehabBudget.trim() ? "Check rehab budget" : "Not entered")} />
      <Row label="Total requested loan" target="purchase-requested" value={request ?? (fields.requestedLoanAmount.trim() ? "Check requested amount" : pending)} />
      <Row label="Purchase price the borrower covers, before fees" target="purchase-price" value={checkedSplit !== null && price !== null ? price - checkedSplit : pending} />
    </dl>
    {note && <p className="mt-3 text-sm">{note}</p>}
  </section>;
}
