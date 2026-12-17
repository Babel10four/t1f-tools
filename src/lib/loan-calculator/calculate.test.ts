import { describe, expect, it } from "vitest";
import {
  calculateLoanCalculator,
  validateLoanCalculatorInput,
} from "./calculate";
import {
  BASE_RATE_BY_TIER,
  LOAN_CALCULATOR_WORKBOOK_VERSION,
} from "./rules";
import type { LoanCalculatorInput } from "./types";

function workbookExample(
  overrides: Partial<LoanCalculatorInput> = {},
): LoanCalculatorInput {
  return {
    state: "FL",
    borrowerTier: 2,
    flipsCompletedWithT1f: 0,
    fico: 736,
    purpose: "purchase_with_rehab",
    propertyType: "sfr",
    constructionAdvanceExposure: 0,
    virtualInspectionExposure: 0,
    city: "Tampa, FL",
    monthsOfSupply: 4.9,
    purchasePrice: 250_000,
    assignmentFees: 0,
    sellerConcessions: 0,
    documentedImprovements: 0,
    rehabBudget: 50_000,
    rehabHoldback: 50_000,
    arv: 1_000_000,
    asIsValue: 0,
    requestedPoints: 0.01,
    ...overrides,
  };
}

describe("T1F Loan Calculator workbook parity", () => {
  it("uses the September 29 workbook version and complete investor base-rate grid", () => {
    expect(LOAN_CALCULATOR_WORKBOOK_VERSION).toBe("2026-09-29");
    expect(BASE_RATE_BY_TIER).toEqual({
      0: [8.625, 8.625, 8.75, 9],
      1: [8.875, 9, 9.125, 9.25],
      2: [9, 9.125, 9.25, 9.375],
      3: [9.25, 9.5, 9.75, null],
      4: [null, null, null, null],
    });
  });

  it("matches the visible workbook example", () => {
    const input = workbookExample();
    expect(validateLoanCalculatorInput(input)).toEqual([]);

    const result = calculateLoanCalculator(input);
    expect(result.costBasis).toBe(250_000);
    expect(result.maxLtc).toBe(0.9);
    expect(result.maxInitialLoanByLtc).toBe(225_000);
    expect(result.maxArvLtv).toBe(0.75);
    expect(result.maxTotalLoanByArv).toBe(750_000);
    expect(result.calculatedTotalLoan).toBe(275_000);
    expect(result.initialLoanAmount).toBe(225_000);
    expect(result.rehabHoldbackLoanAmount).toBe(50_000);
    expect(result.fundedTotalLoanAmount).toBe(275_000);
    expect(result.downPaymentRequired).toBe(25_000);
    expect(result.actualInitialLtc).toBe(0.9);
    expect(result.actualArvLtv).toBe(0.275);
    expect(result.borrowerRatePercent).toBe(9.875);
    expect(result.budgetPointsPercent).toBe(0.5);
    expect(result.adjustedPointsPercent).toBe(1);
    expect(result.revisedRatePercent).toBe(9.875);
    expect(result.maxInitialConstructionDraw).toBe(15_000);
    expect(result.initialPlusFirstAdvanceLtc).toBe(0.96);
    expect(result.constructionAdvance.eligible).toBe(false);
    expect(result.virtualInspection.eligible).toBe(false);
    expect(result.warnings).toEqual([]);
  });

  it("uses December workbook cost basis for both construction advance outputs", () => {
    const result = calculateLoanCalculator(workbookExample({
      monthsOfSupply: 4.5,
      assignmentFees: 25_000,
      sellerConcessions: 5_000,
      documentedImprovements: 10_000,
      rehabBudget: 90_000,
      rehabHoldback: 90_000,
    }));

    // E31 = purchase + assignment - concessions + improvements. Q20 uses E31
    // rather than the sticker price; Q21 uses the same basis as its denominator.
    expect(result.costBasis).toBe(280_000);
    expect(result.initialLoanAmount).toBe(252_000);
    expect(result.constructionAdvance.eligible).toBe(true);
    expect(result.maxInitialConstructionDraw).toBe(25_000);
    expect(result.initialPlusFirstAdvanceLtc).toBeCloseTo(277_000 / 280_000, 10);
  });

  it("limits the advance by the remaining adjusted cost basis", () => {
    const result = calculateLoanCalculator(workbookExample({
      purchasePrice: 135_000,
      sellerConcessions: 2_500,
      assignmentFees: 5_000,
      documentedImprovements: 2_500,
      rehabBudget: 60_000,
      rehabHoldback: 60_000,
    }));

    expect(result.costBasis).toBe(140_000);
    expect(result.initialLoanAmount).toBe(126_000);
    expect(result.maxInitialConstructionDraw).toBe(14_000);
    expect(result.initialPlusFirstAdvanceLtc).toBe(1);
  });

  it("uses the workbook refinance AIV and pricing path", () => {
    const input = workbookExample({
      purpose: "refinance_rate_term",
      purchasePrice: 0,
      rehabBudget: 0,
      rehabHoldback: 0,
      arv: 0,
      asIsValue: 500_000,
      requestedPoints: undefined,
    });

    expect(validateLoanCalculatorInput(input)).toEqual([]);
    const result = calculateLoanCalculator(input);
    expect(result.maxAsIsLtv).toBe(0.7);
    expect(result.maxLoanByAsIsValue).toBe(350_000);
    expect(result.calculatedTotalLoan).toBe(350_000);
    expect(result.initialLoanAmount).toBe(350_000);
    expect(result.actualAsIsLtv).toBe(0.7);
    expect(result.borrowerRatePercent).toBe(10.75);
  });

  it("returns a pricing exception for the unavailable tier-four rate grid", () => {
    const result = calculateLoanCalculator(
      workbookExample({ borrowerTier: 4, requestedPoints: undefined }),
    );
    expect(result.borrowerRatePercent).toBeNull();
    expect(result.warnings).toContain(
      "Pricing exception required for this tier, leverage, or FICO combination.",
    );
  });

  it("applies CA, WA, and other-state special-program caps", () => {
    const ca = calculateLoanCalculator(workbookExample({ state: "CA" }));
    const wa = calculateLoanCalculator(workbookExample({ state: "WA" }));
    const fl = calculateLoanCalculator(workbookExample({ state: "FL" }));
    const cap = (result: ReturnType<typeof calculateLoanCalculator>) =>
      result.constructionAdvance.checks.find(
        (check) => check.key === "maximum_initial_loan",
      )?.requirement;
    expect(cap(ca)).toBe("$1,500,000 or less");
    expect(cap(wa)).toBe("$1,250,000 or less");
    expect(cap(fl)).toBe("$750,000 or less");
  });

  it("normalizes Purchase — No Rehab to zero rehab and holdback", () => {
    expect(
      validateLoanCalculatorInput(
        workbookExample({
          purpose: "purchase_no_rehab",
          rehabBudget: 25_000,
          rehabHoldback: 0,
        }),
      ),
    ).toContainEqual({
      field: "rehabBudget",
      message: "Only Purchase — With Rehab can include a rehab budget or holdback.",
    });
  });

  it("keeps the 4.5-month supply boundary eligible", () => {
    const atBoundary = calculateLoanCalculator(
      workbookExample({ borrowerTier: 1, flipsCompletedWithT1f: 3, monthsOfSupply: 4.5 }),
    );
    const overBoundary = calculateLoanCalculator(
      workbookExample({ borrowerTier: 1, flipsCompletedWithT1f: 3, monthsOfSupply: 4.6 }),
    );
    expect(atBoundary.constructionAdvance.eligible).toBe(true);
    expect(overBoundary.constructionAdvance.eligible).toBe(false);
  });

  it("preserves ordinary pricing and sizing without assuming missing market data is zero", () => {
    const ordinary = workbookExample({ borrowerTier: 1, flipsCompletedWithT1f: 4, monthsOfSupply: 3.3 });
    const unknown = { ...ordinary, monthsOfSupply: null };
    expect(validateLoanCalculatorInput(unknown)).toEqual([]);
    const result = calculateLoanCalculator(unknown);
    const comparison = calculateLoanCalculator(ordinary);
    expect(result.initialLoanAmount).toBe(comparison.initialLoanAmount);
    expect(result.borrowerRatePercent).toBe(comparison.borrowerRatePercent);
    expect(result.constructionAdvance.eligible).toBe(false);
    expect(result.virtualInspection.eligible).toBe(false);
    expect(result.constructionAdvance.checks.find((check) => check.key === "months_of_supply"))
      .toMatchObject({ passed: false, verificationRequired: true });
  });

  it("uses separate exposure limits for construction advances and virtual inspections", () => {
    const result = calculateLoanCalculator(
      workbookExample({
        borrowerTier: 1,
        flipsCompletedWithT1f: 3,
        monthsOfSupply: 4.3,
        constructionAdvanceExposure: 3_000_001,
        virtualInspectionExposure: 0,
      }),
    );

    expect(result.constructionAdvance.eligible).toBe(false);
    expect(result.virtualInspection.eligible).toBe(true);
  });
});
