/** @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import {
  computePricingComparison,
  type PricingComparisonInputs,
} from "@/lib/tools/pricing-comparison";
import {
  buildPricingComparisonEmailHtml,
  buildPricingComparisonLoanInfoRows,
  buildPricingComparisonPlainText,
  buildPricingComparisonSideRows,
  type PricingComparisonExportInput,
} from "./pricing-comparison-export";

const INPUTS: PricingComparisonInputs = {
  purchasePrice: 300_000,
  initialLoanAmount: 0,
  holdbackAmount: 50_000,
  avgHoldbackDisbursedFraction: 0.5,
  loanDurationMonths: 8,
  t1f: {
    structure: "non_dutch",
    leveragePercentOfPurchase: 90,
    ratePercent: 8.5,
    originationPointsPercent: 0.5,
    adminFees: 1_195,
  },
  competitor: {
    structure: "dutch",
    leveragePercentOfPurchase: 100,
    ratePercent: 9.5,
    originationPointsPercent: 2,
    adminFees: 2_000,
  },
};

function makeInput(inputs: PricingComparisonInputs = INPUTS): PricingComparisonExportInput {
  return {
    result: computePricingComparison(inputs),
    loanDurationMonths: inputs.loanDurationMonths,
    t1fRatePercent: inputs.t1f.ratePercent,
    competitorRatePercent: inputs.competitor.ratePercent,
  };
}

function emailRows(input: PricingComparisonExportInput) {
  const doc = new DOMParser().parseFromString(buildPricingComparisonEmailHtml(input), "text/html");
  return Array.from(doc.querySelectorAll("tr"), (row) =>
    Array.from(row.cells, (cell) => cell.textContent));
}

describe("buildPricingComparisonPlainText", () => {
  it("includes purchase price, both sides, and savings", () => {
    const text = buildPricingComparisonPlainText(makeInput());
    expect(text).toContain("Pricing Comparison");
    expect(text).toContain("Purchase price: $300,000");
    expect(text).toContain("TIER ONE FUNDING");
    expect(text).toContain("COMPETITOR");
    // Total loan amounts (T1F 320k, competitor 350k).
    expect(text).toContain("$320,000");
    expect(text).toContain("$350,000");
    // Savings: competitor total 32,750 - T1F total 19,512 = 13,238.
    expect(text).toContain("Total savings with Tier One Funding: $13,238");
  });

  it("excludes internal-only figures", () => {
    const text = buildPricingComparisonPlainText(makeInput());
    expect(text).not.toMatch(/revenue/i);
    expect(text).not.toMatch(/adjusted/i);
  });

  it("distinguishes duration from each offer’s interest method", () => {
    const text = buildPricingComparisonPlainText(makeInput());
    expect(text).toContain("Rate: 8.5%");
    expect(text).toContain("Rate: 9.5%");
    expect(text).toContain("Loan duration (months): 8\n");
    expect(text).toContain("TIER ONE FUNDING\nInterest method: Draw (non-Dutch)\n");
    expect(text).toContain("COMPETITOR\nInterest method: Dutch (modeled estimate)\n");
    expect(text).not.toMatch(/Loan type:|Term \(interest on full balance\)/i);
  });
});

describe("shared borrower-facing comparison rows", () => {
  it("uses the same duration and method wording in the PDF row source and email table", () => {
    const input = makeInput();
    expect(buildPricingComparisonLoanInfoRows(input)).toContainEqual({ label: "Loan duration (months)", value: "8" });
    expect(buildPricingComparisonSideRows(input.result.t1f, input.t1fRatePercent)).toContainEqual({
      label: "Interest method", value: "Draw (non-Dutch)",
    });
    expect(buildPricingComparisonSideRows(input.result.competitor, input.competitorRatePercent)).toContainEqual({
      label: "Interest method", value: "Dutch (modeled estimate)",
    });
    const rows = emailRows(input);
    expect(rows).toContainEqual(["Loan duration (months)", "8"]);
    expect(rows).toContainEqual(["Interest method", "Draw (non-Dutch)", "Dutch (modeled estimate)"]);
  });

  it.each([
    { fraction: .5, draw: "$27,000", dutch: "$33,000" },
    { fraction: 1, draw: "$30,000", dutch: "$36,000" },
  ])("preserves cost in both clipboard formats at a $fraction average draw", ({ fraction, draw, dutch }) => {
    const terms = { leveragePercentOfPurchase: null, ratePercent: 12, originationPointsPercent: 0, adminFees: 0 };
    const input = makeInput({
      purchasePrice: 0, initialLoanAmount: 200000, holdbackAmount: 50000, loanDurationMonths: 12,
      avgHoldbackDisbursedFraction: fraction,
      t1f: { ...terms, structure: "non_dutch" }, competitor: { ...terms, structure: "dutch" },
    });
    const rows = emailRows(input);
    expect(rows).toContainEqual(["Interest", draw, dutch]);
    expect(rows).toContainEqual(["Total interest, points & fees", draw, dutch]);
    const [t1f, competitor] = buildPricingComparisonPlainText(input).split("\nCOMPETITOR\n");
    expect(t1f).toContain("Interest: " + draw + "\n");
    expect(competitor).toContain("Interest: " + dutch + "\n");
  });
});

describe("buildPricingComparisonEmailHtml", () => {
  it("renders a table with the savings value and excludes internal figures", () => {
    const html = buildPricingComparisonEmailHtml(makeInput());
    expect(html).toContain("<table");
    expect(html).toContain("Tier One Funding");
    expect(html).toContain("Competitor");
    expect(html).toContain("$13,238");
    expect(html).not.toMatch(/revenue/i);
    expect(html).not.toMatch(/adjusted/i);
  });
});
