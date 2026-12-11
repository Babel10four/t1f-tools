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
import { createPricingComparisonPdf } from "./pricing-comparison-pdf";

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
    averageDrawPercent: inputs.holdbackAmount === 0 ? null : inputs.avgHoldbackDisbursedFraction * 100,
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
  it("includes purchase price, both sides, and the lower estimated cost", () => {
    const text = buildPricingComparisonPlainText(makeInput());
    expect(text).toContain("Pricing Comparison");
    expect(text).toContain("Purchase price: $300,000");
    expect(text).toContain("TIER ONE FUNDING");
    expect(text).toContain("OTHER OFFER");
    // Total loan amounts (T1F 320k, competitor 350k).
    expect(text).toContain("$320,000");
    expect(text).toContain("$350,000");
    expect(text).toContain("T1F costs $13,238.33 less over 8 months");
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
    expect(text).toContain("OTHER OFFER\nInterest method: Dutch (modeled estimate)\n");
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
    const [t1f, competitor] = buildPricingComparisonPlainText(input).split("\nOTHER OFFER\n");
    expect(t1f).toContain("Interest: " + draw + "\n");
    expect(competitor).toContain("Interest: " + dutch + "\n");
  });
});

describe("buildPricingComparisonEmailHtml", () => {
  it("renders a table with the cost difference and excludes internal figures", () => {
    const html = buildPricingComparisonEmailHtml(makeInput());
    expect(html).toContain("<table");
    expect(html).toContain("Tier One Funding");
    expect(html).toContain("Other offer");
    expect(html).toContain("$13,238.33");
    expect(html).not.toMatch(/revenue/i);
    expect(html).not.toMatch(/adjusted/i);
  });
});

describe("borrower-facing cost conclusions", () => {
  const terms = { ...INPUTS.t1f, leveragePercentOfPurchase: null, originationPointsPercent: 0, ratePercent: 0 };
  function comparison(t1fFee: number, otherFee: number, t1fRate = 0, otherRate = 0) {
    return makeInput({ ...INPUTS, purchasePrice: 0, initialLoanAmount: 20_000, holdbackAmount: 0, loanDurationMonths: 12,
      t1f: { ...terms, ratePercent: t1fRate, adminFees: t1fFee },
      competitor: { ...terms, ratePercent: otherRate, adminFees: otherFee } });
  }
  it.each([
    [comparison(100.49, 100.50), "T1F costs $0.01 less over 12 months", "T1F charges $0.01 less in upfront points & fees"],
    [comparison(100.50, 100.49), "Other offer costs $0.01 less over 12 months", "Other offer charges $0.01 less in upfront points & fees"],
    [comparison(100.49, 100.49), "Same estimated cost", "Same upfront points & fees"],
    [comparison(0, 300, 7.5), "Other offer costs $1,200 less over 12 months", "T1F charges $300 less in upfront points & fees"],
    // Sub-cent interest: sides round to $0.00/$0.01, although the raw gap is less than half a cent.
    [comparison(0, 0, .00002, .00003), "T1F costs $0.01 less over 12 months", "Same upfront points & fees"],
  ] as const)("keeps the same directional or tie results across real PDF and both email formats", (input, total, upfront) => {
    const doc = createPricingComparisonPdf(input);
    const pdf = doc.output();
    expect(doc.getNumberOfPages()).toBe(1);
    const htmlText = new DOMParser().parseFromString(buildPricingComparisonEmailHtml(input), "text/html").body.textContent!;
    for (const output of [pdf, htmlText, buildPricingComparisonPlainText(input)]) {
      expect(output).toContain(total);
      expect(output).toContain(upfront);
      expect(output).toContain("no rehab holdback");
      expect(output).not.toMatch(/savings|revenue|adjusted|[-−]\$0/i);
    }
  });

  it.each([0, 35.125, 50, 100])("discloses the actual %s%% draw in each export", averageDrawPercent => {
    const input = makeInput({ ...INPUTS, avgHoldbackDisbursedFraction: averageDrawPercent / 100 });
    const disclosure = averageDrawPercent + "% of the rehab holdback over the modeled period";
    expect(buildPricingComparisonPlainText(input)).toContain(disclosure);
    expect(emailRows(input)).toContainEqual(["Assumed average rehab drawn", disclosure]);
    const pdf = createPricingComparisonPdf(input);
    expect(pdf.getNumberOfPages()).toBe(1);
    expect(pdf.output()).toContain(disclosure);
  });
});
