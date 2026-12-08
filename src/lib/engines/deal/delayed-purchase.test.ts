import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exampleReimbursementPolicy } from "../../../../tests/fixtures/reimbursement-test-policy";
import { runDealAnalyze } from "./analyze";
import { getFallbackPolicySnapshot } from "./policy/policy-snapshot";
import type { DealAnalyzeRequestV1 } from "./schemas/canonical-request";
import { validateDealAnalyzeRequestV1 } from "./schemas/validate-deal-analyze-request";

// Deliberately fictional inputs and schedule. These tests exercise the mechanism,
// not production policy, and they cannot run using developer/deployment settings.
const configKey = "T1F_REIMBURSEMENT_POLICY_V1";
beforeEach(() => { vi.stubEnv(configKey, JSON.stringify(exampleReimbursementPolicy)); });
afterEach(() => { vi.unstubAllEnvs(); });

function request() {
  return {
    schemaVersion: "deal_analyze.v1",
    deal: { purpose: "refinance", productType: "bridge_refinance", termMonths: null,
      payoffAmount: 100_000, rehabBudget: 50_000 },
    borrower: { experienceTier: "1", fico: 735 },
    property: { arv: 400_000 }, programContext: { scenario: "delayed_purchase_rehab" },
    assumptions: { delayedPurchase: { purchaseDate: "2026-09-02", applicationDate: "2026-12-08",
      purchasePrice: 200_000, assignmentFees: 2_000, sellerConcessions: 3_000, eligibleAcquisitionCosts: 1_000,
      paidImprovements: 20_000, ongoingRehab: true, remainingRehabCost: 50_000, existingLender: "other" } },
  } satisfies DealAnalyzeRequestV1;
}

