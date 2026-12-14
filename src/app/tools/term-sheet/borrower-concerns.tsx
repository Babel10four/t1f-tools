import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { trackSalesEvent, type SalesConcern } from "@/lib/analytics/sales-engagement";
import { buildCashToCloseLoanCostSummary } from "../cash-to-close-estimator/cash-to-close-estimator-display";
import { formatNoteRatePercentDisplay } from "../pricing-calculator/pricing-display";
import { parseLocalYmd } from "../shared/closing-date";
import type { StandardQuote } from "./standard-quote";

const actions = {
  options: "Compare T1F options",
  cost: "Compare estimated loan cost",
  timing: "Compare funding timing",
};
type Destination = keyof typeof actions;
type Concern = {
  topic: SalesConcern;
  label: string;
  say: string;
  ask: string;
  show: string;
  next: Destination;
};
const money = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2,
}).format;
const known = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
const cents = (n: number) => Math.round(n * 100);

/** Read from the selected quote only. A reserve is not evidence of a release date. */
function concernsFor({ request, response, fields }: StandardQuote): Concern[] {
  const { loan, pricing } = response;
  const { amount, acquisitionLoanAmount: initial, rehabLoanAmount: reserve, purpose } = loan;
  const { requestedLoanAmount: requested, purchasePrice, payoffAmount } = request.deal;
  if (!known(amount) || amount === 0 || request.programContext?.scenario === "delayed_purchase_rehab") return [];

  const purchase = purpose === "purchase";
  const basis = purchase ? purchasePrice : payoffAmount;
  const rehab = known(reserve) && reserve > 0;
  const timing = purchase && rehab && fields.borrowingRehabFunds === "yes";
  const excess = known(basis) && known(initial) && cents(initial) > cents(basis);
  const funding = !known(basis) || !known(initial)
    ? `Confirm the ${purchase ? "purchase price" : "payoff"} and initial funding before estimating a gap.`
    : excess
      ? `Initial funds exceed the ${purchase ? "purchase price" : "payoff"} by ${money((cents(initial) - cents(basis)) / 100)} before fees and interest.`
      : `${money(initial)} toward the ${money(basis)} ${purchase ? "purchase" : "payoff"} leaves ${money((cents(basis) - cents(initial)) / 100)} before fees and interest.`;
  const cash = buildCashToCloseLoanCostSummary({ flow: purpose, response, asOfDate: parseLocalYmd(fields.closingDate) });
  const estimate = cash.estimatedLoanCostsExcludingTitleInsurance;
  const hasBasisLine = response.cashToClose.items.some(item => item.label === (purchase ? "Borrower equity" : "Payoff / unwind amount"));
  const closing = known(basis) && known(initial) && hasBasisLine && known(estimate)
    ? `${excess ? "Estimated costs before applying excess funds" : "Estimated cash to close"}: ${money(estimate)}, excluding title, insurance and other third-party costs.`
    : "Cash-to-close estimate unavailable. Confirm the amounts and note rate.";

  const { originationPointsPercent: points, originationFlatFee: fee } = loan;
  const rate = known(pricing.noteRatePercent) ? formatNoteRatePercentDisplay(pricing.noteRatePercent) : "not quoted";
  const pointsText = known(points)
    ? `${formatNoteRatePercentDisplay(points)} (${money(cents(amount * (points / 100)) / 100)})`
    : "not quoted";
  const pricingText = `${money(amount)} loan · Rate: ${rate} · Points: ${pointsText} · Lender fee: ${known(fee) ? money(fee) : "not quoted"}`;
  const topics: Concern[] = [];
  if (known(requested) && cents(requested) > cents(amount)) {
    topics.push({
      topic: "short", label: "Why can’t I get the full amount?",
      say: `The ${money(amount)} quote is ${money((cents(requested) - cents(amount)) / 100)} below the ${money(requested)} request.` +
        (rehab ? ` It includes ${money(reserve)} reserved for rehab.` : ""),
      ask: rehab ? "Is the bigger concern covering closing or getting work started?" : "How much do you need from the loan at closing?",
      show: funding, next: "options",
    });
  }
  topics.push({
    topic: "cash", label: "I need less cash at closing.",
    say: `Let’s separate the funds going toward the ${purchase ? "purchase" : "payoff"} from the fees and interest.`,
    ask: "What were you planning to bring, including closing costs?",
    show: `${funding} ${closing}`, next: "options",
  }, {
    topic: "rate", label: "Another lender has a lower rate.",
    say: "Let’s compare what each loan would cost for the time you expect to hold it.",
    ask: rehab ? "How long do you expect to keep the loan? How does each offer charge interest on rehab funds?"
      : "How long do you expect to keep the loan, and what fees does the other offer include?",
    show: pricingText, next: "cost",
  }, {
    topic: "points", label: "Your points are too high.",
    say: "Let’s put the points in dollars alongside the other lender fees.",
    ask: "Are you trying to reduce upfront costs or the total cost of the loan?",
    show: pricingText, next: "cost",
  });
  if (purchase) {
    topics.push({
      topic: "leverage", label: "Another lender offers 100% financing.",
      say: "Let’s compare how much each lender puts toward the purchase at closing.",
      ask: rehab ? "Does 100% refer to the purchase, the rehab budget or both?" : "What purchase amount does the other offer cover before fees?",
      show: funding, next: timing ? "timing" : "options",
    });
  }
  if (timing) {
    topics.push({
      topic: "draw", label: "I need rehab money upfront.",
      say: `The quote reserves ${money(reserve)} for rehab. That doesn’t tell us when you can draw it.`,
      ask: "How much do you need to get started, and by what date?",
      show: "Only count funds confirmed available by the same cutoff for both offers.", next: "timing",
    });
  }
  return topics;
}

