import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { runDealAnalyze } from "@/lib/engines/deal/analyze";
import { getFallbackPolicySnapshot } from "@/lib/engines/deal/policy/policy-snapshot";
import { buildDealAnalyzeRequest, type LoanAssistantFields } from "../loan-structuring-assistant/build-deal-analyze-request";
import { DEFAULT_DEAL_FORM_FIELDS } from "../shared/deal-form-session";
import { ScenarioComparisonResults } from "./scenario-comparison-results";

afterEach(cleanup);

async function quote(flow: "purchase" | "refinance", requestedLoanAmount: string, edits: Partial<LoanAssistantFields> = {}) {
  const fields: LoanAssistantFields = {
    ...DEFAULT_DEAL_FORM_FIELDS,
    ...(flow === "purchase"
      ? { purchasePrice: "200000", rehabBudget: "50000", arv: "280000" }
      : { payoffAmount: "200000", asIsValue: "400000", borrowingRehabFunds: "no" }),
    requestedLoanAmount, termMonths: "12", fico: "740", experienceTier: "1",
    noteRatePercent: "9", originationPointsPercent: "0.5", originationFlatFee: "1195",
    closingDate: "2026-12-15", ...edits,
  };
  const built = buildDealAnalyzeRequest(flow, fields);
  if (!built.ok) throw new Error(built.clientHint);
  const request = built.request;
  const response = await runDealAnalyze(request, { policySnapshot: getFallbackPolicySnapshot() });
  return { fields, request, response };
}

function values(label: string) {
  const row = screen.getByRole("rowheader", { name: label }).parentElement!;
  return within(row).getAllByRole("cell").map(cell => cell.textContent?.replace(/^(Original|Option B)/, ""));
}

describe("same-deal scenario results", () => {
  it("compares the funded purchase, not the requested difference or the cash-to-close total", async () => {
    const original = await quote("purchase", "230000");
    const alternative = await quote("purchase", "200000");
    render(<ScenarioComparisonResults original={original} alternative={alternative} />);
    expect(values("Requested total")).toEqual(["$230,000", "$200,000"]);
    expect(values("Quoted loan")).toEqual(["$210,000", "$200,000"]);
    expect(values("Toward purchase")).toEqual(["$160,000", "$150,000"]);
    expect(values("Rehab reserve")).toEqual(["$50,000", "$50,000"]);
    expect(values("Purchase gap before fees")).toEqual(["$40,000", "$50,000"]);
    expect(values("Lender points")).toEqual(["0.5% ($1,050)", "0.5% ($1,000)"]);
    expect(values("Lender fee")).toEqual(["$1,195", "$1,195"]);
    // December 15: 17 days of per diem + first month on initial funds only.
    expect(values("Estimated cash to close")).toEqual(["$44,125", "$53,957.50"]);
    expect(screen.getByRole("status").textContent).toContain("$10,000 more toward the purchase before fees");
    expect(screen.getByRole("status").textContent).toContain("rehab reserve stays the same");
    expect(screen.getByRole("status").textContent).toContain("Estimated cash to close is $9,832.50 higher.");
  });

  it("recognizes an unchanged cap and distinguishes changes in rate, points, fees and term", async () => {
    const original = await quote("purchase", "230000");
    const alternative = await quote("purchase", "220000");
    const { rerender } = render(<ScenarioComparisonResults original={original} alternative={alternative} />);
    expect(screen.getByRole("status").textContent).toContain("Both requests produce the same loan amount.");
    expect(values("Quoted loan")).toEqual(["$210,000", "$210,000"]);
    const revised = await quote("purchase", "220000", {
      termMonths: "9", noteRatePercent: "9.125", originationPointsPercent: "0", originationFlatFee: "0",
    });
    rerender(<ScenarioComparisonResults original={original} alternative={revised} />);
    expect(screen.getByRole("status").textContent).toContain("term, rate, points, lender fee");
    expect(values("Note rate")).toEqual(["9%", "9.125%"]);
    expect(values("Lender points")).toEqual(["0.5% ($1,050)", "0% ($0)"]);
    expect(values("Lender fee")).toEqual(["$1,195", "$0"]);
  });

  it("does not treat surplus refinance proceeds as a negative shortfall or net closing costs", async () => {
    const original = await quote("refinance", "190000");
    const alternative = await quote("refinance", "205000");
    render(<ScenarioComparisonResults original={original} alternative={alternative} />);
    expect(values("Payoff shortfall before fees")).toEqual(["$10,000", "$0"]);
    expect(values("Excess over payoff before fees")).toEqual(["$0", "$5,000"]);
    expect(values("Estimated costs before applying excess")).toEqual(["$14,377.50", "$4,628.75"]);
    expect(screen.queryByText("Estimated cash to close")).toBeNull();
    expect(screen.getByRole("status").textContent).not.toContain("cash to close");
  });

  it("does not invent payoff, fees or cash estimates when omitted", async () => {
    const noPayoff = { payoffAmount: "", originationFlatFee: "", originationPointsPercent: "" };
    const original = await quote("refinance", "190000", noPayoff);
    const alternative = await quote("refinance", "200000", noPayoff);
    render(<ScenarioComparisonResults original={original} alternative={alternative} />);
    for (const label of ["Payoff shortfall before fees", "Estimated cash to close", "Lender points", "Lender fee"]) {
      expect(values(label)).toEqual(["—", "—"]);
    }
  });
});
