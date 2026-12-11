import { describe, expect, it } from "vitest";
import type { DealAnalyzeLoanOutV1 } from "@/lib/engines/deal/schemas/canonical-response";
import { purchaseQuoteSummary } from "./purchase-quote-summary";

const quote: DealAnalyzeLoanOutV1 = {
  purpose: "purchase", productType: "bridge_purchase", termMonths: 12, rehabBudget: 50_000,
  amount: 210_000, acquisitionLoanAmount: 160_000, rehabLoanAmount: 50_000,
};

describe("purchase quote readback", () => {
  it("distinguishes an omitted request from a matched quote", () => {
    expect(purchaseQuoteSummary(quote, undefined))
      .toBe("No requested amount was entered. The quote is $210,000: $160,000 toward the purchase and the full $50,000 reserved for rehab.");
    expect(purchaseQuoteSummary(quote, 210_000)).toContain("matches your $210,000 request");
  });

  it("does not count self-funded work as loan funds", () => {
    expect(purchaseQuoteSummary({ ...quote, acquisitionLoanAmount: 210_000, rehabLoanAmount: 0 }, 230_000))
      .toBe("You requested $230,000. The quote is $210,000: $210,000 toward the purchase, with no rehab funds reserved.");
  });

  it("does not round a one-cent difference into a match or a full reserve", () => {
    expect(purchaseQuoteSummary({ ...quote, rehabBudget: 50_000.01 }, 210_000.01))
      .toBe("You requested $210,000.01. The quote is $210,000: $160,000 toward the purchase and $50,000 reserved for rehab.");
  });

  it.each([undefined, 0, -1, NaN, Infinity])("never shows an unsized quote (%s)", amount => {
    expect(purchaseQuoteSummary({ ...quote, amount }, 230_000)).toBeNull();
  });

  it("does not infer missing or inconsistent allocations", () => {
    for (const purchase of [undefined, 170_000]) {
      expect(purchaseQuoteSummary({ ...quote, acquisitionLoanAmount: purchase }, 230_000))
        .toBe("You requested $230,000. The quote is $210,000.");
    }
  });

  it("does not change refinance results", () => {
    expect(purchaseQuoteSummary({ ...quote, purpose: "refinance" }, 230_000)).toBeNull();
  });
});
