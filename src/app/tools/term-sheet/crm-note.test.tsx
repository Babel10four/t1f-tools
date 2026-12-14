import { createRef } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runDealAnalyze } from "@/lib/engines/deal/analyze";
import { getFallbackPolicySnapshot } from "@/lib/engines/deal/policy/policy-snapshot";
import { buildDealAnalyzeRequest, type LoanAssistantFields } from "../loan-structuring-assistant/build-deal-analyze-request";
import { DEFAULT_DEAL_FORM_FIELDS } from "../shared/deal-form-session";
import { CrmNote } from "./crm-note";
import { crmQuoteSummary } from "./crm-note-summary";
import type { StandardQuote } from "./standard-quote";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function sample(overrides: Partial<LoanAssistantFields> = {}, refinance = false): Promise<StandardQuote> {
  const fields = {
    ...DEFAULT_DEAL_FORM_FIELDS,
    purchasePrice: "200000", rehabBudget: "50000", requestedLoanAmount: "230000", arv: "280000",
    termMonths: "12", experienceTier: "1", fico: "740", closingDate: "2026-12-15",
    noteRatePercent: "9", originationPointsPercent: "0.5", originationFlatFee: "1195",
    collateralPropertyAddress: "Private Lane", ...overrides,
  };
  const built = buildDealAnalyzeRequest(refinance ? "refinance" : "purchase", fields);
  if (!built.ok) throw new Error(built.clientHint);
  const response = await runDealAnalyze(built.request, { policySnapshot: getFallbackPolicySnapshot() });
  return { fields, request: built.request, response };
}

const button = (name: string) => screen.getByRole("button", { name });
const preview = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "CRM note preview" });
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("Internal CRM recap", () => {
  it("requires explicit selections, retains the preview, copies only reviewed text and reports just a successful copy", async () => {
    const user = userEvent.setup();
    const quote = await sample();
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    const store = vi.spyOn(Storage.prototype, "setItem");
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    const editRef = createRef<boolean>();
    render(<CrmNote quote={quote} editRef={editRef} />);
    await user.tab();
    expect(button("Copy CRM note")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(editRef.current).toBe(false);
    expect(button("Copy note")).toBeDisabled();
    expect(preview().value).not.toMatch(/Borrower concern|Next step|740|Private Lane|margin|policy|underwriting|tier/i);
    change("Borrower concern", "Cash to close");
    expect(editRef.current).toBe(true);
    expect(button("Copy note")).toBeDisabled();
    change("Next step", "Awaiting purchase contract and rehab scope");
    fireEvent.click(button("Hide CRM note"));
    fireEvent.click(button("Copy CRM note"));
    expect(preview().value).toBe([
      "Deal: Purchase with rehab", "Purchase price: $200,000", "Rehab budget: $50,000", "ARV: $280,000",
      "Requested: $230,000", "Quoted (indicative): $210,000", "Toward purchase: $160,000", "Rehab reserve: $50,000",
      "Term: 12 months", "Note rate: 9%", "Lender points: 0.5%", "Lender fee: $1,195",
      "Purchase gap before fees and interest: $40,000",
      "Estimated cash to close: $44,125 (excludes title, insurance and other third-party costs)",
      "Borrower concern: Cash to close", "Next step: Awaiting purchase contract and rehab scope",
    ].join("\n"));
    expect(fetch).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    await user.click(button("Copy note"));
    expect(write.mock.calls).toEqual([[preview().value]]);
    expect(screen.getByRole("status")).toHaveTextContent("Note copied");
    expect(editRef.current).toBe(false);
    expect(fetch.mock.calls).toEqual([["/api/deal/engagement", expect.objectContaining({ body: JSON.stringify({ event: "crm" }) })]]);
    expect(store).not.toHaveBeenCalled();
    change("Next step", "Follow up on terms");
    expect(editRef.current).toBe(true);
    expect(screen.getByRole("status")).not.toHaveTextContent("Note copied");
  });

  it("does not log or persist a failed copy or unknown text, resets on a quote switch", async () => {
    userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Denied"));
    const quote = await sample();
    const option = await sample({ requestedLoanAmount: "200000" });
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { rerender } = render(<CrmNote key="a" quote={quote} />);
    fireEvent.click(button("Copy CRM note"));
    change("Borrower concern", "None raised");
    change("Next step", "Other");
    change("Custom next step", "   ");
    expect(button("Copy note")).toBeDisabled();
    change("Custom next step", "Call back on Tuesday");
    fireEvent.click(button("Copy note"));
    await waitFor(() => expect(preview()).toHaveFocus());
    expect(preview().selectionEnd).toBe(preview().value.length);
    expect(screen.getByRole("status")).toHaveTextContent("Clipboard unavailable");
    expect(write.mock.calls[0][0]).toContain("Borrower concern: None raised\nNext step: Call back on Tuesday");
    expect(fetch).not.toHaveBeenCalled();
    rerender(<CrmNote key="b" quote={option} />);
    fireEvent.click(button("Copy CRM note"));
    expect(preview().value).toContain("Estimated cash to close: $53,957.50");
    expect(preview().value).not.toMatch(/Tuesday|230,000|210,000/);
    expect(button("Copy note")).toBeDisabled();
  });

  it("separates excess refinance proceeds from costs and does not invent missing funds or pricing", async () => {
    const quote = await sample({ requestedLoanAmount: "560000", payoffAmount: "545000", asIsValue: "800000",
      arv: "", rehabBudget: "0", borrowingRehabFunds: "no" }, true);
    const text = crmQuoteSummary(quote);
    expect(text).toContain("Deal: Refinance\nPayoff: $545,000");
    expect(text).toContain("Excess over payoff before fees and interest: $15,000");
    expect(text).toContain("Estimated costs before applying excess");
    expect(text).not.toMatch(/purchase|Estimated cash to close|ARV/i);
    const missing = await sample({ requestedLoanAmount: "560000", asIsValue: "800000", rehabBudget: "0",
      arv: "", borrowingRehabFunds: "no", noteRatePercent: "", originationFlatFee: "", originationPointsPercent: "" }, true);
    expect(crmQuoteSummary(missing)).not.toMatch(/Payoff:|Note rate|Lender|Estimated|shortfall|excess/);
  });

  it("does not expose a recap without a standard quote", async () => {
    const quote = await sample();
    const { rerender } = render(<CrmNote quote={{ ...quote, request: {
      ...quote.request, programContext: { scenario: "delayed_purchase_rehab" },
    } }} />);
    expect(screen.queryByRole("button")).toBeNull();
    delete quote.response.loan.amount;
    rerender(<CrmNote quote={quote} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
