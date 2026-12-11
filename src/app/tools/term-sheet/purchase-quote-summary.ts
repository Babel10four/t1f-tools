import type { DealAnalyzeLoanOutV1 } from "@/lib/engines/deal/schemas/canonical-response";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const known = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
const cents = (n: number) => Math.round(n * 100);

/** Read back the generated quote. Never size a loan or infer a missing allocation. */
export function purchaseQuoteSummary(loan: DealAnalyzeLoanOutV1, requested: number | undefined): string | null {
  const { purpose, amount, acquisitionLoanAmount: purchase,
    rehabLoanAmount: reserve, rehabBudget } = loan;
  if (purpose !== "purchase" || !known(amount) || amount <= 0) return null;

  const lead = !known(requested) || requested === 0
    ? `No requested amount was entered. The quote is ${usd.format(amount)}`
    : cents(requested) === cents(amount)
      ? `The quote matches your ${usd.format(requested)} request`
      : `You requested ${usd.format(requested)}. The quote is ${usd.format(amount)}`;

  if (!known(purchase) || !known(reserve) || cents(purchase) + cents(reserve) !== cents(amount)) {
    return `${lead}.`;
  }
  if (reserve === 0) return `${lead}: ${usd.format(purchase)} toward the purchase, with no rehab funds reserved.`;
  const full = known(rehabBudget) && cents(reserve) === cents(rehabBudget);
  return `${lead}: ${usd.format(purchase)} toward the purchase and ${full ? "the full " : ""}${usd.format(reserve)} reserved for rehab.`;
}
