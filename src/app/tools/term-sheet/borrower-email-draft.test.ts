import { describe, expect, it } from "vitest";
import { runDealAnalyze } from "@/lib/engines/deal/analyze";
import { getFallbackPolicySnapshot } from "@/lib/engines/deal/policy/policy-snapshot";
import { buildDealAnalyzeRequest, type LoanAssistantFields } from "../loan-structuring-assistant/build-deal-analyze-request";
import { DEFAULT_DEAL_FORM_FIELDS } from "../shared/deal-form-session";
import { buildDelayedBorrowerEmail, buildStandardBorrowerEmail, followUpItems } from "./borrower-email-draft";
import { buildDelayedPurchaseDocument, type DelayedPurchasePreviewProps } from "./delayed-purchase-document";

const metadata = {
  internalDealLabel: "PRIVATE DEAL CODE", counterpartyLabel: "INTERNAL CONTACT",
  propertyLabel: "123 Example Lane", preparedBy: "Sample Rep", preparedDate: "2026-12-11",
};
async function quote(flow: "purchase" | "refinance", fields: Partial<LoanAssistantFields>) {
  const built = buildDealAnalyzeRequest(flow, { ...DEFAULT_DEAL_FORM_FIELDS, ...fields });
  if (!built.ok) throw new Error(built.clientHint);
  return runDealAnalyze(built.request, { policySnapshot: getFallbackPolicySnapshot() });
}
const purchase = (arv: string) => quote("purchase", {
  purchasePrice: "200000", rehabBudget: "50000", borrowingRehabFunds: "yes", requestedLoanAmount: "230000",
  termMonths: "12", noteRatePercent: "9.125", experienceTier: "1", fico: "740", arv,
});

