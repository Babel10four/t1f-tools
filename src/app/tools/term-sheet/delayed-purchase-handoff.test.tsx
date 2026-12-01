import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDealAnalyze } from "@/lib/engines/deal/analyze";
import type { DealAnalyzeRequestV1 } from "@/lib/engines/deal/schemas/canonical-request";
import { DEFAULT_DEAL_FORM_FIELDS, DEAL_FORM_SESSION_STORAGE_KEY } from "../shared/deal-form-session";
import { TermSheetGeneratorClient } from "./term-sheet-generator-client";

const submissions: DealAnalyzeRequestV1[] = [];
const recentPurchase = () => screen.getByRole("radio", { name: /reimbursing a recent purchase/i });
const standardRefinance = () => screen.getByRole("radio", { name: /standard refinance/i });

beforeEach(() => {
  submissions.length = 0;
  sessionStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as DealAnalyzeRequestV1;
    submissions.push(body);
    return Response.json(await runDealAnalyze(body));
  }));
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

function expectHandoffOnly() {
  expect(recentPurchase()).toBeVisible();
  expect(recentPurchase()).toBeChecked();
  const review = within(screen.getByRole("region", { name: /Pricing team/i }));
  expect(review.getByText(/purchase date and purchase price/i)).toBeVisible();
  expect(review.getByText(/rehab costs already paid/i)).toBeVisible();
  expect(review.getByText(/existing loan payoff/i)).toBeVisible();
  expect(review.getByText(/requested proceeds/i)).toBeVisible();
  expect(screen.queryByRole("button", { name: /generate preview|update preview/i })).not.toBeInTheDocument();
  expect(screen.queryByTestId("ts-preview")).not.toBeInTheDocument();
  expect(screen.queryByTestId("ts-export-bar")).not.toBeInTheDocument();
  expect(screen.queryByTestId("pricing-comparison")).not.toBeInTheDocument();
  expect(screen.queryByText("Compare another offer")).not.toBeInTheDocument();
}

describe("recent purchase reimbursement handoff", () => {
  it("suspends an existing quote, blocks implicit form submission, and requires a fresh quote on return", async () => {
    // Older refinance drafts already contain the canonical total (including funded rehab).
    sessionStorage.setItem(DEAL_FORM_SESSION_STORAGE_KEY, JSON.stringify({
      flow: "refinance",
      fields: {
        ...DEFAULT_DEAL_FORM_FIELDS,
        payoffAmount: "700000",
        requestedLoanAmount: "900000",
        rehabBudget: "200000",
        asIsValue: "1000000",
        arv: "1400000",
        experienceTier: "1",
        noteRatePercent: "10",
        refinanceScenario: "refinance_seasoned",
      },
    }));
    render(<TermSheetGeneratorClient />);
    expect(standardRefinance()).toBeChecked();
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    expect(await screen.findByTestId("ts-preview")).toBeVisible();
    expect(submissions[0]).toMatchObject({ deal: { payoffAmount: 700000, requestedLoanAmount: 900000 }, programContext: { scenario: "refinance_seasoned" } });

    fireEvent.click(recentPurchase());
    expectHandoffOnly();
    fireEvent.submit(screen.getByTestId("ts-form"));
    expect(submissions).toHaveLength(1);

    fireEvent.click(standardRefinance());
    expect(screen.getByTestId("ts-refi-payoff")).toHaveValue("700000");
    expect(screen.getByTestId("ts-refi-rehab")).toHaveValue("200000");
    expect(screen.queryByTestId("ts-preview")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ts-export-bar")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    expect(await screen.findByTestId("ts-export-bar")).toBeVisible();
    expect(submissions).toEqual([submissions[0], submissions[0]]);
  });

  it("resumes a reimbursement handoff even after an immediate refresh", () => {
    const view = render(<TermSheetGeneratorClient />);
    fireEvent.click(screen.getByTestId("ts-flow-refinance"));
    fireEvent.click(recentPurchase());
    view.unmount();
    render(<TermSheetGeneratorClient />);
    expectHandoffOnly();
    fireEvent.submit(screen.getByTestId("ts-form"));
    expect(submissions).toEqual([]);
  });

  it("allows a new purchase quote after leaving the handoff", async () => {
    render(<TermSheetGeneratorClient />);
    fireEvent.click(screen.getByTestId("ts-flow-refinance"));
    fireEvent.click(recentPurchase());
    fireEvent.click(screen.getByTestId("ts-flow-purchase"));
    fireEvent.change(screen.getByTestId("ts-purchase-price"), { target: { value: "100000" } });
    fireEvent.change(screen.getByTestId("ts-purchase-rehab"), { target: { value: "25000" } });
    fireEvent.change(screen.getByTestId("ts-purchase-arv"), { target: { value: "200000" } });
    fireEvent.change(screen.getByRole("textbox", { name: /^experience tier/i }), { target: { value: "1" } });
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    expect(submissions).toHaveLength(1);
    expect(await screen.findByTestId("ts-preview")).toBeVisible();
    expect(submissions[0].deal).toMatchObject({ purpose: "purchase", productType: "bridge_purchase", purchasePrice: 100000 });
    expect(submissions[0].programContext).toBeUndefined();
  });

  it("discards a late analysis after switching to reimbursement and back before it resolves", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const originalFetch = fetch;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      const response = await originalFetch(url, init);
      await gate;
      return response;
    }));
    render(<TermSheetGeneratorClient />);
    fireEvent.click(screen.getByTestId("ts-flow-refinance"));
    fireEvent.change(screen.getByTestId("ts-refi-payoff"), { target: { value: "563700" } });
    fireEvent.change(screen.getByTestId("ts-refi-asis"), { target: { value: "800000" } });
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    expect(screen.getByTestId("ts-submitting")).toBeVisible();
    fireEvent.click(recentPurchase());
    expectHandoffOnly();
    fireEvent.click(standardRefinance());
    await act(async () => { release(); });
    expect(screen.queryByTestId("ts-preview")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ts-export-bar")).not.toBeInTheDocument();
    expect(submissions).toHaveLength(1);
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    expect(await screen.findByTestId("ts-preview")).toBeVisible();
    expect(submissions).toHaveLength(2);
  });

  it("starts a clean deal after clearing a reimbursement handoff", () => {
    render(<TermSheetGeneratorClient />);
    fireEvent.click(screen.getByTestId("ts-flow-refinance"));
    fireEvent.change(screen.getByTestId("ts-refi-payoff"), { target: { value: "563700" } });
    fireEvent.click(recentPurchase());
    fireEvent.click(screen.getByRole("button", { name: /start new deal/i }));
    expect(screen.getByTestId("ts-flow-purchase")).toBeChecked();
    fireEvent.click(screen.getByTestId("ts-flow-refinance"));
    expect(standardRefinance()).toBeChecked();
    expect(recentPurchase()).not.toBeChecked();
    expect(screen.getByTestId("ts-refi-payoff")).toHaveValue("");
    expect(submissions).toEqual([]);
  });
});
