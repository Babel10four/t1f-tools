import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDealAnalyze } from "@/lib/engines/deal/analyze";
import type { DealAnalyzeRequestV1 } from "@/lib/engines/deal/schemas/canonical-request";
import { DEFAULT_DEAL_FORM_FIELDS, DEAL_FORM_SESSION_STORAGE_KEY } from "../shared/deal-form-session";
import { TermSheetGeneratorClient } from "./term-sheet-generator-client";
import { exampleReimbursementPolicy } from "../../../../tests/fixtures/reimbursement-test-policy";

const submissions: DealAnalyzeRequestV1[] = [];
const recentPurchase = () => screen.getByRole("radio", { name: /reimbursing a recent purchase/i });
const standardRefinance = () => screen.getByRole("radio", { name: /standard refinance/i });

beforeEach(() => {
  submissions.length = 0;
  sessionStorage.clear();
  vi.stubEnv("T1F_REIMBURSEMENT_POLICY_V1", JSON.stringify(exampleReimbursementPolicy));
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
  vi.unstubAllEnvs();
});

function expectDelayedEditorOnly() {
  expect(recentPurchase()).toBeVisible();
  expect(recentPurchase()).toBeChecked();
  const editor = within(screen.getByRole("form", { name: /delayed-purchase term sheet/i }));
  expect(editor.getByLabelText("Original purchase date")).toBeVisible();
  expect(editor.getByLabelText(/documented improvements already paid/i)).toBeVisible();
  expect(editor.getByLabelText(/existing loan payoff/i)).toBeVisible();
  expect(editor.getByRole("button", { name: /generate delayed-purchase term sheet/i })).toBeVisible();
  expect(screen.queryByRole("button", { name: /generate preview|update preview/i })).not.toBeInTheDocument();
  expect(screen.queryByTestId("ts-preview")).not.toBeInTheDocument();
  expect(screen.queryByTestId("ts-export-bar")).not.toBeInTheDocument();
  expect(screen.queryByTestId("pricing-comparison")).not.toBeInTheDocument();
  expect(screen.queryByText("Compare another offer")).not.toBeInTheDocument();
}

