/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computePricingComparison } from "@/lib/tools/pricing-comparison";
import { PricingComparisonPanel } from "./pricing-comparison-panel";
import { downloadPricingComparisonPdf } from "./pricing-comparison-pdf";

vi.mock("./pricing-comparison-pdf", () => ({ downloadPricingComparisonPdf: vi.fn() }));
const pdf = vi.mocked(downloadPricingComparisonPdf);
const copy = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
const input = (id: string, value: string) => fireEvent.change(screen.getByTestId("pc-" + id), { target: { value } });
const copyButton = () => screen.getByTestId("pc-copy-email");
const pdfButton = () => screen.getByTestId("pc-download-pdf");
const gap = () => screen.queryByTestId("pc-pricing-gap");

function completeUnless(skip = "comp-admin") {
  for (const [id, value] of Object.entries({
    "initial-loan": "$180,000", holdback: "50,000", duration: "8",
    "t1f-rate": "8.5%", "t1f-points": ".5", "t1f-admin": "$1,195",
    "comp-rate": "10", "comp-points": "1", "comp-admin": "$0.00",
  })) if (id !== skip) input(id, value);
}

beforeEach(() => {
  pdf.mockClear();
  copy.mockClear();
  vi.stubGlobal("ClipboardItem", undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copy } });
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "clipboard");
  vi.unstubAllGlobals();
});

