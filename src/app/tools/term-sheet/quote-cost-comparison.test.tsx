/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { trackSalesEvent } from "@/lib/analytics/sales-engagement";
import { runDealAnalyze } from "@/lib/engines/deal/analyze";
import { getFallbackPolicySnapshot } from "@/lib/engines/deal/policy/policy-snapshot";
import { buildDealAnalyzeRequest, type LoanAssistantFields } from "../loan-structuring-assistant/build-deal-analyze-request";
import { DEFAULT_DEAL_FORM_FIELDS } from "../shared/deal-form-session";
import { downloadPricingComparisonPdf } from "./pricing-comparison-pdf";
import { PricingComparisonPanel } from "./pricing-comparison-panel";
import type { StandardQuote } from "./standard-quote";

vi.mock("@/lib/analytics/sales-engagement", () => ({ trackSalesEvent: vi.fn() }));
vi.mock("./pricing-comparison-pdf", () => ({ downloadPricingComparisonPdf: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function sample(overrides: Partial<LoanAssistantFields> = {}, refinance = false): Promise<StandardQuote> {
  const fields = {
    ...DEFAULT_DEAL_FORM_FIELDS,
    purchasePrice: "200000", rehabBudget: "50000", requestedLoanAmount: "230000", arv: "280000",
    termMonths: "12", experienceTier: "1", fico: "740", closingDate: "2026-12-15",
    noteRatePercent: "9", originationPointsPercent: "0.5", originationFlatFee: "1195", ...overrides,
  };
  const built = buildDealAnalyzeRequest(refinance ? "refinance" : "purchase", fields);
  if (!built.ok) throw new Error(built.clientHint);
  const response = await runDealAnalyze(built.request, { policySnapshot: getFallbackPolicySnapshot() });
  return { fields, request: built.request, response };
}

const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const loadQuote = () => click("Use current T1F quote");
const ourSide = () => within(screen.getByRole("group", { name: "Current T1F quote" }));
const other = () => within(screen.getByRole("group", { name: "Other offer" }));
const confirm = () => screen.getByLabelText(/I reviewed both offers/);
const pdf = () => screen.getByTestId("pc-download-pdf");
const copy = () => screen.getByTestId("pc-copy-email");
const type = (node: HTMLElement, value: string) => fireEvent.change(node, { target: { value } });
const enter = (field: string, value: string) => type(other().getByLabelText(field), value);
const fill = () => {
  for (const [label, value] of [
    ["Acquisition funding ($)", "170000"], ["Rehab holdback ($)", "40000"],
    ["Rate (%)", "8.5"], ["Points (%)", "1"], ["Lender fee ($)", "0"],
    ["Loan duration (months)", "12"], ["Interest method", "non_dutch"],
  ]) enter(label, value);
};

describe("cost comparison with a selected quote", () => {
  it("uses the capped split, independent offers and a reviewed draw, counting only completed comparisons", async () => {
    render(<PricingComparisonPanel activeQuote={await sample()} />);
    type(screen.getByTestId("pc-comp-rate"), "55");
    loadQuote();
    for (const [key, value] of [
      ["Acquisition funding ($)", "160000"], ["Rehab holdback ($)", "50000"], ["Rate (%)", "9"],
      ["Points (%)", "0.5"], ["Lender fee ($)", "1195"], ["Loan duration (months)", "12"],
    ]) {
      expect(ourSide().getByLabelText(key)).toHaveValue(value);
      expect(ourSide().getByLabelText(key)).toHaveAttribute("readonly");
      expect(other().getByLabelText(key)).toHaveValue("");
    }
    expect(other().getByLabelText("Interest method")).toHaveValue("");
    expect(confirm()).toBeDisabled();
    fill();
    expect(copy()).toBeDisabled();
    expect(pdf()).toBeDisabled();
    fireEvent.click(confirm());
    expect(trackSalesEvent).not.toHaveBeenCalled();
    click("Compare offers");
    expect(screen.getByTestId("pc-pricing-gap")).toHaveTextContent("Other offer costs $645 less over 12 months");
    fireEvent.click(pdf());
    const data = vi.mocked(downloadPricingComparisonPdf).mock.calls[0][0];
    expect(data.averageDrawPercent).toBe(50);
    expect(data.result.t1f).toMatchObject({ totalLoanAmount: 210000, acquisitionLoanAmount: 160000, interestBase: 185000, totalInterestPointsFees: 18895 });
    expect(data.result.competitor).toMatchObject({ totalLoanAmount: 210000, acquisitionLoanAmount: 170000, interestBase: 190000, totalInterestPointsFees: 18250 });
    click("Compare offers");
    expect(vi.mocked(trackSalesEvent).mock.calls).toEqual([["competitor"]]);
    type(screen.getByLabelText("Assumed average rehab drawn (%)"), "35");
    expect(confirm()).not.toBeChecked();
    expect(screen.queryByTestId("pc-pricing-gap")).toBeNull();
    expect(pdf()).toBeDisabled();
    expect(copy()).toBeDisabled();
    enter("Interest method", "dutch");
    fireEvent.click(confirm());
    click("Compare offers");
    fireEvent.click(pdf());
    expect(vi.mocked(downloadPricingComparisonPdf).mock.calls[1][0].result.competitor.interestBase).toBe(224000);
    click("Return to manual entry");
    expect(screen.getByTestId("pc-comp-rate")).toHaveValue("55");
  });

  it("expires immediately when changing options or invalidating the preview, even when returning to the original", async () => {
    const original = await sample();
    const alternative = await sample({ requestedLoanAmount: "200000" });
    const panel = render(<PricingComparisonPanel activeQuote={original} />);
    loadQuote();
    fill();
    fireEvent.click(confirm());
    click("Compare offers");
    expect(copy()).toBeEnabled();
    panel.rerender(<PricingComparisonPanel activeQuote={alternative} />);
    expect(screen.queryByTestId("pc-download-pdf")).toBeNull();
    panel.rerender(<PricingComparisonPanel activeQuote={original} />);
    expect(screen.queryByTestId("pc-copy-email")).toBeNull();
    panel.rerender(<PricingComparisonPanel activeQuote={alternative} />);
    loadQuote();
    expect(ourSide().getByLabelText("Acquisition funding ($)")).toHaveValue("150000");
    expect(other().getByLabelText("Rate (%)")).toHaveValue("");
    panel.rerender(<PricingComparisonPanel />);
    expect(screen.queryByText("Use current T1F quote")).toBeNull();
    expect(screen.queryByTestId("pc-download-pdf")).toBeNull();
  });

  it("requires actual missing pricing, coherent funding and matching terms", async () => {
    const quote = await sample();
    quote.response.loan.originationFlatFee = undefined;
    render(<PricingComparisonPanel activeQuote={quote} />);
    loadQuote();
    fill();
    const fee = ourSide().getByLabelText("Lender fee ($)");
    expect(fee).toHaveValue("");
    expect(confirm()).toBeDisabled();
    type(fee, "0");
    expect(confirm()).toBeEnabled();
    const inputs = other();
    const review = confirm();
    for (const [key, value, restore] of [
      ["Interest method", "", "dutch"], ["Rate (%)", "not known", "9"],
      ["Loan duration (months)", "6", "12"], ["Rehab holdback ($)", "-10", "0"],
      ["Acquisition funding ($)", "200001", "170000"], ["Lender fee ($)", "", "0"],
    ]) {
      const input = inputs.getByLabelText(key);
      type(input, value);
      expect(review).toBeDisabled();
      type(input, restore);
      expect(review).toBeEnabled();
    }
    expect(trackSalesEvent).not.toHaveBeenCalled();
  });

  it("imports initial funds, not the payoff, for a refinance and excludes reimbursement", async () => {
    const quote = await sample({
      requestedLoanAmount: "560000", asIsValue: "800000", payoffAmount: "563700",
      borrowingRehabFunds: "no", rehabBudget: "0",
    }, true);
    const panel = render(<PricingComparisonPanel activeQuote={quote} />);
    loadQuote();
    expect(ourSide().getByLabelText("Initial funds ($)")).toHaveValue("560000");
    expect(ourSide().getByLabelText("Rehab holdback ($)")).toHaveValue("0");
    expect(other().getByLabelText("Initial funds ($)")).toHaveValue("");
    panel.rerender(<PricingComparisonPanel activeQuote={{ ...quote, request: {
      ...quote.request, programContext: { scenario: "delayed_purchase_rehab" },
    } }} />);
    expect(screen.queryByText("Use current T1F quote")).toBeNull();
  });
});