function openDelayed() {
  fireEvent.click(screen.getByTestId("ts-flow-refinance"));
  fireEvent.click(recentPurchase());
}
function change(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function validInputs() {
  change("Original purchase date", "2026-09-10");
  change("Application submission date", "2026-11-15");
  change(/documented purchase price/i, "$200,000.00");
  change(/improvements already paid/i, "20000");
  change("Remaining rehab", "financed");
  change(/cost of remaining rehab/i, "50000");
  change(/existing loan payoff/i, "100000");
  change("Who holds the existing loan?", "other");
  change(/after-repair value/i, "350000");
  change("Borrower experience tier", "Tier 1");
  change("Borrower FICO", "740");
}
const generate = () => fireEvent.click(screen.getByTestId("delayed-generate"));

describe("recent purchase reimbursement", () => {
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
    expectDelayedEditorOnly();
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

  it("resumes a reimbursement draft even after an immediate refresh", () => {
    const view = render(<TermSheetGeneratorClient />);
    fireEvent.click(screen.getByTestId("ts-flow-refinance"));
    fireEvent.click(recentPurchase());
    view.unmount();
    render(<TermSheetGeneratorClient />);
    expectDelayedEditorOnly();
    fireEvent.submit(screen.getByTestId("ts-form"));
    expect(submissions).toEqual([]);
  });

  it("allows a new purchase quote after leaving the delayed editor", async () => {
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
    expectDelayedEditorOnly();
    fireEvent.click(standardRefinance());
    await act(async () => { release(); });
    expect(screen.queryByTestId("ts-preview")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ts-export-bar")).not.toBeInTheDocument();
    expect(submissions).toHaveLength(1);
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    expect(await screen.findByTestId("ts-preview")).toBeVisible();
    expect(submissions).toHaveLength(2);
  });

  it("starts a clean deal after clearing a reimbursement draft", () => {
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

  it("generates through the rep entry point, keeps the full reserve separate, and removes stale exports", async () => {
    const first = render(<TermSheetGeneratorClient />);
    openDelayed();
    validInputs();
    generate();
    const preview = await screen.findByTestId("delayed-purchase-preview");
    expect(within(preview).getByRole("button", { name: "Download PDF" })).toBeVisible();
    // All arithmetic in this test uses the deliberately fictional CI schedule.
    expect(preview).toHaveTextContent("$134,200");
    expect(preview).toHaveTextContent("$50,000");
    expect(preview).toHaveTextContent("$184,200");
    expect(preview).toHaveTextContent("$34,200"); // after payoff, before costs
    expect(preview).toHaveTextContent("14 months");
    expect(fetch).toHaveBeenCalledWith("/api/deal/analyze", expect.objectContaining({ headers: expect.objectContaining({ "X-T1F-Tool-Key": "term_sheet" }) }));
    expect(submissions[0]).toMatchObject({
      programContext: { scenario: "delayed_purchase_rehab" },
      deal: { rehabBudget: 50000, payoffAmount: 100000 },
      assumptions: { delayedPurchase: { paidImprovements: 20000, remainingRehabCost: 50000, existingLender: "other" } },
    });
    change(/cost of remaining rehab/i, "45000");
    expect(screen.queryByRole("button", { name: "Download PDF" })).toBeNull();
    change(/cost of remaining rehab/i, "50000");
    expect(screen.queryByTestId("delayed-purchase-preview")).toBeNull();
    generate();
    await screen.findByTestId("delayed-purchase-preview");
    first.unmount();
    render(<TermSheetGeneratorClient />);
    expect(screen.getByLabelText(/improvements already paid/i)).toHaveValue("20000");
    expect(screen.queryByTestId("delayed-purchase-preview")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /start new deal/i }));
    openDelayed();
    expect(screen.getByLabelText(/improvements already paid/i)).toHaveValue("");
  });

  it("shows policy exceptions in place and never exports an unsupported or standard refinance result", async () => {
    render(<TermSheetGeneratorClient />);
    openDelayed();
    generate();
    expect(screen.getByLabelText("Original purchase date")).toHaveFocus();
    expect(submissions).toEqual([]);
    validInputs();
    change("Who holds the existing loan?", "t1f");
    generate();
    expect(await screen.findByRole("alert")).toHaveTextContent("No term sheet generated");
    expect(screen.queryByRole("button", { name: "Download PDF" })).toBeNull();
    change("Who holds the existing loan?", "other");
    change("Original purchase date", "2025-01-01");
    generate();
    expect(await screen.findByRole("alert")).toHaveTextContent("No term sheet generated");
    expect(screen.queryByTestId("delayed-purchase-preview")).toBeNull();
    change("Remaining rehab", "complete");
    change("Original purchase date", "2026-09-10");
    generate();
    expect(await screen.findByTestId("delayed-purchase-preview")).toBeVisible();
    expect(submissions.at(-1)?.assumptions?.delayedPurchase).toMatchObject({ ongoingRehab: false, remainingRehabCost: 0 });
    change("Remaining rehab", "self-funded");
    change("Original purchase date", "2026-09-10");
    vi.stubGlobal("fetch", async () => Response.json({ pricing: { status: "indicative" },
      loan: { amount: 190000, acquisitionLoanAmount: 190000, rehabLoanAmount: 0 }, analysis: { flags: [] } }));
    generate();
    expect(await screen.findByRole("alert")).toHaveTextContent("No term sheet generated");
    expect(screen.queryByTestId("delayed-purchase-preview")).toBeNull();
  });

  it("caps a debt-free, self-funded request without treating future expenses as funded or transmitting document labels", async () => {
    render(<TermSheetGeneratorClient />);
    openDelayed();
    validInputs();
    change(/existing loan payoff/i, "");
    change("Remaining rehab", "self-funded");
    change(/requested total loan/i, "250000");
    change("Subject property address", "100 Example Street");
    generate();
    const preview = await screen.findByTestId("delayed-purchase-preview");
    expect(preview).toHaveTextContent("$134,200");
    expect(preview).toHaveTextContent("100 Example Street");
    expect(screen.getByText(/request is above the program maximum/i)).toBeVisible();
    expect(submissions[0].deal).toMatchObject({ requestedLoanAmount: 250000, payoffAmount: 0, rehabBudget: 0 });
    expect(submissions[0].assumptions?.delayedPurchase).toMatchObject({ remainingRehabCost: 50000 });
    expect(JSON.stringify(submissions[0])).not.toContain("100 Example Street");
    expect(JSON.stringify(submissions[0])).not.toContain("existingLender");
  });

  it("ignores delayed-purchase responses if fields or programs change while the request is pending", async () => {
    render(<TermSheetGeneratorClient />);
    openDelayed();
    validInputs();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const original = fetch;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const response = await original(url, init); await gate; return response;
    });
    generate();
    change(/after-repair value/i, "360000");
    generate();
    fireEvent.click(standardRefinance());
    fireEvent.click(recentPurchase());
    await act(async () => { release(); });
    expect(screen.queryByTestId("delayed-purchase-preview")).toBeNull();
    expect(screen.queryByTestId("ts-preview")).toBeNull();
    expect(screen.getByLabelText(/after-repair value/i)).toHaveValue("360000");
  });
});
