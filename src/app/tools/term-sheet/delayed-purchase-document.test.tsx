import { fireEvent, render, screen, within, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DelayedPurchasePreview } from "./delayed-purchase-preview";
import { buildDelayedPurchaseDocument, delayedPurchaseDocumentText, type DelayedPurchasePreviewProps } from "./delayed-purchase-document";
import { createDelayedPurchasePdf } from "./delayed-purchase-document-pdf";

const synthetic: DelayedPurchasePreviewProps = {
  request: {
    schemaVersion: "deal_analyze.v1",
    deal: { purpose: "refinance", productType: "bridge_refinance", payoffAmount: 140000.25, rehabBudget: 50000, termMonths: null },
    property: { arv: 400000 }, programContext: { scenario: "delayed_purchase_rehab" },
  },
  response: {
    schemaVersion: "deal_analyze.v1", analysis: { status: "complete", flags: [] },
    loan: { purpose: "refinance", productType: "bridge_refinance", termMonths: 17, rehabBudget: 50000,
      acquisitionLoanAmount: 172000, rehabLoanAmount: 50000, amount: 222000, delayedPurchaseCostBasis: 250000,
      initialLtcPercent: 68.8, arvLtv: 55.5, originationPointsPercent: 0.35, originationFlatFee: 997 },
    pricing: { status: "indicative", noteRatePercent: 7.875, marginBps: null, discountPoints: null, lockDays: null },
    cashToClose: { status: "insufficient_inputs", estimatedTotal: null, items: [] }, risks: [],
  },
  metadata: { internalDealLabel: "", counterpartyLabel: "", propertyLabel: "123 Example Street", preparedBy: "", preparedDate: "2026-12-08" },
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("puts the same payoff, reserve, proceeds, terms and disclosures on screen, clipboard and PDF", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  render(<DelayedPurchasePreview {...synthetic} />);
  const view = within(screen.getByRole("article", { name: /indicative delayed-purchase/i }));
  const doc = buildDelayedPurchaseDocument(synthetic)!;
  const text = delayedPurchaseDocumentText(doc);
  const pdf = createDelayedPurchasePdf(doc);
  const rawPdf = pdf.output();
  expect(pdf.getNumberOfPages()).toBe(1);
  for (const line of [
    "Initial loan funds at closing: $172,000", "Existing loan payoff: $140,000.25",
    "Proceeds after payoff, before fees: $31,999.75", "Future rehab reserve: $50,000", "Total loan amount: $222,000",
    "Documented cost basis: $250,000", "Note rate: 7.875%", "Flat lender fee: $997", "Initial funds / cost basis: 68.8%",
  ]) {
    const [label, value] = line.split(": ");
    expect(view.getByText(label).nextElementSibling).toHaveTextContent(value);
    expect(text).toContain(line);
    expect(rawPdf).toContain(label);
    expect(rawPdf).toContain(value);
  }
  expect(rawPdf).toMatch(/does not constitute a commitment/);
  fireEvent.click(view.getByRole("button", { name: /copy terms summary/i }));
  expect(await view.findByText("Terms copied.")).toBeVisible();
  expect(writeText).toHaveBeenCalledWith(text);
});

it("shows a payoff shortfall, never netting future rehab against debt or assuming missing fees are zero", () => {
  const text = delayedPurchaseDocumentText(buildDelayedPurchaseDocument({
    ...synthetic,
    request: { ...synthetic.request, deal: { ...synthetic.request.deal, payoffAmount: 202500.99 } },
    response: { ...synthetic.response,
      loan: { ...synthetic.response.loan, originationPointsPercent: 0, originationFlatFee: undefined },
      pricing: { ...synthetic.response.pricing, noteRatePercent: null } },
  })!);
  expect(text).toContain("Cash needed toward payoff, before fees: $30,500.99");
  expect(text).not.toContain("Proceeds after payoff");
  expect(text).toContain("Note rate: Not quoted");
  expect(text).toContain("Origination points: 0%");
  expect(text).toContain("Flat lender fee: Not quoted");
  expect(text).not.toContain("monthly interest");
});

it("withholds all exports for a non-delayed or incomplete analysis and inconsistent allocations", () => {
  expect(buildDelayedPurchaseDocument({ ...synthetic, request: { ...synthetic.request, programContext: undefined } })).toBeNull();
  expect(buildDelayedPurchaseDocument({ ...synthetic, response: { ...synthetic.response, loan: { ...synthetic.response.loan, amount: 120000 } } })).toBeNull();
  render(<DelayedPurchasePreview {...synthetic} response={{ ...synthetic.response, pricing: { ...synthetic.response.pricing, status: "needs_review" } }} />);
  expect(screen.getByRole("alert")).toHaveTextContent("No term sheet");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
