import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { trackSalesEvent } from "@/lib/analytics/sales-engagement";
import { computePricingComparison, type LoanStructure } from "@/lib/tools/pricing-comparison";
import { interestMethods, loanDurationLabel } from "./pricing-comparison-copy";
import {
  buildPricingComparisonSideRows, comparisonMoney, type PricingComparisonExportInput,
} from "./pricing-comparison-export";
import { money, months, percent } from "./pricing-comparison-readiness";
import type { StandardQuote } from "./standard-quote";

const fields = [
  ["advance", "Acquisition funding ($)", money],
  ["reserve", "Rehab holdback ($)", money],
  ["rate", "Rate (%)", percent],
  ["points", "Points (%)", percent],
  ["fee", "Lender fee ($)", money],
  ["term", loanDurationLabel, months],
] as const;
type Field = (typeof fields)[number][0];
type Terms = Record<Field, string> & { method: LoanStructure | "" };
const empty: Terms = { advance: "", reserve: "", rate: "", points: "", fee: "", term: "", method: "" };

function focusReview(node: HTMLElement | null) {
  node?.focus({ preventScroll: true });
}

function quoted({ loan, pricing }: StandardQuote["response"]): Terms {
  const value = (n?: number | null) => n == null ? "" : String(n);
  return {
    advance: value(loan.acquisitionLoanAmount), reserve: value(loan.rehabLoanAmount),
    rate: value(pricing.noteRatePercent), points: value(loan.originationPointsPercent),
    fee: value(loan.originationFlatFee), term: value(loan.termMonths), method: "non_dutch",
  };
}

function validate(terms: Terms, price: number) {
  const errors: Partial<Record<Field, string>> = {};
  for (const [key, , parse] of fields) {
    if (parse(terms[key]).status === "invalid") {
      errors[key] = parse === money ? "Enter dollars and cents, or 0." :
        parse === percent ? "Enter 0–100%." : "Enter a positive duration.";
    }
  }
  const advance = money(terms.advance).value;
  const reserve = money(terms.reserve).value;
  const rate = percent(terms.rate).value;
  const points = percent(terms.points).value;
  const fee = money(terms.fee).value;
  const term = months(terms.term).value;
  if (advance !== null && price > 0 && advance > price) errors.advance = "Check the split. Enter only funds toward the purchase.";
  if (advance === 0 && reserve === 0) errors.advance = "Enter a positive loan amount.";
  const method = terms.method;
  const complete = advance !== null && reserve !== null && rate !== null && points !== null
    && fee !== null && term !== null && method !== "" && !Object.keys(errors).length;
  return { errors, reserve, term, model: complete ? {
    funding: { initialLoanAmount: advance, holdbackAmount: reserve },
    pricing: { structure: method, leveragePercentOfPurchase: null, ratePercent: rate,
      originationPointsPercent: points, adminFees: fee },
  } : null };
}

const inputClass = "w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-chrome)] px-2 py-2 text-base tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--brand)]";

function OfferFields({ values, fixed, refinance, errors, onChange }: {
  values: Terms; fixed?: Terms; refinance: boolean;
  errors: Partial<Record<Field, string>>; onChange: (terms: Terms) => void;
}) {
  const id = useId();
  return (
    <fieldset className="min-w-0 rounded-lg border border-[var(--border-subtle)] p-3">
      <legend className="px-1 font-semibold">{fixed ? "Current T1F quote" : "Other offer"}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(([key, name]) => {
          const label = key === "advance" && refinance ? "Initial funds ($)" : name;
          const issue = errors[key];
          return <label key={key} className="grid min-w-0 content-start gap-1 text-sm">
            {label}
            <input aria-label={label} required={!fixed?.[key]} autoComplete="off" inputMode="decimal"
              aria-invalid={!!issue || undefined} aria-describedby={issue ? id + key : undefined}
              className={inputClass + " read-only:bg-[var(--surface-soft)]"} readOnly={!!fixed?.[key]}
              tabIndex={fixed?.[key] ? -1 : undefined} value={values[key]}
              placeholder={fixed && !fixed[key] ? "Not quoted" : undefined}
              onChange={e => onChange({ ...values, [key]: e.target.value })} />
            {issue && <span id={id + key} className="text-xs text-red-700 dark:text-red-300">{issue}</span>}
          </label>;
        })}
      </div>
      <label className="mt-3 grid min-w-0 gap-1 text-sm">
        Interest method
        <select required className={inputClass} value={values.method} aria-describedby={id + "help"}
          onChange={e => onChange({ ...values, method: e.target.value as Terms["method"] })}>
          <option value="">Choose the method</option>
          <option value="non_dutch">{interestMethods.non_dutch.label}</option>
          <option value="dutch">{interestMethods.dutch.label}</option>
        </select>
      </label>
      <p id={id + "help"} className="mt-1 text-xs text-[var(--text-muted)]">
        {values.method ? interestMethods[values.method].help : "Check the offer. Don’t assume how interest is charged."}
      </p>
    </fieldset>
  );
}

