import { buildCashToCloseLoanCostSummary } from "../cash-to-close-estimator/cash-to-close-estimator-display";
import { formatMoney, formatMoneyWholeDollars } from "../loan-structuring-assistant/display-helpers";
import { formatNoteRatePercentDisplay } from "../pricing-calculator/pricing-display";
import { parseLocalYmd } from "../shared/closing-date";
import type { StandardQuote } from "./standard-quote";

const money = (n: number | null | undefined) => Number.isInteger(n) ? formatMoneyWholeDollars(n) : formatMoney(n);

function figures({ request, response, fields }: StandardQuote) {
  const { loan, pricing } = response;
  const cash = buildCashToCloseLoanCostSummary({
    flow: loan.purpose, response, asOfDate: parseLocalYmd(fields.closingDate),
  });
  // Missing cash lines (e.g. a refinance without a payoff) aren't a zero contribution.
  const basis = loan.purpose === "purchase" ? "Borrower equity" : "Payoff / unwind amount";
  const gap = response.cashToClose.items.find(item => item.label === basis)?.amount;
  const surplus = loan.payoffAmount != null && loan.acquisitionLoanAmount != null
    ? Math.max(0, loan.acquisitionLoanAmount - loan.payoffAmount) : undefined;
  const pct = loan.originationPointsPercent;
  const points = pct == null || loan.amount == null ? "—"
    : formatNoteRatePercentDisplay(pct) + " (" + money(Math.round(loan.amount * (pct / 100) * 100) / 100) + ")";

  return {
    loan, gap, surplus, points,
    requested: request.deal.requestedLoanAmount,
    rate: formatNoteRatePercentDisplay(pricing.noteRatePercent ?? null),
    estimate: gap == null ? null : cash.estimatedLoanCostsExcludingTitleInsurance,
  };
}

type Figures = ReturnType<typeof figures>;

function difference(a: Figures, b: Figures) {
  const change = a.gap != null && b.gap != null ? Math.round(b.gap * 100) - Math.round(a.gap * 100) : 0;
  const basis = a.loan.purpose === "purchase" ? "purchase" : "payoff";
  const sameReserve = a.loan.rehabLoanAmount != null && a.loan.rehabLoanAmount === b.loan.rehabLoanAmount;
  if (change) {
    return "Option B requires " + money(Math.abs(change) / 100) + (change > 0 ? " more" : " less") +
      " toward the " + basis + " before fees and interest." +
      (sameReserve && a.loan.rehabLoanAmount ? " The rehab reserve stays the same." : "");
  }
  if (a.loan.amount !== b.loan.amount) {
    return "Option B changes the quoted loan from " + money(a.loan.amount) + " to " + money(b.loan.amount) + ".";
  }
  const changed = [
    a.loan.termMonths !== b.loan.termMonths && "term",
    a.rate !== b.rate && "rate",
    a.points !== b.points && "points",
    a.loan.originationFlatFee !== b.loan.originationFlatFee && "lender fee",
  ].filter(Boolean);
  return "Both requests produce the same loan amount." + (changed.length ? " Changed: " + changed.join(", ") + "." : "");
}

const grid = "grid grid-cols-2 items-center gap-x-3 gap-y-1 px-3 py-2 sm:grid-cols-[1.4fr_1fr_1fr]";

export function ScenarioComparisonResults({ original, alternative }: {
  original: StandardQuote; alternative: StandardQuote;
}) {
  const a = figures(original);
  const b = figures(alternative);
  const purchase = a.loan.purpose === "purchase";
  const hasExcess = !purchase && Boolean(a.surplus || b.surplus);
  // A refinance estimate with excess funds is not a net borrower contribution.
  const cashChange = !hasExcess && a.estimate != null && b.estimate != null
    ? Math.round(b.estimate * 100) - Math.round(a.estimate * 100) : null;
  const rows: [string, string, string, boolean?][] = [
    ["Requested total", money(a.requested), money(b.requested)],
    ["Quoted loan", money(a.loan.amount), money(b.loan.amount), true],
    [purchase ? "Toward purchase" : "Initial funds at closing", money(a.loan.acquisitionLoanAmount), money(b.loan.acquisitionLoanAmount)],
    ["Rehab reserve", money(a.loan.rehabLoanAmount), money(b.loan.rehabLoanAmount)],
    [purchase ? "Purchase gap before fees" : "Payoff shortfall before fees", money(a.gap), money(b.gap), true],
  ];
  if (hasExcess) rows.push(["Excess over payoff before fees", money(a.surplus), money(b.surplus)]);
  rows.push(
    ["Loan term (months)", String(a.loan.termMonths ?? "—"), String(b.loan.termMonths ?? "—")],
    ["Note rate", a.rate, b.rate],
    ["Lender points", a.points, b.points],
    ["Lender fee", money(a.loan.originationFlatFee), money(b.loan.originationFlatFee)],
    [hasExcess ? "Estimated costs before applying excess" : "Estimated cash to close", money(a.estimate), money(b.estimate), true],
  );
  return (
    <div className="min-w-0 space-y-2 text-sm print:hidden">
      <div className="rounded-lg bg-[var(--surface-soft)] px-3 py-2.5" role="status">
        <h4 className="font-semibold">What’s different?</h4>
        <p>
          {difference(a, b)}
          {cashChange != null && cashChange !== 0 &&
            " Estimated cash to close is " + money(Math.abs(cashChange) / 100) + (cashChange > 0 ? " higher." : " lower.")}
        </p>
      </div>
      <div role="table" aria-label="T1F scenario comparison" className="rounded-lg border border-[var(--border-subtle)]">
        <div role="row" className={grid + " sr-only font-semibold sm:not-sr-only sm:grid sm:px-3 sm:py-2"}>
          <span role="columnheader">Loan terms</span>
          <span role="columnheader" className="text-right">Original</span>
          <span role="columnheader" className="text-right">Option B</span>
        </div>
        {rows.map(([label, first, second, prominent]) => (
          <div key={label} role="row" className={grid + " border-t border-[var(--border-subtle)]" +
            (prominent ? " bg-[var(--surface-soft)] font-semibold" : "")}>
            <span role="rowheader" className="col-span-2 sm:col-span-1">{label}</span>
            {[first, second].map((value, i) => (
              <span key={i} role="cell" className="min-w-0 tabular-nums [overflow-wrap:anywhere] sm:text-right">
                <span aria-hidden="true" className="block text-xs font-normal text-[var(--text-muted)] sm:hidden">{i ? "Option B" : "Original"}</span>
                {value}
              </span>
            ))}
          </div>
        ))}
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        Estimates exclude title, insurance and other third-party charges. A dash means not entered or unavailable.
        {([a, b].some(q => q.loan.originationPointsPercent == null || q.loan.originationFlatFee == null)) &&
          " Cash estimates use the term sheet’s fee assumptions where applicable."}
      </p>
    </div>
  );
}
