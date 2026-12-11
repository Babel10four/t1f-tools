import { describe, expect, it } from "vitest";
import { runDealAnalyze } from "@/lib/engines/deal/analyze";
import { getFallbackPolicySnapshot } from "@/lib/engines/deal/policy/policy-snapshot";
import { buildDealAnalyzeRequest } from "../loan-structuring-assistant/build-deal-analyze-request";
import { DEFAULT_DEAL_FORM_FIELDS } from "../shared/deal-form-session";
import { buildTermSheetPlainText } from "./term-sheet-plain-text";

describe("purchase amount check: the existing quote remains authoritative", () => {
  it.each([
    { scenario: "within limits", arv: "400000", total: 230_000, acquisition: 180_000, gap: 20_000 },
    { scenario: "above the ARV limit", arv: "280000", total: 210_000, acquisition: 160_000, gap: 40_000 },
  ])("uses generated figures in the term sheet when the same request is $scenario", async ({ arv, total, acquisition, gap }) => {
    const fields = {
      ...DEFAULT_DEAL_FORM_FIELDS,
      purchasePrice: "200000",
      rehabBudget: "50000",
      borrowingRehabFunds: "yes" as const,
      requestedLoanAmount: "230000",
      termMonths: "12",
      experienceTier: "1",
      fico: "740",
      arv,
    };
    const built = buildDealAnalyzeRequest("purchase", fields);
    if (!built.ok) throw new Error(built.clientHint);
    expect(built.request.deal.requestedLoanAmount).toBe(230_000);
    const result = await runDealAnalyze(built.request, { policySnapshot: getFallbackPolicySnapshot() });
    expect(result.loan).toMatchObject({ acquisitionLoanAmount: acquisition, rehabLoanAmount: 50_000, amount: total });
    expect(result.cashToClose.items).toContainEqual(expect.objectContaining({ label: "Borrower equity", amount: gap }));

    const copy = buildTermSheetPlainText({
      propertyLabel: "", counterpartyLabel: "", preparedBy: "", preparedDate: "", internalDealLabel: "",
    }, built.request, result, "2026-12-15");
    expect(copy).toContain(`Acquisition funds: $${acquisition.toLocaleString("en-US")}`);
    expect(copy).toContain("Rehab loan: $50,000");
    expect(copy).toContain(`Total loan: $${total.toLocaleString("en-US")}`);
  });
});