export function QuoteCostComparison({ quote, children }: {
  quote: StandardQuote; children: (result: PricingComparisonExportInput | null) => ReactNode;
}) {
  const { loan } = quote.response;
  const initial = quoted(quote.response);
  const [ours, setOurs] = useState(initial);
  const [other, setOther] = useState(empty);
  const [draw, setDraw] = useState("50");
  const [reviewed, setReviewed] = useState(false);
  const [result, setResult] = useState<PricingComparisonExportInput | null>(null);
  const refinance = loan.purpose === "refinance";
  const price = refinance ? 0 : quote.request.deal.purchasePrice ?? 0;
  const { amount, acquisitionLoanAmount: advance, rehabLoanAmount: reserve } = loan;
  if ((!refinance && !(price > 0)) || !Number.isFinite(price) || !amount || !Number.isFinite(amount) || advance == null || reserve == null ||
    Math.round(advance * 100) + Math.round(reserve * 100) !== Math.round(amount * 100)) {
    return <p role="alert">Check the loan and rehab split on the term sheet before comparing offers.</p>;
  }

  const a = validate(ours, price);
  const b = validate(other, price);
  const differentTerms = a.term !== null && b.term !== null && a.term !== b.term;
  if (differentTerms) b.errors.term = "Use offers with the same duration, or model a common period in manual entry.";
  const needsDraw = a.reserve !== 0 || b.reserve !== 0;
  const average = percent(draw);
  const ready = !!a.model && !!b.model && !differentTerms && (!needsDraw || average.status === "known");

  function invalidate() {
    setReviewed(false);
    setResult(null);
  }

  function compare() {
    if (!reviewed || !ready || !a.model || !b.model || !a.term || result) return;
    const averageDrawPercent = needsDraw ? average.value : null;
    setResult({
      result: computePricingComparison({
        purchasePrice: price, ...a.model.funding, competitorFunding: b.model.funding,
        t1f: a.model.pricing, competitor: b.model.pricing,
        avgHoldbackDisbursedFraction: (averageDrawPercent ?? 0) / 100, loanDurationMonths: a.term,
      }),
      loanDurationMonths: a.term, averageDrawPercent,
      t1fRatePercent: a.model.pricing.ratePercent, competitorRatePercent: b.model.pricing.ratePercent,
    });
    trackSalesEvent("competitor");
  }

  return (
    <>
      <div tabIndex={-1} ref={focusReview} className="space-y-1 text-sm">
        <p className="font-semibold">{comparisonMoney(amount)} indicative T1F loan{price ? " · " + comparisonMoney(price) + " purchase" : ""}</p>
        <p>Quoted values are locked. Complete the blanks from verified terms for this comparison only.
          Enter 0 for confirmed zeros. Compare offers with the same duration.</p>
      </div>
      <form className="grid min-w-0 gap-4" onSubmit={event => { event.preventDefault(); compare(); }}>
        <div className="grid min-w-0 gap-3 lg:grid-cols-2">
          <OfferFields values={ours} fixed={initial} refinance={refinance} errors={a.errors}
            onChange={value => { invalidate(); setOurs(value); }} />
          <OfferFields values={other} refinance={refinance} errors={b.errors}
            onChange={value => { invalidate(); setOther(value); }} />
        </div>
        {needsDraw && <div className="flex flex-wrap items-center gap-3">
          <label className="grid gap-1 text-sm">
            Assumed average rehab drawn (%)
            <input className={inputClass} inputMode="decimal" required value={draw}
              aria-invalid={average.status === "invalid" || undefined} aria-describedby="quote-draw-help"
              onChange={event => { invalidate(); setDraw(event.target.value); }} />
          </label>
          <p className="max-w-md text-sm text-[var(--text-muted)]" id="quote-draw-help">
            Use 0–100% for both offers. The editable 50% assumption models average draws over the period, not when funds will be available.
          </p>
        </div>}
        {!ready && <p role="status" className="text-sm text-[var(--text-muted)]">Complete both offers and check the assumptions to enable review.</p>}
        <label className="flex items-start gap-2 text-sm">
          <input className="mt-0.5 size-4 shrink-0" type="checkbox" checked={reviewed} disabled={!ready}
            onChange={e => { setReviewed(e.target.checked); setResult(null); }} />
          I reviewed both offers, their interest methods and the shared modeling assumptions.
        </label>
        <Button type="submit" className="justify-self-start" disabled={!ready || !reviewed || !!result}>Compare offers</Button>
      </form>
      {result && <CostBreakdown input={result} />}
      {children(result)}
    </>
  );
}

function CostBreakdown({ input }: { input: PricingComparisonExportInput }) {
  const a = buildPricingComparisonSideRows(input.result.t1f, input.t1fRatePercent);
  const b = buildPricingComparisonSideRows(input.result.competitor, input.competitorRatePercent);
  return (
    <div aria-live="polite">
      <table className="w-full table-fixed text-sm tabular-nums [overflow-wrap:anywhere]">
        <caption tabIndex={-1} ref={focusReview} className="pb-2 text-left font-semibold">
          Estimated costs over {input.loanDurationMonths} {input.loanDurationMonths === 1 ? "month" : "months"}
        </caption>
        <thead><tr><th scope="col" className="text-left">Terms</th><th scope="col" className="text-right">T1F</th><th scope="col" className="text-right">Other offer</th></tr></thead>
        <tbody>{a.map((row, index) => <tr key={row.label} className="border-b border-[var(--border-subtle)] last:font-bold">
          <th className="py-2 text-left font-normal" scope="row">{row.label}</th>
          <td className="text-right">{row.value}</td><td className="text-right">{b[index].value}</td>
        </tr>)}</tbody>
      </table>
      <p className="mt-2 text-sm text-[var(--text-muted)]">Illustrative, non-binding estimates. Compare funding amounts as well as cost.</p>
    </div>
  );
}
