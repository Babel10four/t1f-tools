import { buildCashToCloseLoanCostSummary } from "../cash-to-close-estimator/cash-to-close-estimator-display";
import { formatMoney, formatMoneyWholeDollars } from "../loan-structuring-assistant/display-helpers";
import { formatNoteRatePercentDisplay } from "../pricing-calculator/pricing-display";
import { parseLocalYmd } from "../shared/closing-date";
import type { StandardQuote } from "./standard-quote";

const known = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
const dollars = (n: number) => Number.isInteger(n) ? formatMoneyWholeDollars(n) : formatMoney(n);

/** Allowlist quote facts only. Internal policy, personal data and coaching never belong in the recap. */
export function crmQuoteSummary({ request, response, fields }: StandardQuote): string | null {
  const { loan, pricing, cashToClose } = response;
  const { deal, property } = request;
  if (!known(loan.amount) || loan.amount === 0 || request.programContext?.scenario === "delayed_purchase_rehab") return null;
  const purchase = loan.purpose === "purchase";
  const basis = purchase ? deal.purchasePrice : deal.payoffAmount;
  const initial = loan.acquisitionLoanAmount;
  const rehab = loan.rehabLoanAmount;
  const lines = ["Deal: " + (purchase ? "Purchase" : "Refinance") + (rehab ? " with rehab" : "")];
  function money(label: string, value?: number | null) {
    if (known(value)) lines.push(label + ": " + dollars(value));
  }

  money(purchase ? "Purchase price" : "Payoff", basis);
  if (deal.rehabBudget > 0) money("Rehab budget", deal.rehabBudget);
  if (!purchase) money("As-is value", property?.asIsValue);
  money("ARV", property?.arv);
  money("Requested", deal.requestedLoanAmount);
  money("Quoted (indicative)", loan.amount);
  money(purchase ? "Toward purchase" : "Initial funds before payoff and fees", initial);
  money("Rehab reserve", rehab);
  if (known(loan.termMonths)) lines.push("Term: " + loan.termMonths + " months");
  if (known(pricing.noteRatePercent)) lines.push("Note rate: " + formatNoteRatePercentDisplay(pricing.noteRatePercent));
  if (known(loan.originationPointsPercent)) lines.push("Lender points: " + formatNoteRatePercentDisplay(loan.originationPointsPercent));
  money("Lender fee", loan.originationFlatFee);

  if (known(basis) && known(initial)) {
    const excess = initial > basis;
    const label = purchase ? "purchase" : "payoff";
    const difference = Math.round(basis * 100) - Math.round(initial * 100);
    money(excess ? "Excess over " + label + " before fees and interest" :
      (purchase ? "Purchase gap" : "Payoff shortfall") + " before fees and interest", Math.abs(difference) / 100);
    const basisLine = purchase ? "Borrower equity" : "Payoff / unwind amount";
    if (cashToClose.items.some(item => item.label === basisLine)) {
      const cash = buildCashToCloseLoanCostSummary({
        flow: loan.purpose, response, asOfDate: parseLocalYmd(fields.closingDate),
      });
      const estimate = cash.estimatedLoanCostsExcludingTitleInsurance;
      if (known(estimate)) {
        const title = excess ? "Estimated costs before applying excess" : "Estimated cash to close";
        lines.push(title + ": " + dollars(estimate) + " (excludes title, insurance and other third-party costs)");
        if (loan.originationPointsPercent == null || loan.originationFlatFee == null) {
          lines.push("Estimate uses term sheet fee assumptions where applicable.");
        }
      }
    }
  }
  return lines.join("\n");
}
