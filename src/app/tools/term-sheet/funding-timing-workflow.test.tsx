/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { runDealAnalyze } from "@/lib/engines/deal/analyze";
import { DEAL_FORM_SESSION_STORAGE_KEY } from "../shared/deal-form-session";
import { TermSheetGeneratorClient } from "./term-sheet-generator-client";
import { downloadTermSheetPdf } from "./term-sheet-pdf";
import { downloadPricingComparisonPdf } from "./pricing-comparison-pdf";

vi.mock("./term-sheet-pdf", () => ({ downloadTermSheetPdf: vi.fn() }));
vi.mock("./pricing-comparison-pdf", () => ({ downloadPricingComparisonPdf: vi.fn() }));

const copy = vi.fn().mockResolvedValue(undefined);
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
const openTiming = () => fireEvent.click(screen.getByRole("radio", { name: "Funding timing" }));
const openCost = () => fireEvent.click(screen.getByRole("radio", { name: "Estimated loan cost" }));
const timing = () => within(screen.getByRole("region", { name: "Funding timing" }));
const input = (label: string) => timing().getByLabelText(label, { exact: true });
const enter = (node: HTMLElement, value: string) => fireEvent.change(node, { target: { value } });
const fill = (label: string, value: string) => enter(input(label), value);
const choose = (label: string, option: string) => {
  const select = input(label);
  enter(select, (within(select).getByRole("option", { name: option }) as HTMLOptionElement).value);
};

function enterExample() {
  fill("Purchase price", "200000");
  fill("Cutoff date", "2027-03-11");
  fill("Cutoff time", "09:30");
  enter(input("UTC offset"), "-06:00");
  for (const [lender, amount] of [["T1F", "180000"], ["Other offer", "184000"]]) {
    fill(lender + " acquisition proceeds at closing", amount);
    fill(lender + " financed rehab holdback", "50000");
    fireEvent.click(input(lender + " closing on or before cutoff"));
  }
  choose("T1F rehab availability by cutoff", "Confirmed amount");
  fill("T1F confirmed rehab amount", "15000");
  choose("Other offer rehab availability by cutoff", "Confirmed none");
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => url === "/api/deal/engagement"
    ? new Response(null, { status: 204 }) : Response.json(await runDealAnalyze(JSON.parse(String(init.body))))));
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copy } });
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
  else Reflect.deleteProperty(navigator, "clipboard");
});