describe("reimbursement analysis with a fictional schedule", () => {
  it("returns closing and reserved amounts separately and does not use payoff to increase sizing", async () => {
    const req = request();
    expect(validateDealAnalyzeRequestV1(req).ok).toBe(true);
    const out = await runDealAnalyze(req);
    expect(out.loan).toMatchObject({ termMonths: 14, amount: 184_200, delayedPurchaseCostBasis: 220_000,
      acquisitionLoanAmount: 134_200, rehabLoanAmount: 50_000, initialLtcPercent: 61, arvLtv: 46.05 });
    expect(out.pricing).toMatchObject({ status: "indicative", noteRatePercent: null });
    expect(out.cashToClose.estimatedTotal).toBeNull();
    req.deal.payoffAmount = 250_000;
    expect((await runDealAnalyze(req)).loan.amount).toBe(184_200);
    req.property.arv = 300_000;
    expect((await runDealAnalyze(req)).loan).toMatchObject({ amount: 174_000, acquisitionLoanAmount: 124_000, rehabLoanAmount: 50_000 });
  });
  it("uses the configured category, honors requested dollars and keeps the full reserve", async () => {
    const req = request(); req.borrower.experienceTier = "2";
    expect((await runDealAnalyze(req)).loan.acquisitionLoanAmount).toBe(92_400);
    const out = await runDealAnalyze({ ...req, deal: { ...req.deal, requestedLoanAmount: 100_000 } });
    expect(out.loan).toMatchObject({ acquisitionLoanAmount: 50_000, rehabLoanAmount: 50_000 });
  });
  it("allows zero payoff without manufacturing a request, but rejects mismatched purpose and invalid amounts", async () => {
    const req = request(); req.deal.payoffAmount = 0;
    const checked = validateDealAnalyzeRequestV1(req);
    expect(checked.ok && checked.value.deal.payoffAmount).toBe(0);
    expect((await runDealAnalyze(req)).loan.amount).toBe(184_200);
    expect(validateDealAnalyzeRequestV1({ ...req, assumptions: {}, programContext: {} }).ok).toBe(false);
    expect(validateDealAnalyzeRequestV1({ ...req, programContext: {} }).ok).toBe(false);
    expect(validateDealAnalyzeRequestV1({ ...req, deal: { ...req.deal, requestedLoanAmount: -1 } }).ok).toBe(false);
  });
  it("keeps cents below the cap and never books self-funded work as principal", async () => {
    const req = request(); req.deal.rehabBudget = 0; req.assumptions.delayedPurchase.purchasePrice = 200_000.01;
    expect((await runDealAnalyze(req)).loan).toMatchObject({ amount: 134_200, rehabLoanAmount: 0 });
  });
  it("applies the configured dollar cap before reserving future funds", async () => {
    const req = request(); req.assumptions.delayedPurchase.purchasePrice = 3_000_000; req.property.arv = 4_000_000;
    expect((await runDealAnalyze(req)).loan).toMatchObject({ amount: 960_000, acquisitionLoanAmount: 910_000 });
    req.property.arv = 120_000;
    expect((await runDealAnalyze(req)).loan.amount).toBeUndefined();
  });
  it.each<[(req: ReturnType<typeof request>) => void]>([
    [r => { r.assumptions.delayedPurchase.purchaseDate = "2026-09-01"; }],
    [r => { r.assumptions.delayedPurchase.purchaseDate = "2026-12-09"; }],
    [r => { r.assumptions.delayedPurchase.purchaseDate = "2026-11-31"; }],
    [r => { r.assumptions.delayedPurchase.paidImprovements = -1; }],
    [r => { r.assumptions.delayedPurchase.eligibleAcquisitionCosts = NaN; }],
    [r => { r.assumptions.delayedPurchase.sellerConcessions = 999_999; }],
    [r => { r.assumptions.delayedPurchase.existingLender = ""; }],
    [r => { r.borrower.experienceTier = "unlisted"; }],
    [r => { r.borrower.fico = 614; }],
    [r => { r.borrower.experienceTier = "2"; r.deal.rehabBudget = 0; }],
    [r => { r.deal.rehabBudget = 25_000; }],
    [r => { r.deal.rehabBudget = r.assumptions.delayedPurchase.remainingRehabCost = 2_399.99; }],
    [r => { r.deal.rehabBudget = r.assumptions.delayedPurchase.remainingRehabCost = 800_000; }],
    [r => { r.property.arv = 40_000; }],
    [r => { r.deal.payoffAmount = 0.001; }],
  ])("holds unsupported or invalid inputs without standard refinance fallback %#", async mutate => {
    const req = request(); mutate(req);
    const out = await runDealAnalyze(req);
    expect(out.pricing.status).toBe("needs_review");
    expect(out.loan.amount).toBeUndefined(); expect(out.loan.acquisitionLoanAmount).toBeUndefined();
    expect(out.analysis.flags[0].code).toBe("DELAYED_PURCHASE_REVIEW");
  });
  it.each(["", "{}", "[]", "not-json"])("withholds amounts when configuration is missing or malformed %#", async config => {
    vi.stubEnv(configKey, config);
    const out = await runDealAnalyze(request());
    expect(out.pricing.status).toBe("needs_review");
    expect(out.loan.amount).toBeUndefined();
    expect(JSON.stringify(out)).not.toContain(configKey);
  });
  it("applies known rate and fee inputs and holds an inconsistent published schedule", async () => {
    const req = request(); const policy = getFallbackPolicySnapshot();
    policy.rates = { noteRatePercent: 8.13, marginBps: null, discountPoints: null, lockDays: null };
    expect((await runDealAnalyze(req, { policySnapshot: policy })).pricing.noteRatePercent).toBe(8.13);
    const manual = { ...req, assumptions: { ...req.assumptions, noteRatePercent: 7.73, originationPointsPercent: 0.31, originationFlatFee: 715 } };
    const out = await runDealAnalyze(manual, { policySnapshot: policy });
    expect(out.pricing.noteRatePercent).toBe(7.73); expect(out.loan).toMatchObject({ amount: 184_200, originationPointsPercent: 0.31, originationFlatFee: 715 });
    policy.calculator.purchaseTierRules = { "1": { initialAdvancePct: 0.56, maxArvLtvPct: 0.52, rehabAdvancePct: 1 } };
    expect((await runDealAnalyze(req, { policySnapshot: policy })).loan.amount).toBeUndefined();
  });
});