describe("borrower email from a generated term sheet", () => {
  it("changes the ask, never the loan, across the five follow-up goals", async () => {
    const result = await purchase("280000");
    for (const [objective, ask] of [
      ["initial", "fit your plans"], ["ready", "get started"], ["shopping", "other offer"],
      ["cash", "bring to closing"], ["reminder", "still planning"],
    ] as const) {
      const draft = buildStandardBorrowerEmail(metadata, result, { objective, items: [] })!;
      expect(draft.body).toContain(ask);
      expect(draft.body).toContain("Indicative total loan: $210,000");
      expect(draft.body).toContain("non-binding");
      expect(draft.body).not.toMatch(/•|\$230,000|PRIVATE DEAL CODE|INTERNAL CONTACT/);
    }
    expect(followUpItems("refinance", false)).not.toContain("Purchase contract");
    expect(followUpItems("purchase", false)).not.toContain("Rehab scope and budget");
    expect(followUpItems("delayed", true)).toContain("Rehab scope and budget");
  });

  it.each([
    { arv: "400000", total: "$230,000", acquisition: "$180,000" },
    { arv: "280000", total: "$210,000", acquisition: "$160,000" },
  ])("quotes the actual split for the sample purchase with ARV $arv", async ({ arv, total, acquisition }) => {
    const email = buildStandardBorrowerEmail(metadata, await purchase(arv))!;
    expect(email.subject).toContain("Indicative purchase terms for 123 Example Lane");
    expect(email.body).toContain(`Indicative total loan: ${total}`);
    expect(email.body).toContain(`Toward the purchase at closing: ${acquisition}`);
    expect(email.body).toContain("Reserved for future rehab draws: $50,000");
    expect(email.body).toContain("Loan term: 12 months");
    expect(email.body).toContain("Note rate: 9.125%");
    expect(email.body).toContain("non-binding and subject to underwriting");
    expect(email.body).toMatch(/Thanks,\nSample Rep$/);
    expect(email.body).not.toMatch(/PRIVATE DEAL CODE|INTERNAL CONTACT|policy|fico|tier 1\b|margin|attached|cash to close/i);
    if (arv === "280000") expect(email.body).not.toContain("$230,000");
  });

  it("withholds a draft when no quote was sized, even when the request has an amount", async () => {
    const result = await purchase("40000");
    expect(result.loan.amount).toBeUndefined();
    expect(buildStandardBorrowerEmail(metadata, result)).toBeNull();
    for (const amount of [undefined, 0, -1, NaN, Infinity]) {
      expect(buildStandardBorrowerEmail(metadata, { ...result, loan: { ...result.loan, requestedLoanAmount: 230000, amount } })).toBeNull();
    }
  });

  it("labels refinance closing funds as gross, and never substitutes missing terms or rehab budget", async () => {
    const result = await quote("refinance", {
      payoffAmount: "175000", asIsValue: "300000", requestedLoanAmount: "200000", rehabBudget: "30000",
    });
    const email = buildStandardBorrowerEmail({ ...metadata, propertyLabel: "", preparedBy: "" }, {
      ...result, loan: { ...result.loan, originationPointsPercent: 0, originationFlatFee: undefined, termMonths: null },
      pricing: { ...result.pricing, noteRatePercent: null },
    })!;
    expect(email.subject).toBe("Indicative refinance terms | Tier One Funding");
    expect(email.body).toContain("Indicative total loan: $200,000");
    expect(email.body).toContain("Initial funds at closing (before payoff and fees): $170,000");
    expect(email.body).toContain("Reserved for future rehab draws: $30,000");
    expect(email.body).toContain("Origination points: 0%");
    expect(email.body).not.toMatch(/Note rate:|Loan term:|Lender fee:|undefined|—/);
    expect(email.body).toMatch(/Thanks,\nTier One Funding$/);
    const missing = buildStandardBorrowerEmail(metadata, {
      ...result, loan: { ...result.loan, acquisitionLoanAmount: undefined, rehabLoanAmount: undefined },
    });
    expect(missing?.body).not.toMatch(/Initial funds|Reserved for future rehab/);
  });

  it("uses only the validated delayed-purchase sheet, preserves cents, and omits private context", () => {
    const props: DelayedPurchasePreviewProps = {
      request: {
        schemaVersion: "deal_analyze.v1", deal: { purpose: "refinance", productType: "bridge_refinance", payoffAmount: 130000, rehabBudget: 42000, termMonths: 12 },
        property: { arv: 400000 }, programContext: { scenario: "delayed_purchase_rehab" },
      },
      response: {
        schemaVersion: "deal_analyze.v1", analysis: { status: "complete", flags: [] },
        loan: { purpose: "refinance", productType: "bridge_refinance", amount: 222000.37, acquisitionLoanAmount: 180000.37,
          rehabLoanAmount: 42000, rehabBudget: 42000, delayedPurchaseCostBasis: 250000, termMonths: 12 },
        pricing: { status: "indicative", noteRatePercent: 8.875, marginBps: 973, discountPoints: null, lockDays: null },
        cashToClose: { status: "insufficient_inputs", estimatedTotal: null, items: [] }, risks: [],
      }, metadata,
    };
    const draft = buildDelayedBorrowerEmail(metadata, buildDelayedPurchaseDocument(props))!;
    expect(draft.subject).toContain("Indicative delayed-purchase refinance terms for 123 Example Lane");
    expect(draft.body).toContain("Indicative total loan: $222,000.37");
    expect(draft.body).toContain("Initial funds at closing (before payoff and fees): $180,000.37");
    expect(draft.body).toContain("Reserved for future rehab draws: $42,000");
    expect(draft.body).toContain("Note rate: 8.875%");
    expect(draft.body).not.toMatch(/PRIVATE DEAL CODE|INTERNAL CONTACT|cost basis|\$250,000|973|Not quoted|cash to close/i);
    const follow = buildDelayedBorrowerEmail(metadata, buildDelayedPurchaseDocument(props), {
      objective: "ready", items: ["Rehab scope and budget"],
    })!;
    expect(follow.body).toContain("• Rehab scope and budget");
    expect(follow.body).not.toMatch(/cost basis|\$250,000|margin|FICO|Purchase contract/i);
    const rejected = buildDelayedPurchaseDocument({
      ...props, response: { ...props.response, pricing: { ...props.response.pricing, status: "needs_review" } },
    });
    expect(buildDelayedBorrowerEmail(metadata, rejected)).toBeNull();
  });
});