describe("Funding timing through the Term Sheet Creator", () => {
  it("compares the actual offers, shows a tie, and withholds only the unconfirmed comparison", () => {
    render(<TermSheetGeneratorClient />);
    openTiming();
    enterExample();
    expect(timing().getByText(/Other offer \+\$4,000 at closing/)).toBeVisible();
    expect(timing().getByText(/T1F \+\$11,000 by/)).toBeVisible();
    expect(timing().getByText("$195,000")).toBeVisible();
    choose("Other offer rehab availability by cutoff", "Confirmed amount");
    fill("Other offer confirmed rehab amount", "11000");
    expect(timing().getByText(/Same amount/i)).toBeVisible();
    choose("Other offer rehab availability by cutoff", "Not confirmed");
    expect(timing().queryByText(/Same amount/i)).not.toBeInTheDocument();
    expect(timing().getByText(/Other offer \+\$4,000 at closing/)).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("invalidates the right attestations on edits and clears the comparison on a price change", () => {
    render(<TermSheetGeneratorClient />);
    openTiming();
    enterExample();
    fill("Other offer financed rehab holdback", "49000");
    expect(input("Other offer closing on or before cutoff")).not.toBeChecked();
    expect(input("T1F closing on or before cutoff")).toBeChecked();
    expect(input("T1F confirmed rehab amount")).toHaveValue("15000");
    fill("Cutoff time", "10:30");
    expect(input("T1F closing on or before cutoff")).not.toBeChecked();
    expect(timing().queryByLabelText("T1F confirmed rehab amount")).not.toBeInTheDocument();
    expect(timing().queryByText(/T1F \+\$11,000 by/)).not.toBeInTheDocument();
    fill("Purchase price", "210000");
    expect(input("T1F acquisition proceeds at closing")).toHaveValue("");
    expect(input("Other offer financed rehab holdback")).toHaveValue("");
  });

  it("associates errors with the offer field and never displays a contradictory release as available money", () => {
    render(<TermSheetGeneratorClient />);
    openTiming();
    enterExample();
    fill("T1F confirmed rehab amount", "50000.01");
    const release = input("T1F confirmed rehab amount");
    expect(release).toHaveAttribute("aria-invalid", "true");
    expect(release).toHaveAccessibleDescription(/cannot exceed|holdback/i);
    expect(timing().queryByText("$195,000")).not.toBeInTheDocument();
    expect(timing().getByText(/Other offer \+\$4,000 at closing/)).toBeVisible();
    fill("T1F acquisition proceeds at closing", "200000.01");
    const closing = input("T1F acquisition proceeds at closing");
    expect(closing).toHaveAttribute("aria-invalid", "true");
    expect(closing).toHaveAccessibleDescription(/purchase price/i);
    expect(timing().queryByText(/Other offer \+\$4,000 at closing/)).not.toBeInTheDocument();
  });

  it("withholds funds for an offer whose closing by the cutoff is not confirmed, while keeping the closing comparison", () => {
    render(<TermSheetGeneratorClient />);
    openTiming();
    enterExample();
    fireEvent.click(input("T1F closing on or before cutoff"));
    expect(timing().queryByText("$195,000")).not.toBeInTheDocument();
    expect(timing().queryByText("$15,000")).not.toBeInTheDocument();
    expect(timing().getByText(/Other offer \+\$4,000 at closing/)).toBeVisible();
    fireEvent.click(input("T1F closing on or before cutoff"));
    expect(timing().queryByText("$195,000")).not.toBeInTheDocument();
    expect(timing().queryByLabelText("T1F confirmed rehab amount")).not.toBeInTheDocument();
  });

  it("retains entries only between views of the same deal, never after route, price, new deal, or reload", () => {
    const app = render(<TermSheetGeneratorClient />);
    openTiming();
    fill("Purchase price", "201000");
    openCost();
    openTiming();
    expect(input("Purchase price")).toHaveValue("201000");
    enter(screen.getByTestId("ts-purchase-price"), "250000");
    expect(input("Purchase price")).toHaveValue("");
    fill("Purchase price", "201000");
    fireEvent.click(screen.getByTestId("ts-flow-refinance"));
    expect(screen.queryByRole("radio", { name: "Funding timing" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /reimbursing a recent purchase/i }));
    expect(screen.queryByText("Compare another offer")).toBeNull();
    expect(screen.queryByTestId("ts-generate-button")).toBeNull();
    fireEvent.click(screen.getByTestId("ts-flow-purchase"));
    openTiming();
    expect(input("Purchase price")).toHaveValue("");
    fill("Purchase price", "201000");
    fireEvent.click(screen.getByTestId("ts-borrowing-rehab-no"));
    expect(screen.queryByRole("radio", { name: "Funding timing" })).toBeNull();
    fireEvent.click(screen.getByTestId("ts-borrowing-rehab-yes"));
    openTiming();
    expect(input("Purchase price")).toHaveValue("");
    fill("Purchase price", "201000");
    fireEvent.click(screen.getByTestId("ts-clear-deal-session"));
    openTiming();
    expect(input("Purchase price")).toHaveValue("");
    fill("Purchase price", "201000");
    app.unmount();
    render(<TermSheetGeneratorClient />);
    openTiming();
    expect(input("Purchase price")).toHaveValue("");
  });

  it("keeps timing out of storage, analysis, cost results, copy and PDF inputs", async () => {
    render(<TermSheetGeneratorClient />);
    enter(screen.getByTestId("ts-purchase-price"), "300000");
    enter(screen.getByTestId("ts-purchase-arv"), "480000");
    enter(screen.getByTestId("ts-purchase-rehab"), "65000");
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    await screen.findByTestId("ts-export-bar");
    enter(screen.getByTestId("pc-initial-loan"), "275000");
    enter(screen.getByTestId("pc-holdback"), "45000");
    for (const [id, value] of [
      ["pc-duration", "8"],
      ["pc-t1f-rate", "8.5"], ["pc-t1f-points", "0.5"], ["pc-t1f-admin", "1195"],
      ["pc-comp-rate", "10"], ["pc-comp-points", "1"], ["pc-comp-admin", "0"],
    ]) enter(screen.getByTestId(id), value);

    const exportBoth = () => {
      for (const id of ["ts-copy-summary", "ts-download-pdf", "pc-copy-email", "pc-download-pdf"]) fireEvent.click(screen.getByTestId(id));
    };
    exportBoth();
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(sessionStorage.getItem(DEAL_FORM_SESSION_STORAGE_KEY)).not.toBeNull());
    const saved = sessionStorage.getItem(DEAL_FORM_SESSION_STORAGE_KEY);
    openTiming();
    expect(input("Purchase price")).toHaveValue("");
    enterExample();
    expect(timing().queryByRole("button", { name: /copy|print|download/i })).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledWith("/api/deal/engagement", expect.objectContaining({ body: '{"event":"quoted"}' }));
    expect(sessionStorage.getItem(DEAL_FORM_SESSION_STORAGE_KEY)).toBe(saved);
    expect(sessionStorage.length).toBe(1);
    expect(localStorage.length).toBe(0);
    openCost();
    expect(screen.getByTestId("pc-initial-loan")).toHaveValue("275000");
    exportBoth();
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(4));
    expect(copy.mock.calls.slice(2)).toEqual(copy.mock.calls.slice(0, 2));
    for (const pdf of [vi.mocked(downloadTermSheetPdf), vi.mocked(downloadPricingComparisonPdf)]) {
      expect(pdf.mock.calls).toHaveLength(2);
      expect(pdf.mock.calls[1]).toEqual(pdf.mock.calls[0]);
    }
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    await screen.findByTestId("ts-export-bar");
    const requests = vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/deal/analyze").map(([, init]) => init?.body);
    expect(requests).toHaveLength(2);
    expect(requests[1]).toEqual(requests[0]);
  });
});