export function BorrowerConcerns({ quote, onNext }: {
  quote: StandardQuote;
  onNext: (where: Destination) => void;
}) {
  const [selection, setSelection] = useState<SalesConcern>();
  const followed = useRef(false);
  const topics = concernsFor(quote);
  if (!topics.length) return null;
  const selected = topics.find(item => item.topic === selection);

  function choose(value: string) {
    const topic = topics.find(item => item.topic === value)?.topic;
    if (topic === selection) return;
    setSelection(topic);
    followed.current = false;
    if (topic) trackSalesEvent("concern", topic);
  }

  function next() {
    if (!selected) return;
    if (!followed.current) trackSalesEvent("action", selected.topic);
    followed.current = true;
    onNext(selected.next);
  }

  return (
    <section aria-label="Borrower concerns" className="grid min-w-0 gap-4 print:hidden">
      <label className="grid min-w-0 gap-2 text-sm font-medium sm:flex sm:items-center sm:justify-between">
        What did the borrower say?
        <select value={selected?.topic ?? ""} onChange={event => choose(event.target.value)}
          className="min-h-11 min-w-0 max-w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-chrome)] px-2 text-base font-normal text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]">
          <option value="">Choose a concern</option>
          {topics.map(item => <option key={item.topic} value={item.topic}>{item.label}</option>)}
        </select>
      </label>
      <div aria-live="polite" aria-atomic="true" className="empty:hidden">
        {selected && (
          <dl className="grid gap-x-4 gap-y-1 text-base sm:grid-cols-[auto_1fr] sm:gap-y-3">
            <dt className="font-semibold text-[var(--brand)]">Say</dt>
            <dd className="mb-2 sm:mb-0">“{selected.say}”</dd>
            <dt className="font-semibold text-[var(--brand)]">Ask</dt>
            <dd className="mb-2 sm:mb-0">“{selected.ask}”</dd>
            <dt className="font-semibold text-[var(--brand)]">Show</dt>
            <dd className="tabular-nums">{selected.show}</dd>
          </dl>
        )}
      </div>
      {selected && <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-[var(--text-muted)]">Next step</span>
        <Button className="min-h-11" onClick={next}>{actions[selected.next]}</Button>
      </div>}
    </section>
  );
}
