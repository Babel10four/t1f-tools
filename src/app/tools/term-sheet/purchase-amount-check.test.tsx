import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runDealAnalyze } from "@/lib/engines/deal/analyze";
import { DEFAULT_DEAL_FORM_FIELDS } from "../shared/deal-form-session";
import { PurchaseAmountCheck } from "./purchase-amount-check";
import { TermSheetGeneratorClient } from "./term-sheet-generator-client";

afterEach(() => { cleanup(); sessionStorage.clear(); vi.unstubAllGlobals(); });

const sample = { ...DEFAULT_DEAL_FORM_FIELDS, experienceTier: "1", purchasePrice: "200000",
  rehabBudget: "50000", requestedLoanAmount: "230000", arv: "400000" };
const cardName = "Check the purchase amounts";
function rowValue(label: RegExp) {
  const row = screen.getByRole("link", { name: label }).closest("dt")?.nextElementSibling;
  if (!row) throw new Error("Missing value for " + label.source);
  return row.textContent;
}

describe("purchase amount check", () => {
  it("shows request dollars and real input links without submitting; editing invalidates a generated sheet", async () => {
    const analyze = vi.fn(async (_url: string, options: RequestInit) =>
      new Response(JSON.stringify(await runDealAnalyze(JSON.parse(String(options.body))))));
    vi.stubGlobal("fetch", (url: string, options: RequestInit) => url === "/api/deal/engagement"
      ? Promise.resolve(new Response(null, { status: 204 })) : analyze(url, options));
    render(<TermSheetGeneratorClient />);
    for (const [field, value] of Object.entries(sample)) {
      if (!["purchasePrice", "rehabBudget", "arv", "experienceTier", "requestedLoanAmount"].includes(field)) continue;
      fireEvent.change(screen.getByTestId("ts-form").querySelector(`input[name="${field}"]`)!, { target: { value } });
    }
    const region = screen.getByRole("region", { name: cardName });
    expect(rowValue(/toward the purchase/)).toBe("$180,000");
    expect(rowValue(/future rehab draws/)).toBe("$50,000");
    expect(rowValue(/Total requested/)).toBe("$230,000");
    expect(rowValue(/borrower covers/)).toBe("$20,000");
    const links = within(region).getAllByRole("link");
    expect(links.map(link => document.getElementById((link as HTMLAnchorElement).hash.slice(1))?.getAttribute("name")))
      .toEqual(["requestedLoanAmount", "rehabBudget", "requestedLoanAmount", "purchasePrice"]);
    expect(analyze).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    const preview = await screen.findByTestId("ts-preview");
    expect(preview).toHaveTextContent("$180,000");
    expect(within(preview).queryByText(cardName)).toBeNull();
    expect(screen.getByTestId("ts-copy-summary")).toBeVisible();
    fireEvent.change(screen.getByTestId("ts-purchase-rehab"), { target: { value: "51000" } });
    expect(rowValue(/future rehab draws/)).toBe("$51,000");
    expect(screen.queryByTestId("ts-copy-summary")).toBeNull();
    expect(screen.queryByTestId("ts-download-pdf")).toBeNull();
    expect(analyze).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("ts-borrowing-rehab-no"));
    expect(screen.queryByRole("region", { name: cardName })).toBeNull();
    fireEvent.click(screen.getByTestId("ts-flow-refinance"));
    expect(screen.queryByRole("region", { name: cardName })).toBeNull();
  });

  it.each([
    { change: { requestedLoanAmount: "" }, total: "Calculated when you generate", reserve: "$50,000" },
    { change: { requestedLoanAmount: "100" }, total: "$100", reserve: "$50,000" },
    { change: { requestedLoanAmount: "999999" }, total: "$999,999", reserve: "$50,000" },
    { change: { rehabBudget: "" }, total: "$230,000", reserve: "Not entered" },
    { change: { rehabBudget: "50,000" }, total: "$230,000", reserve: "Check rehab budget" },
    { change: { requestedLoanAmount: "-500" }, total: "Check requested amount", reserve: "$50,000" },
    { change: { purchasePrice: "" }, total: "$230,000", reserve: "$50,000" },
    { change: { arv: "280000" }, total: "$230,000", reserve: "$50,000" },
  ])("does not guess the split for $change", ({ change, total, reserve }) => {
    render(<PurchaseAmountCheck fields={{ ...sample, ...change }} hasPreview={false} />);
    expect(rowValue(/Total requested/)).toBe(total);
    expect(rowValue(/future rehab draws/)).toBe(reserve);
    expect(rowValue(/toward the purchase/)).toBe("Calculated when you generate");
    expect(rowValue(/borrower covers/)).toBe("Calculated when you generate");
  });

  it("keeps cents and distinguishes an explicitly zero gap from an unknown one", () => {
    const { rerender } = render(<PurchaseAmountCheck fields={{ ...sample, requestedLoanAmount: "229999.97", rehabBudget: "49999.98" }} hasPreview={false} />);
    expect(rowValue(/toward the purchase/)).toBe("$179,999.99");
    expect(rowValue(/borrower covers/)).toBe("$20,000.01");
    rerender(<PurchaseAmountCheck fields={{ ...sample, experienceTier: "3", requestedLoanAmount: "250000" }} calculator={{
      purchaseTierRules: { "3": { initialAdvancePct: 1, rehabAdvancePct: 1, maxArvLtvPct: 0.75 } },
    }} hasPreview={false} />);
    expect(rowValue(/borrower covers/)).toBe("$0");
  });
});
