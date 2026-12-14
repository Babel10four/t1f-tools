import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEAL_FORM_SESSION_STORAGE_KEY, DEFAULT_DEAL_FORM_FIELDS } from "../shared/deal-form-session";
import { TermSheetGeneratorClient } from "./term-sheet-generator-client";
import { TermSheetPreview } from "./term-sheet-preview";
import type { DealAnalyzeResponseV1 } from "@/lib/engines/deal/schemas/canonical-response";
import { runDealAnalyze } from "@/lib/engines/deal/analyze";
import type { PurchaseSuggestionPolicy } from "../loan-structuring-assistant/requested-loan-suggest";

const tier3Policy: PurchaseSuggestionPolicy = {
  purchaseTierRules: {
    "3": { initialAdvancePct: 0.85, rehabAdvancePct: 1, maxArvLtvPct: 0.75 },
  },
};

afterEach(() => {
  cleanup();
});

const minimalSuccess: DealAnalyzeResponseV1 = {
  schemaVersion: "deal_analyze.v1",
  analysis: { status: "complete", flags: [] },
  loan: {
    purpose: "purchase",
    productType: "bridge_purchase",
    termMonths: null,
    rehabBudget: 0,
    purchasePrice: 100_000,
    amount: 75_000,
    ltv: 75,
  },
  pricing: {
    status: "complete",
    noteRatePercent: null,
    marginBps: null,
    discountPoints: null,
    lockDays: null,
  },
  cashToClose: {
    status: "complete",
    estimatedTotal: 1000,
    items: [{ label: "First line", amount: 400 }, { label: "Second line", amount: 600 }],
  },
  risks: [],
};

