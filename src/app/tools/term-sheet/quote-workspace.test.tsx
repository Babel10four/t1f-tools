import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/deal/analyze/route";
import type { DealAnalyzeRequestV1 } from "@/lib/engines/deal/schemas/canonical-request";
import { TermSheetGeneratorClient } from "./term-sheet-generator-client";
import { downloadTermSheetPdf } from "./term-sheet-pdf";

vi.mock("./term-sheet-pdf", () => ({ downloadTermSheetPdf: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/analytics/log-event", () => ({ enqueuePlatformEvent: vi.fn() }));
vi.mock("@/lib/engines/deal/policy/resolvePolicySnapshot", async () => {
  const { getFallbackPolicySnapshot } = await import("@/lib/engines/deal/policy/policy-snapshot");
  return { resolveDealAnalyzePolicy: async () => getFallbackPolicySnapshot() };
});

const events: unknown[] = [];
const requests: DealAnalyzeRequestV1[] = [];
beforeEach(() => {
  sessionStorage.clear();
  events.length = requests.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (url === "/api/deal/engagement") {
      events.push(body);
      return new Response(null, { status: 204 });
    }
    if (url !== "/api/deal/analyze") throw new Error("Unexpected request");
    requests.push(body);
    // jsdom's AbortSignal is not a Node Request signal; simulate the server
    // completing even if a rep has already moved on to a new deal.
    return POST(new Request("http://localhost" + url, { ...init, signal: undefined }));
  }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

const field = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
const button = (name: string) => screen.getByRole("button", { name });
const edit = (name: string, value: string) =>
  fireEvent.change(within(screen.getByRole("form", { name: "Option B" })).getByLabelText(name), { target: { value } });
const ask = (value: string) => edit("Total loan requested ($)", value);
const calculate = () => fireEvent.click(button("Calculate option B"));
const summary = () => screen.getByRole("region", { name: "Requested vs. quoted" });

async function purchase(request = "230000") {
  render(<TermSheetGeneratorClient />);
  field("ts-purchase-price", "200000");
  field("ts-purchase-rehab", "50000");
  field("ts-purchase-arv", "280000");
  field("ts-collateral-address", "Sample Lane");
  const form = within(screen.getByTestId("ts-form"));
  for (const [label, value] of [[/Experience tier/, "1"], [/FICO/, "740"], [/Term \(months\)/, "12"]] as const) {
    fireEvent.change(form.getByLabelText(label), { target: { value } });
  }
  field("ts-purchase-requested", request);
  fireEvent.click(screen.getByTestId("ts-generate-button"));
  await screen.findByTestId("ts-preview");
  fireEvent.click(button("Compare T1F options"));
}

describe("rep quote workspace through the standard analyzer", () => {
  it("keeps the original until selected, guards edited email, and exports only the selected terms", async () => {
    userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    await purchase();
    expect(summary()).toHaveTextContent("$210,000: $160,000 toward the purchase");
    expect(button("Calculate option B")).toBeDisabled();
    ask("$220,000");
    calculate();
    await screen.findByText("Both requests produce the same loan amount.");
    ask("$200,000");
    expect(screen.queryByRole("table", { name: "T1F scenario comparison" })).toBeNull();
    calculate();
    await screen.findByText(/Option B requires \$10,000 more/);
    expect(requests[2]).toEqual({
      ...requests[0], deal: { ...requests[0].deal, requestedLoanAmount: 200000 },
      assumptions: { borrowingRehabFunds: true },
    });
    expect(screen.getByTestId("ts-purchase-requested")).toHaveValue("230000");
    fireEvent.click(button("Draft borrower email"));
    const message = screen.getByLabelText("Email message");
    fireEvent.change(message, { target: { value: "Private edits" } });
    fireEvent.click(button("Hide email draft"));
    fireEvent.click(button("Use option B"));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(summary()).toHaveTextContent("$210,000");
    fireEvent.click(button("Draft borrower email"));
    expect(screen.getByLabelText("Email message")).toHaveValue("Private edits");
    fireEvent.click(button("Use option B"));
    expect(screen.getByTestId("ts-purchase-requested")).toHaveValue("200000");
    expect(summary()).toHaveTextContent("matches your $200,000 request: $150,000 toward the purchase");
    fireEvent.click(button("Draft borrower email"));
    const draft = (screen.getByLabelText("Email message") as HTMLTextAreaElement).value;
    expect(draft).toContain("$150,000");
    expect(draft).not.toMatch(/210,000|Private edits|Option B|original/i);
    fireEvent.click(screen.getByTestId("ts-copy-summary"));
    fireEvent.click(screen.getByTestId("ts-download-pdf"));
    await waitFor(() => expect(events).toEqual([
      { event: "quoted" }, { event: "compared" }, { event: "compared" }, { event: "selected" },
      { event: "exported" }, { event: "exported" },
    ]));
    const text = copy.mock.calls[0][0];
    expect(text).toContain("Acquisition funds: $150,000");
    expect(text).not.toMatch(/210,000|230,000|Option B|Private edits|Help me/i);
    expect(vi.mocked(downloadTermSheetPdf).mock.calls[0][2].loan.amount).toBe(200000);
    fireEvent.click(button("Use original"));
    expect(summary()).toHaveTextContent("$210,000");
    expect(requests).toHaveLength(3);
    field("ts-purchase-arv", "290000");
    expect(screen.queryByTestId("ts-preview")).toBeNull();
    expect(screen.queryByTestId("ts-download-pdf")).toBeNull();
  });

  it("rejects malformed input and referrals in place and never restores a late alternative", async () => {
    await purchase();
    ask("20,00");
    calculate();
    await screen.findByRole("alert", { name: "Check this field" });
    expect(requests).toHaveLength(1);
    ask("40000");
    calculate();
    await screen.findByRole("alert", { name: "Confirm with Pricing" });
    expect(summary()).toHaveTextContent("$210,000");
    expect(screen.queryByText("Use option B")).toBeNull();
    expect(screen.getByTestId("ts-download-pdf")).toBeEnabled();
    let finish!: () => void;
    const transport = fetch;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const res = await transport(url, init);
      await new Promise<void>(resolve => { finish = resolve; });
      return res;
    });
    ask("200000");
    calculate();
    await waitFor(() => expect(finish).toBeTypeOf("function"));
    fireEvent.click(screen.getByTestId("ts-clear-deal-session"));
    await act(async () => finish());
    expect(screen.queryByTestId("ts-preview")).toBeNull();
    expect(screen.queryByText("Use option B")).toBeNull();
    expect(events).toEqual([{ event: "quoted" }]);
  });

  it("never reinterprets an omitted purchase request when changing a rate", async () => {
    await purchase("200,000");
    expect(requests[0].deal.requestedLoanAmount).toBeUndefined();
    edit("Note rate (%)", "10");
    calculate();
    await screen.findByRole("button", { name: "Use option B" });
    expect(requests[1].deal).toEqual(requests[0].deal);
    expect(requests[1].assumptions?.noteRatePercent).toBe(10);
  });

  it("prepares only the chosen requests, counts successful messages once per quote, and guards switches", async () => {
    userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
    await purchase();
    fireEvent.click(button("Draft borrower email"));
    const goal = () => screen.getByLabelText("Follow-up goal");
    const message = () => screen.getByLabelText("Email message") as HTMLTextAreaElement;
    fireEvent.change(goal(), { target: { value: "ready" } });
    fireEvent.click(screen.getByLabelText("Purchase contract"));
    fireEvent.click(screen.getByLabelText("Rehab scope and budget"));
    expect(message().value).toMatch(/\$210,000[\s\S]*\$160,000[\s\S]*\$50,000/);
    expect(message().value).toContain("• Purchase contract\n• Rehab scope and budget");
    expect(message().value).not.toMatch(/Title or escrow|230,000|FICO|approved|Option B/);
    fireEvent.change(message(), { target: { value: message().value + "\nPrivate edit" } });
    fireEvent.change(goal(), { target: { value: "shopping" } });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(goal()).toHaveValue("ready");
    expect(message().value).toContain("Private edit");
    fireEvent.click(button("Copy subject"));
    copy.mockRejectedValueOnce(new Error("Denied"));
    fireEvent.click(button("Copy message"));
    await screen.findByText(/Clipboard unavailable/);
    expect(events).toEqual([{ event: "quoted" }]);
    fireEvent.click(button("Copy message"));
    await screen.findByText("Message copied.");
    expect(copy).toHaveBeenLastCalledWith(message().value);
    ask("200000");
    calculate();
    fireEvent.click(await screen.findByRole("button", { name: "Use option B" }));
    fireEvent.click(button("Draft borrower email"));
    expect(goal()).toHaveValue("initial");
    expect(message().value).toContain("$150,000");
    expect(message().value).not.toMatch(/Private edit|Purchase contract|210,000/);
    fireEvent.change(goal(), { target: { value: "cash" } });
    fireEvent.click(button("Copy message"));
    await screen.findByText("Message copied.");
    expect(events).toEqual([
      { event: "quoted" }, { event: "followUp", objective: "ready", firstForQuote: true },
      { event: "compared" }, { event: "selected" },
      { event: "followUp", objective: "cash", firstForQuote: false },
    ]);
    expect(JSON.stringify(sessionStorage)).not.toMatch(/Private edit|Purchase contract|followUp/);
  });

  it("keeps the refinance payoff and holdback fixed, and removes the workspace for reimbursement", async () => {
    render(<TermSheetGeneratorClient />);
    fireEvent.click(screen.getByTestId("ts-flow-refinance"));
    field("ts-refi-payoff", "978500");
    field("ts-refi-initial", "877500");
    field("ts-refi-rehab", "150000");
    field("ts-refi-asis", "1400000");
    fireEvent.click(screen.getByTestId("ts-generate-button"));
    await screen.findByTestId("ts-preview");
    fireEvent.click(button("Compare T1F options"));
    ask("1000000");
    calculate();
    fireEvent.click(await screen.findByRole("button", { name: "Use option B" }));
    expect(requests[0].deal.requestedLoanAmount).toBe(1027500);
    expect(requests[1].deal).toEqual({ ...requests[0].deal, requestedLoanAmount: 1000000 });
    expect(screen.getByTestId("ts-refi-initial")).toHaveValue("850000");
    expect(screen.getByTestId("ts-refi-payoff")).toHaveValue("978500");
    expect(screen.getByTestId("ts-refi-rehab")).toHaveValue("150000");
    fireEvent.click(screen.getByRole("radio", { name: /Reimbursing a recent purchase/ }));
    expect(screen.queryByText("Help me respond")).toBeNull();
    expect(screen.queryByText("Compare T1F options")).toBeNull();
    expect(screen.queryByTestId("ts-download-pdf")).toBeNull();
  });
});
