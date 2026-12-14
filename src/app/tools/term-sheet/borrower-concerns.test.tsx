import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { trackSalesEvent } from "@/lib/analytics/sales-engagement";
import { runDealAnalyze } from "@/lib/engines/deal/analyze";
import { getFallbackPolicySnapshot } from "@/lib/engines/deal/policy/policy-snapshot";
import { buildDealAnalyzeRequest, type LoanAssistantFields } from "../loan-structuring-assistant/build-deal-analyze-request";
import { DEFAULT_DEAL_FORM_FIELDS } from "../shared/deal-form-session";
import { BorrowerConcerns } from "./borrower-concerns";
import type { StandardQuote } from "./standard-quote";

vi.mock("@/lib/analytics/sales-engagement", () => ({ trackSalesEvent: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function sample(overrides: Partial<LoanAssistantFields> = {}, refinance = false): Promise<StandardQuote> {
  const fields = {
    ...DEFAULT_DEAL_FORM_FIELDS,
    purchasePrice: "200000", rehabBudget: "50000", requestedLoanAmount: "230000", arv: "280000",
    termMonths: "12", experienceTier: "1", fico: "740", closingDate: "2026-12-15",
    ...overrides,
  };
  const built = buildDealAnalyzeRequest(refinance ? "refinance" : "purchase", fields);
  if (!built.ok) throw new Error(built.clientHint);
  const response = await runDealAnalyze(built.request, { policySnapshot: getFallbackPolicySnapshot() });
  return { fields, request: built.request, response };
}

const picker = () => screen.getByRole("combobox", { name: "What did the borrower say?" });
const select = (topic: string) => fireEvent.change(picker(), { target: { value: topic } });
const panel = () => screen.getByRole("region", { name: "Borrower concerns" });

describe("Help me respond", () => {
  it("distinguishes the request shortfall, reserve and purchase gap; counts one action per selection", async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    render(<BorrowerConcerns quote={await sample()} onNext={onNext} />);
    expect(screen.getAllByRole("option")).toHaveLength(7);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(trackSalesEvent).not.toHaveBeenCalled();
    await user.tab();
    expect(picker()).toHaveFocus();
    await user.selectOptions(picker(), "short");
    expect(panel()).toHaveTextContent("$210,000 quote is $20,000 below the $230,000 request");
    expect(panel()).toHaveTextContent("$50,000 reserved for rehab");
    expect(panel()).toHaveTextContent("$160,000 toward the $200,000 purchase leaves $40,000 before fees and interest");
    await user.tab();
    expect(screen.getByRole("button", { name: "Compare T1F options" })).toHaveFocus();
    await user.keyboard("{Enter}{Enter}");
    expect(onNext).toHaveBeenCalledWith("options");
    select("");
    expect(vi.mocked(trackSalesEvent).mock.calls).toEqual([["concern", "short"], ["action", "short"]]);
    select("cash");
    fireEvent.click(screen.getByRole("button"));
    expect(vi.mocked(trackSalesEvent).mock.calls.slice(2)).toEqual([["concern", "cash"], ["action", "cash"]]);
  });

  it("shows stated costs against the quote, never the request, and routes to the relevant comparison", async () => {
    const onNext = vi.fn();
    const quote = await sample({ noteRatePercent: "9.125", originationPointsPercent: "1", originationFlatFee: "1195" });
    render(<BorrowerConcerns quote={quote} onNext={onNext} />);
    for (const topic of ["rate", "points"]) {
      select(topic);
      expect(panel()).toHaveTextContent("$210,000 loan · Rate: 9.125% · Points: 1% ($2,100) · Lender fee: $1,195");
      fireEvent.click(screen.getByRole("button", { name: "Compare estimated loan cost" }));
      expect(onNext).toHaveBeenLastCalledWith("cost");
    }
    for (const topic of ["leverage", "draw"]) {
      select(topic);
      fireEvent.click(screen.getByRole("button", { name: "Compare funding timing" }));
      expect(onNext).toHaveBeenLastCalledWith("timing");
    }
    expect(panel()).toHaveTextContent("reserves $50,000 for rehab. That doesn’t tell us when you can draw it.");
    expect(panel()).toHaveTextContent("confirmed available by the same cutoff");
  });

  it("omits the shortfall prompt when matched and does not invent omitted pricing", async () => {
    const quote = await sample({ requestedLoanAmount: "200000" });
    quote.response.pricing.noteRatePercent = null;
    render(<BorrowerConcerns quote={quote} onNext={vi.fn()} />);
    expect(screen.queryByRole("option", { name: /full amount/ })).not.toBeInTheDocument();
    select("cash");
    expect(panel()).toHaveTextContent("leaves $50,000 before fees");
    expect(panel()).toHaveTextContent("Cash-to-close estimate unavailable");
    select("rate");
    expect(panel()).toHaveTextContent("Rate: not quoted · Points: not quoted · Lender fee: not quoted");
  });

  it("does not offer funding timing on purchases without financed rehab", async () => {
    const quote = await sample({ rehabBudget: "0", borrowingRehabFunds: "no", requestedLoanAmount: "" });
    const onNext = vi.fn();
    render(<BorrowerConcerns quote={quote} onNext={onNext} />);
    expect(screen.queryByRole("option", { name: /full amount|upfront/ })).not.toBeInTheDocument();
    select("leverage");
    fireEvent.click(screen.getByRole("button", { name: "Compare T1F options" }));
    expect(onNext).toHaveBeenCalledWith("options");
  });

  it.each([
    ["563700", "leaves $3,700 before fees and interest", "Estimated cash to close:"],
    ["545000", "exceed the payoff by $15,000 before fees and interest", "Estimated costs before applying excess funds:"],
    ["", "Confirm the payoff", "Cash-to-close estimate unavailable"],
  ])("keeps refinance payoff %s separate from closing costs", async (payoffAmount, funding, estimate) => {
    const quote = await sample({ payoffAmount, requestedLoanAmount: "560000", asIsValue: "800000",
      rehabBudget: "0", borrowingRehabFunds: "no", noteRatePercent: "9.25" }, true);
    render(<BorrowerConcerns quote={quote} onNext={vi.fn()} />);
    expect(screen.queryByRole("option", { name: /100%|upfront/ })).not.toBeInTheDocument();
    select("cash");
    expect(panel()).toHaveTextContent(funding);
    expect(panel()).toHaveTextContent(estimate);
    expect(panel()).not.toHaveTextContent("purchase");
  });

  it("does not render on an unsized or delayed purchase result", async () => {
    const quote = await sample();
    const { rerender } = render(<BorrowerConcerns quote={{ ...quote, request: {
      ...quote.request, programContext: { scenario: "delayed_purchase_rehab" },
    } }} onNext={vi.fn()} />);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    delete quote.response.loan.amount;
    rerender(<BorrowerConcerns quote={quote} onNext={vi.fn()} />);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });
});