describe("TermSheetGeneratorClient", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify(minimalSuccess), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        ),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it("clear saved deal inputs removes session storage", async () => {
    sessionStorage.setItem(
      DEAL_FORM_SESSION_STORAGE_KEY,
      JSON.stringify({
        flow: "purchase",
        fields: {
          purchasePrice: "1",
          rehabBudget: "",
          arv: "",
          requestedLoanAmount: "",
          termMonths: "",
          fico: "",
          experienceTier: "",
          payoffAmount: "",
          asIsValue: "",
          borrowingRehabFunds: "yes",
          originationPointsPercent: "",
          originationFlatFee: "",
          noteRatePercent: "",
          collateralPropertyAddress: "",
        },
      }),
    );
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    await user.click(screen.getByTestId("ts-clear-deal-session"));
    expect(sessionStorage.getItem(DEAL_FORM_SESSION_STORAGE_KEY)).toBeNull();
  });

  it("purchase happy path posts canonical body and shows disclaimer + preview", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    const form = screen.getByTestId("ts-form");
    await user.type(within(form).getByRole("textbox", { name: /Experience tier/ }), "1");
    await user.type(within(form).getByTestId("ts-purchase-price"), "100000");
    await user.type(within(form).getByTestId("ts-purchase-arv"), "200000");
    await user.click(screen.getByTestId("ts-generate-button"));
    await waitFor(() => {
      expect(screen.getByTestId("ts-preview")).toBeInTheDocument();
    });
    expect(screen.getByTestId("ts-disclaimer")).toHaveTextContent(
      /Indicative, non-binding preview only/i,
    );
    const body = JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.deal.purpose).toBe("purchase");
    expect(body.deal.productType).toBe("bridge_purchase");
    expect(body.internalDealLabel).toBeUndefined();
    expect(body.counterpartyLabel).toBeUndefined();
    expect(body.propertyLabel).toBeUndefined();
    expect(body.preparedBy).toBeUndefined();
    expect(body.preparedDate).toBeUndefined();
    expect(body.deal.requestedLoanAmount).toBe(90_000);
  });

  it("autosuggests purchase requested loan as 90% of price plus rehab when borrowing rehab", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    const form = screen.getByTestId("ts-form");
    await user.type(within(form).getByRole("textbox", { name: /Experience tier/ }), "1");
    await user.type(within(form).getByTestId("ts-purchase-price"), "100000");
    await user.type(within(form).getByTestId("ts-purchase-rehab"), "25000");
    await waitFor(() => {
      expect(within(form).getByTestId("ts-purchase-requested")).toHaveValue("115000");
    });
  });

  it("autosuggests purchase requested loan as 90% only when not borrowing rehab funds", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    const form = screen.getByTestId("ts-form");
    await user.type(within(form).getByRole("textbox", { name: /Experience tier/ }), "1");
    await user.type(within(form).getByTestId("ts-purchase-price"), "100000");
    await user.type(within(form).getByTestId("ts-purchase-rehab"), "25000");
    await user.click(within(form).getByTestId("ts-borrowing-rehab-no"));
    await waitFor(() => {
      expect(within(form).getByTestId("ts-purchase-requested")).toHaveValue("90000");
    });
  });

  it("stops overwriting requested loan after the borrower types a manual amount", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    const form = screen.getByTestId("ts-form");
    await user.type(within(form).getByRole("textbox", { name: /Experience tier/ }), "1");
    await user.type(within(form).getByTestId("ts-purchase-price"), "100000");
    await waitFor(() => {
      expect(within(form).getByTestId("ts-purchase-requested")).toHaveValue("90000");
    });
    const requested = within(form).getByTestId("ts-purchase-requested");
    await user.clear(requested);
    await user.type(requested, "77777");
    await user.clear(within(form).getByTestId("ts-purchase-price"));
    await user.type(within(form).getByTestId("ts-purchase-price"), "200000");
    expect(requested).toHaveValue("77777");
  });

  it.each([
    { arv: "275000", total: "180000", acquisition: 120000 },
    { arv: "240000", total: "168000", acquisition: 108000 },
  ])("protects all of Tier 4 rehab at ARV $arv from form through engine and preview", async ({ arv, total, acquisition }) => {
    vi.stubGlobal("fetch", vi.fn(async (_url: string, options: RequestInit) => {
      const response = await runDealAnalyze(JSON.parse(String(options.body)));
      return new Response(JSON.stringify(response), { status: 200 });
    }));
    render(<TermSheetGeneratorClient />);
    const form = within(screen.getByTestId("ts-form"));
    for (const [id, value] of Object.entries({
      "ts-purchase-price": "160000",
      "ts-purchase-rehab": "60000",
      "ts-purchase-arv": arv,
    })) {
      fireEvent.change(form.getByTestId(id), { target: { value } });
    }
    fireEvent.change(form.getByRole("textbox", { name: /Experience tier/ }), { target: { value: "4" } });
    expect(form.getByTestId("ts-purchase-requested")).toHaveValue(total);
    expect(form.getByLabelText("Yes — 100% of rehab")).toBeChecked();
    expect(form.getByLabelText("No — 0% of rehab")).not.toBeChecked();
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    const preview = await screen.findByTestId("ts-preview");
    expect(preview).toHaveTextContent("$60,000");
    expect(preview).toHaveTextContent("100%");
    expect(preview).toHaveTextContent(`$${acquisition.toLocaleString("en-US")}`);
    const body = JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    const result = await runDealAnalyze(body);
    expect(result.loan.amount).toBe(Number(total));
    expect(result.loan.rehabLoanAmount).toBe(60000);
    expect(result.loan.acquisitionLoanAmount).toBe(acquisition);
  });

  it("uses published Tier 3 rules for Kayla's suggestion without inventing FICO", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient calculator={tier3Policy} />);
    const form = within(screen.getByTestId("ts-form"));
    await user.type(form.getByTestId("ts-purchase-price"), "517500");
    await user.type(form.getByTestId("ts-purchase-rehab"), "27500");
    await user.type(form.getByTestId("ts-purchase-arv"), "680000");
    expect(form.getByTestId("ts-purchase-requested")).toHaveValue("");
    await user.type(form.getByRole("textbox", { name: /Experience tier/ }), "3");
    expect(form.getByTestId("ts-purchase-requested")).toHaveValue("467375");
    expect(form.getByText(/Suggested as 85% of purchase price plus 100% of rehab budget/)).toBeInTheDocument();
    await user.click(screen.getByTestId("ts-generate-button"));
    await screen.findByTestId("ts-preview");
    const body = JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.deal.requestedLoanAmount).toBe(467375);
    expect(body.borrower).toEqual({ experienceTier: "3" });
  });

  it("preserves Kayla's manual requested total when other deal fields change", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient calculator={tier3Policy} />);
    const form = within(screen.getByTestId("ts-form"));
    await user.type(form.getByRole("textbox", { name: /Experience tier/ }), "3");
    await user.type(form.getByTestId("ts-purchase-price"), "517500");
    await user.type(form.getByTestId("ts-purchase-rehab"), "27500");
    const requested = form.getByTestId("ts-purchase-requested");
    await user.clear(requested);
    await user.type(requested, "467300");
    await user.type(form.getByTestId("ts-purchase-arv"), "680000");
    expect(requested).toHaveValue("467300");
  });

  it("clears a prior automatic amount when switching to an unconfigured tier", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    const form = within(screen.getByTestId("ts-form"));
    const tier = form.getByRole("textbox", { name: /Experience tier/ });
    await user.type(tier, "1");
    await user.type(form.getByTestId("ts-purchase-price"), "100000");
    expect(form.getByTestId("ts-purchase-requested")).toHaveValue("90000");
    await user.clear(tier);
    await user.type(tier, "3");
    expect(form.getByTestId("ts-purchase-requested")).toHaveValue("");
    expect(form.getByText(/No automatic suggestion is available/)).toBeInTheDocument();
  });

  it("refinance happy path uses bridge_refinance", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    const form = screen.getByTestId("ts-form");
    await user.click(screen.getByTestId("ts-flow-refinance"));
    await user.type(within(form).getByTestId("ts-refi-payoff"), "300000");
    await user.type(within(form).getByTestId("ts-refi-asis"), "500000");
    await user.click(screen.getByTestId("ts-generate-button"));
    await waitFor(() => {
      expect(screen.getByTestId("ts-preview")).toBeInTheDocument();
    });
    const body = JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.deal.purpose).toBe("refinance");
    expect(body.deal.productType).toBe("bridge_refinance");
    expect(body.programContext).toBeUndefined();
  });

  function fillSyntheticSeasonedRefinance() {
    const form = within(screen.getByTestId("ts-form"));
    fireEvent.click(form.getByTestId("ts-refi-total-mode"));
    fireEvent.click(form.getByText("Pricing and fees", { selector: "summary" }));
    for (const [testId, value] of Object.entries({
      "ts-refi-payoff": "700000",
      "ts-refi-requested": "900000",
      "ts-refi-rehab": "200000",
      "ts-refi-arv": "1400000",
      "ts-refi-asis": "1000000",
      "ts-refi-note-rate": "10",
      "ts-refi-origination-points": "0.5",
    })) {
      fireEvent.change(form.getByTestId(testId), { target: { value } });
    }
    fireEvent.change(form.getByRole("textbox", { name: /Experience tier/ }), { target: { value: "1" } });
    fireEvent.change(form.getByRole("textbox", { name: /Term \(months\)/ }), { target: { value: "12" } });
    fireEvent.change(form.getByTestId("ts-closing-date"), { target: { value: "2026-11-09" } });
  }

  it("explicitly selects and persists seasoned refinance, showing the ARV-based financed split", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url, options) => {
      const response = await runDealAnalyze(JSON.parse(options.body));
      return new Response(JSON.stringify(response), { status: 200 });
    }));
    const user = userEvent.setup();
    const view = render(<TermSheetGeneratorClient />);
    await user.click(screen.getByTestId("ts-flow-refinance"));
    fillSyntheticSeasonedRefinance();
    const selection = screen.getByRole("checkbox", { name: "Seasoned refinance with rehab (Tier 0/1)" });
    expect(selection).not.toBeChecked();
    expect(selection).toHaveAccessibleDescription(/more than 180 days.*70% ARV cap/);
    await user.click(selection);
    await user.click(screen.getByTestId("ts-generate-button"));
    const preview = await screen.findByTestId("ts-preview");
    const body = JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.programContext).toEqual({ scenario: "refinance_seasoned" });
    expect(body.deal).toMatchObject({ payoffAmount: 700_000, requestedLoanAmount: 900_000, rehabBudget: 200_000, termMonths: 12 });
    expect(body.assumptions).toMatchObject({ noteRatePercent: 10, originationPointsPercent: 0.5 });
    expect(body.closingDate).toBeUndefined();
    expect(preview).toHaveTextContent(/Acquisition funds\s*\$700,000/);
    expect(preview).toHaveTextContent(/Rehab loan\s*\$200,000/);
    expect(preview).toHaveTextContent(/Total loan \(64\.3% of ARV\)\s*\$900,000/);
    expect(within(preview).getByTestId("ts-scenario-basis")).toHaveTextContent("70% ARV total-loan cap");
    await waitFor(() => {
      const saved = JSON.parse(sessionStorage.getItem(DEAL_FORM_SESSION_STORAGE_KEY)!);
      expect(saved.fields.refinanceScenario).toBe("refinance_seasoned");
      expect(saved.fields.closingDate).toBe("2026-11-09");
    });
    view.unmount();
    render(<TermSheetGeneratorClient />);
    expect(screen.getByTestId("ts-refi-seasoned-scenario")).toBeChecked();
    expect(screen.getByTestId("ts-closing-date")).toHaveValue("2026-11-09");
  });

  it.each([
    ["ts-refi-arv", ""],
    ["ts-refi-rehab", "0"],
    ["tier", "2"],
  ])("blocks selected seasoned refinance with invalid %s without sending a fallback request", async (field, value) => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    await user.click(screen.getByTestId("ts-flow-refinance"));
    fillSyntheticSeasonedRefinance();
    await user.click(screen.getByTestId("ts-refi-seasoned-scenario"));
    const input = field === "tier"
      ? within(screen.getByTestId("ts-form")).getByRole("textbox", { name: /Experience tier/ })
      : screen.getByTestId(field);
    fireEvent.change(input, { target: { value } });
    await user.click(screen.getByTestId("ts-generate-button"));
    expect(fetch).not.toHaveBeenCalled();
    const panel = screen.getByRole("alert");
    expect(panel).toHaveAccessibleName(field === "tier" ? "Confirm with Pricing" : "Check this field");
    await user.click(within(panel).getByRole("button", { name: /Go to/ }));
    expect(input).toHaveFocus();
    expect(screen.getByTestId("ts-refi-seasoned-scenario")).toBeChecked();
  });

  it("deselects the scenario explicitly without changing generic refinance serialization", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    await user.click(screen.getByTestId("ts-flow-refinance"));
    fillSyntheticSeasonedRefinance();
    await user.click(screen.getByTestId("ts-refi-seasoned-scenario"));
    await user.click(screen.getByTestId("ts-refi-seasoned-scenario"));
    await user.click(screen.getByTestId("ts-generate-button"));
    await screen.findByTestId("ts-preview");
    const body = JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.programContext).toBeUndefined();
  });

  it("clears the scenario when switching back to purchase and does not restore it automatically", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    await user.click(screen.getByTestId("ts-flow-refinance"));
    fillSyntheticSeasonedRefinance();
    await user.click(screen.getByTestId("ts-refi-seasoned-scenario"));
    await user.click(screen.getByTestId("ts-flow-purchase"));
    fireEvent.change(screen.getByTestId("ts-purchase-price"), { target: { value: "1000000" } });
    await user.click(screen.getByTestId("ts-generate-button"));
    await screen.findByTestId("ts-preview");
    const body = JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.deal.purpose).toBe("purchase");
    expect(body.programContext).toBeUndefined();
    await user.click(screen.getByTestId("ts-flow-refinance"));
    expect(screen.getByTestId("ts-refi-seasoned-scenario")).not.toBeChecked();
  });

  it("keeps older saved refinance inputs generic", () => {
    const oldFields = { ...DEFAULT_DEAL_FORM_FIELDS, payoffAmount: "700000", rehabBudget: "200000", experienceTier: "1", arv: "1400000" };
    delete oldFields.refinanceScenario;
    sessionStorage.setItem(DEAL_FORM_SESSION_STORAGE_KEY, JSON.stringify({ flow: "refinance", fields: oldFields }));
    render(<TermSheetGeneratorClient />);
    expect(screen.getByTestId("ts-refi-seasoned-scenario")).not.toBeChecked();
    expect(screen.getByTestId("ts-refi-payoff")).toHaveValue("700000");
  });

  it("sends refinance rehab and shows the actual financed split without changing the payoff balance", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url, options) => {
      const response = await runDealAnalyze(JSON.parse(options.body));
      return new Response(JSON.stringify(response), { status: 200 });
    }));
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    const form = screen.getByTestId("ts-form");
    await user.click(screen.getByTestId("ts-flow-refinance"));
    await user.type(within(form).getByTestId("ts-refi-payoff"), "978500");
    await user.click(within(form).getByTestId("ts-refi-total-mode"));
    await user.click(within(form).getByText("Pricing and fees", { selector: "summary" }));
    await user.type(within(form).getByTestId("ts-refi-requested"), "1027500");
    await user.type(within(form).getByTestId("ts-refi-rehab"), "150000");
    await user.type(within(form).getByTestId("ts-refi-asis"), "1400000");
    await user.type(within(form).getByRole("textbox", { name: /Note rate/ }), "10");
    await user.click(screen.getByTestId("ts-generate-button"));
    const preview = await screen.findByTestId("ts-preview");
    const body = JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.deal).toMatchObject({
      payoffAmount: 978_500,
      requestedLoanAmount: 1_027_500,
      rehabBudget: 150_000,
    });
    expect(body.assumptions.borrowingRehabFunds).toBe(true);
    expect(preview).toHaveTextContent(/Payoff amount\s*\$978,500/);
    expect(preview).toHaveTextContent(/Acquisition funds\s*\$877,500/);
    expect(preview).toHaveTextContent(/Rehab loan\s*\$150,000/);
    expect(preview).toHaveTextContent(/Total loan\s*\$1,027,500/);
    expect(preview).toHaveTextContent(/Payoff shortfall\s*\$101,000/);
    await waitFor(() => {
      const saved = JSON.parse(sessionStorage.getItem(DEAL_FORM_SESSION_STORAGE_KEY)!);
      expect(saved?.fields.rehabBudget).toBe("150000");
    });
  });

  it("rejects an invalid refinance rehab amount instead of silently using zero", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    const form = screen.getByTestId("ts-form");
    await user.click(screen.getByTestId("ts-flow-refinance"));
    await user.type(within(form).getByTestId("ts-refi-payoff"), "978500");
    await user.type(within(form).getByTestId("ts-refi-rehab"), "-150000");
    await user.click(screen.getByTestId("ts-generate-button"));
    expect(within(form).getByTestId("ts-refi-rehab")).toHaveAccessibleDescription("Rehab budget must be a non-negative number.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("only exports the latest refinance inputs and defaults the document address from the deal", async () => {
    render(<TermSheetGeneratorClient />);
    fireEvent.click(screen.getByTestId("ts-flow-refinance"));
    fireEvent.change(screen.getByTestId("ts-collateral-address"), { target: { value: "123 Example St" } });
    fireEvent.change(screen.getByTestId("ts-refi-payoff"), { target: { value: "500000" } });
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    let preview = within(await screen.findByTestId("ts-preview"));
    expect(preview.getByText("123 Example St")).toBeInTheDocument();
    expect(preview.getByTestId("ts-download-pdf")).toBeEnabled();
    fireEvent.click(screen.getByText("Document details", { selector: "summary" }));
    fireEvent.change(screen.getByTestId("ts-meta-property"), { target: { value: "Example Portfolio" } });
    expect(preview.getByText("Example Portfolio")).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("ts-refi-payoff"), { target: { value: "510000" } });
    expect(screen.queryByTestId("ts-download-pdf")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ts-copy-summary")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Update preview" }));
    preview = within(await screen.findByTestId("ts-preview"));
    expect(preview.getByTestId("ts-download-pdf")).toBeEnabled();
    expect(preview.getByText("Example Portfolio")).toBeInTheDocument();
    const quotes = vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/deal/analyze");
    expect(JSON.parse(quotes.at(-1)![1]!.body as string).deal.payoffAmount).toBe(510000);
    fireEvent.change(screen.getByTestId("ts-closing-date"), { target: { value: "2030-03-15" } });
    expect(screen.queryByTestId("ts-export-bar")).not.toBeInTheDocument();
  });

  it("metadata appears in preview and is excluded from request body", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    const form = screen.getByTestId("ts-form");
    await user.type(within(form).getByTestId("ts-purchase-price"), "100000");
    await user.type(within(form).getByTestId("ts-meta-internal-deal"), "Deal-X");
    await user.type(within(form).getByTestId("ts-meta-counterparty"), "Borrower LLC");
    await user.click(screen.getByTestId("ts-generate-button"));
    await waitFor(() => {
      expect(screen.getByTestId("ts-preview")).toBeInTheDocument();
    });
    expect(screen.getByText("Deal-X")).toBeInTheDocument();
    expect(screen.getByText("Borrower LLC")).toBeInTheDocument();
    const body = JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body).not.toHaveProperty("internalDealLabel");
    expect(body).not.toHaveProperty("counterpartyLabel");
  });

  it("posts lender points and loan fee in assumptions when provided", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    const form = screen.getByTestId("ts-form");
    await user.type(within(form).getByTestId("ts-purchase-price"), "100000");
    await user.type(within(form).getByTestId("ts-purchase-arv"), "200000");
    await user.type(within(form).getByTestId("ts-origination-points"), "2");
    await user.type(within(form).getByTestId("ts-origination-flat-fee"), "1500");
    await user.click(screen.getByTestId("ts-generate-button"));
    await waitFor(() => {
      expect(screen.getByTestId("ts-preview")).toBeInTheDocument();
    });
    const body = JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.assumptions).toMatchObject({
      originationPointsPercent: 2,
      originationFlatFee: 1500,
      borrowingRehabFunds: true,
    });
  });

  it("posts borrowingRehabFunds=false when user selects no", async () => {
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    const form = screen.getByTestId("ts-form");
    await user.type(within(form).getByTestId("ts-purchase-price"), "100000");
    await user.click(within(form).getByTestId("ts-borrowing-rehab-no"));
    await user.click(screen.getByTestId("ts-generate-button"));
    await waitFor(() => {
      expect(screen.getByTestId("ts-preview")).toBeInTheDocument();
    });
    const body = JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.assumptions).toMatchObject({
      borrowingRehabFunds: false,
    });
  });

  it("translates a known 400 issue into a field action without raw server details", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              error: "Bad request",
              code: "VALIDATION_FAILED",
              issues: [{ path: "deal.purchasePrice", message: "Required." }],
            }),
            { status: 400, headers: { "Content-Type": "application/json" } },
          ),
        ),
      ),
    );
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    await user.type(
      within(screen.getByTestId("ts-form")).getByTestId("ts-purchase-price"),
      "100000",
    );
    await user.click(screen.getByTestId("ts-generate-button"));
    const panel = await screen.findByRole("alert", { name: "Check this field" });
    expect(panel).not.toHaveTextContent(/Bad request|VALIDATION_FAILED|deal\.purchasePrice/);
    await user.click(within(panel).getByRole("button", { name: "Go to Purchase price" }));
    expect(screen.getByTestId("ts-purchase-price")).toHaveFocus();
  });

  it("renders 5xx without fabricated issues list", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(new Response("Internal error", { status: 500 })),
      ),
    );
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    await user.type(
      within(screen.getByTestId("ts-form")).getByTestId("ts-purchase-price"),
      "100000",
    );
    await user.click(screen.getByTestId("ts-generate-button"));
    const panel = await screen.findByRole("alert", { name: "Try generating again" });
    expect(within(panel).queryByRole("list")).not.toBeInTheDocument();
    expect(panel).not.toHaveTextContent(/Pricing|Internal error/);
  });

  it("network error uses generic 5xx panel", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("Failed to fetch"))),
    );
    const user = userEvent.setup();
    render(<TermSheetGeneratorClient />);
    await user.type(
      within(screen.getByTestId("ts-form")).getByTestId("ts-purchase-price"),
      "100000",
    );
    await user.click(screen.getByTestId("ts-generate-button"));
    const panel = await screen.findByRole("alert", { name: "Try generating again" });
    expect(panel).toHaveTextContent("Keep your entries and try again");
    expect(panel).not.toHaveTextContent(/Pricing|Failed to fetch/);
  });

  it.each([
    [401, "Sign in to continue"], [403, "Check your workspace access"], [200, "Try generating again"],
  ] as const)("does not send reps to Pricing for an access or unusable response (%s)", async (status, title) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status })));
    render(<TermSheetGeneratorClient />);
    fireEvent.change(screen.getByTestId("ts-purchase-price"), { target: { value: "200000" } });
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    expect(await screen.findByRole("alert", { name: title })).not.toHaveTextContent(/Pricing/);
    expect(screen.queryByTestId("ts-preview")).toBeNull();
    expect(screen.getByTestId("ts-purchase-price")).toHaveValue("200000");
  });

  it("does not surface an old rejection after an edit while the request is pending", async () => {
    let answer!: (r: Response) => void;
    const pending = new Promise<Response>(resolve => { answer = resolve; });
    vi.stubGlobal("fetch", vi.fn(() => pending));
    render(<TermSheetGeneratorClient />);
    fireEvent.change(screen.getByTestId("ts-purchase-price"), { target: { value: "200000" } });
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    expect(screen.getByTestId("ts-submitting")).toBeVisible();
    fireEvent.change(screen.getByTestId("ts-purchase-arv"), { target: { value: "400000" } });
    await act(async () => answer(new Response(JSON.stringify({code: "MISSING_COLLATERAL_VALUE"}), { status: 400 })));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("ts-generate-button")).toBeEnabled();
    expect(screen.queryByTestId("ts-preview")).toBeNull();
  });
});