describe("pricing comparison readiness", () => {
  it("distinguishes duration from interest method without changing either offer’s modeled costs", () => {
    render(<PricingComparisonPanel />);
    const t1f = within(screen.getByRole("group", { name: "T1F Loan Economics" }));
    const other = within(screen.getByRole("group", { name: "Other Offer Loan Economics" }));
    const draw = t1f.getByRole("combobox", { name: "Interest method" });
    const dutch = other.getByRole("combobox", { name: "Interest method" });
    const share = screen.getByRole("textbox", { name: "Assumed average rehab drawn (%)" });
    expect(screen.getByRole("textbox", { name: "Loan duration (months)" })).toHaveValue("");
    expect(share).toHaveValue("50");
    expect(share).toHaveAccessibleDescription(/average share.*holdback.*modeled period.*50%.*editable.*not a lending rule/i);
    const drawHelp = /acquisition advance.*rehab.*actually drawn/i;
    const dutchHelp = /estimate.*full commitment plus estimated rehab draws.*check.*offer/i;
    expect(draw).toHaveDisplayValue("Draw (non-Dutch)");
    expect(draw).toHaveAccessibleDescription(drawHelp);
    expect(dutch).toHaveDisplayValue("Dutch (modeled estimate)");
    expect(dutch).toHaveAccessibleDescription(dutchHelp);
    expect(copyButton()).toBeDisabled();
    expect(pdfButton()).toBeDisabled();

    for (const [id, value] of Object.entries({
      "initial-loan": "200000", holdback: "50000", duration: "12",
      "t1f-rate": "12", "t1f-points": "0", "t1f-admin": "0",
      "comp-rate": "12", "comp-points": "0", "comp-admin": "0",
    })) input(id, value);
    // Acquisition + drawn rehab vs full commitment + drawn rehab. No other fees.
    function expectCosts(t1fCost: string, otherCost: string) {
      for (const [side, value] of [[t1f, t1fCost], [other, otherCost]] as const) {
        for (const label of ["Interest", "Total interest, points & fees"]) {
          expect(side.getByText(label, { selector: "dt" }).nextElementSibling?.textContent).toBe(value);
        }
      }
      expect(copyButton()).toBeEnabled();
      expect(pdfButton()).toBeEnabled();
    }
    expectCosts("$27,000", "$33,000");
    input("avg-holdback", "100");
    expectCosts("$30,000", "$36,000");
    input("t1f-structure", "dutch");
    input("comp-structure", "non_dutch");
    expect(draw).toHaveAccessibleDescription(dutchHelp);
    expect(dutch).toHaveAccessibleDescription(drawHelp);
    expectCosts("$36,000", "$30,000");

    input("avg-holdback", "");
    expect(gap()).not.toBeInTheDocument();
    expect(copyButton()).toBeDisabled();
    expect(pdfButton()).toBeDisabled();
    expect(share).toHaveAccessibleDescription(/50%.*editable/i);
  });

  it("shows known amounts while withholding differences and exports until the other fee is entered", async () => {
    render(<PricingComparisonPanel />);
    completeUnless();
    expect(screen.getByTestId("pc-comp-total-loan")).toHaveTextContent("$230,000");
    expect(screen.getByText("Enter other lender’s admin fees.")).toBeInTheDocument();
    const otherSide = within(screen.getByRole("group", { name: "Other Offer Loan Economics" }));
    expect(otherSide.getAllByText("Not available", { exact: true })).toHaveLength(2);
    expect(gap()).not.toBeInTheDocument();
    expect(screen.queryByTestId("pc-upfront-savings")).not.toBeInTheDocument();
    expect(copyButton()).toBeDisabled();
    expect(pdfButton()).toBeDisabled();
    fireEvent.click(copyButton());
    fireEvent.click(pdfButton());
    expect(copy).not.toHaveBeenCalled();
    expect(pdf).not.toHaveBeenCalled();

    input("comp-admin", "$0.00");
    expect(gap()).toBeVisible();
    expect(copyButton()).toBeEnabled();
    expect(pdfButton()).toBeEnabled();
    fireEvent.click(copyButton());
    fireEvent.click(pdfButton());
    await waitFor(() => expect(copy).toHaveBeenCalledOnce());
    expect(pdf).toHaveBeenCalledOnce();
    expect(pdf.mock.calls[0][0]).toEqual({
      result: computePricingComparison({
        purchasePrice: 0, initialLoanAmount: 180000, holdbackAmount: 50000, avgHoldbackDisbursedFraction: .5,
        loanDurationMonths: 8,
        t1f: { structure: "non_dutch", leveragePercentOfPurchase: null, ratePercent: 8.5, originationPointsPercent: .5, adminFees: 1195 },
        competitor: { structure: "dutch", leveragePercentOfPurchase: null, ratePercent: 10, originationPointsPercent: 1, adminFees: 0 },
      }),
      loanDurationMonths: 8, averageDrawPercent: 50, t1fRatePercent: 8.5, competitorRatePercent: 10,
    });

    input("comp-admin", "15,00");
    expect(screen.getByTestId("pc-comp-admin")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByTestId("pc-comp-admin")).toHaveAccessibleDescription("Enter a valid value for this field.");
    expect(gap()).not.toBeInTheDocument();
    expect(pdfButton()).toBeDisabled();
  });

  it("updates both independent outcomes, the edited assumption and entered cents in the screen and export actions", async () => {
    render(<PricingComparisonPanel />);
    completeUnless("");
    for (const [id, value] of Object.entries({
      "initial-loan": "20000", duration: "12", "avg-holdback": "35%", "t1f-rate": "0", "comp-rate": "0",
      "t1f-points": "0", "comp-points": "0", "t1f-admin": "100.49", "comp-admin": "100.50",
    })) input(id, value);
    const outcome = () => within(screen.getByRole("region", { name: "Cost comparison" }));
    const otherSide = within(screen.getByRole("group", { name: "Other Offer Loan Economics" }));
    expect(otherSide.getByText("Total interest, points & fees").nextElementSibling?.textContent).toBe("$100.50");
    expect(outcome().getByText("T1F costs $0.01 less over 12 months")).toBeVisible();
    expect(outcome().getByText(/35% of the rehab holdback over the modeled period/)).toBeVisible();
    input("holdback", "0");
    input("t1f-rate", "7.5");
    input("t1f-admin", "0");
    input("comp-admin", "300");
    const total = "Other offer costs $1,200 less over 12 months";
    const upfront = "T1F charges $300 less in upfront points & fees";
    for (const line of [total, upfront]) expect(outcome().getByText(line)).toBeVisible();
    expect(outcome().getByText(/Not applicable — no rehab holdback/)).toBeVisible();
    fireEvent.click(copyButton());
    fireEvent.click(pdfButton());
    await waitFor(() => expect(copy).toHaveBeenCalledOnce());
    for (const line of [total, upfront, "Not applicable — no rehab holdback"]) expect(copy.mock.calls[0][0]).toContain(line);
    expect(pdf.mock.calls[0][0].averageDrawPercent).toBeNull();
    input("t1f-rate", "0");
    input("comp-admin", "0");
    expect(outcome().getByText("Same estimated cost")).toBeVisible();
    expect(outcome().getByText("Same upfront points & fees")).toBeVisible();
  });

  it("requires a purchase price when using leverage, with no fallback for invalid leverage", () => {
    render(<PricingComparisonPanel />);
    completeUnless("");
    input("comp-leverage", "95");
    expect(screen.getByTestId("pc-comp-total-loan")).toHaveTextContent("Not available");
    expect(pdfButton()).toBeDisabled();
    input("purchase-price", "200000");
    expect(screen.getByTestId("pc-comp-total-loan")).toHaveTextContent("$240,000");
    expect(pdfButton()).toBeEnabled();
    input("comp-leverage", "ninety");
    expect(screen.getByTestId("pc-comp-total-loan")).toHaveTextContent("Not available");
    expect(pdfButton()).toBeDisabled();
    input("comp-leverage", "");
    expect(screen.getByTestId("pc-comp-total-loan")).toHaveTextContent("$230,000");
    expect(pdfButton()).toBeEnabled();
  });

  it("copies matching HTML and plain text with the entered draw and current on-screen outcomes", async () => {
    class Item { constructor(readonly types: Record<string, Blob>) {} }
    vi.stubGlobal("ClipboardItem", Item);
    const write = vi.fn<(items: Item[]) => Promise<void>>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { write } });
    render(<PricingComparisonPanel />);
    completeUnless("");
    input("avg-holdback", "35.125%");
    fireEvent.click(copyButton());
    await waitFor(() => expect(write).toHaveBeenCalledOnce());
    const { types } = write.mock.calls[0][0][0];
    const read = (blob: Blob) => new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsText(blob);
    });
    const html = new DOMParser().parseFromString(await read(types["text/html"]), "text/html");
    for (const output of [await read(types["text/plain"]), html.body.textContent!]) {
      expect(output).toContain("35.125% of the rehab holdback over the modeled period");
      expect(output).toContain(gap()!.textContent);
      expect(output).toContain(screen.getByTestId("pc-upfront-savings").textContent);
      expect(output).not.toMatch(/T1F revenue|adjusted total/i);
    }
  });

  it("does not require a draw assumption with confirmed zero holdback and still requires a valid duration", () => {
    render(<PricingComparisonPanel />);
    completeUnless("");
    input("avg-holdback", "");
    expect(pdfButton()).toBeDisabled();
    input("holdback", "0");
    input("t1f-points", "0");
    input("comp-rate", "0");
    expect(pdfButton()).toBeEnabled();
    input("duration", "0");
    expect(pdfButton()).toBeDisabled();
    expect(screen.getByTestId("pc-duration")).toHaveAttribute("aria-invalid", "true");
  });
});