describe("TermSheetPreview display rules", () => {
  const meta = {
    internalDealLabel: "",
    counterpartyLabel: "",
    propertyLabel: "",
    preparedBy: "",
    preparedDate: "",
  };

  it("shows em dash for null pricing scalars", () => {
    const response: DealAnalyzeResponseV1 = {
      ...minimalSuccess,
      pricing: {
        status: "insufficient_inputs",
        noteRatePercent: null,
        marginBps: null,
        discountPoints: null,
        lockDays: null,
      },
    };
    render(<TermSheetPreview metadata={meta} response={response} />);
    const noteRow = screen.getByTestId("ts-pricing-note-rate");
    expect(noteRow).toHaveTextContent("—");
  });

  it("shows note rate without rounding away fractional precision", () => {
    const response: DealAnalyzeResponseV1 = {
      ...minimalSuccess,
      pricing: {
        status: "complete",
        noteRatePercent: 9.125,
        marginBps: null,
        discountPoints: null,
        lockDays: null,
      },
    };
    render(<TermSheetPreview metadata={meta} response={response} />);
    expect(screen.getByTestId("ts-pricing-note-rate")).toHaveTextContent("9.125%");
  });

  it("shows title/insurance exclusion note and estimate rows", () => {
    const response: DealAnalyzeResponseV1 = {
      ...minimalSuccess,
      cashToClose: {
        status: "insufficient_inputs",
        estimatedTotal: null,
        items: [
          { label: "A", amount: 100 },
          { label: "B", amount: 200 },
        ],
      },
    };
    render(<TermSheetPreview metadata={meta} response={response} />);
    expect(screen.getByTestId("ts-cash-total")).toHaveTextContent(
      /not included in this cash-to-close estimate/i,
    );
    expect(screen.getByTestId("ts-cash-total")).not.toHaveTextContent("$300");
    const items = screen.getByTestId("ts-cash-items");
    expect(items.textContent).toMatch(/Down payment[\s\S]*Loan fees[\s\S]*Interest costs/);
  });

  it("renders normalized estimate labels in order", () => {
    render(<TermSheetPreview metadata={meta} response={minimalSuccess} />);
    const items = screen.getByTestId("ts-cash-items");
    expect(items.textContent).toMatch(
      /Down payment[\s\S]*Loan fees[\s\S]*Interest costs[\s\S]*Estimated cash to close \(excludes title\/insurance\)/,
    );
  });
});
