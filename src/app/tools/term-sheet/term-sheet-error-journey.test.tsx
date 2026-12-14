import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/deal/analyze/route";
import { TermSheetGeneratorClient } from "./term-sheet-generator-client";

// Drive the same validator, analyzer and response envelope as the rep route.
// Only the policy source and analytics sink are replaced; no real deals or DB.
vi.mock("@/lib/analytics/log-event", () => ({ enqueuePlatformEvent: vi.fn() }));
vi.mock("@/lib/engines/deal/policy/resolvePolicySnapshot", async () => {
  const { getFallbackPolicySnapshot } = await import("@/lib/engines/deal/policy/policy-snapshot");
  return { resolveDealAnalyzePolicy: async () => getFallbackPolicySnapshot() };
});

afterEach(() => { cleanup(); sessionStorage.clear(); vi.unstubAllGlobals(); });

const fill = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
const generate = () => fireEvent.click(screen.getByTestId("ts-generate-button"));
const noSheet = () => {
  expect(screen.queryByTestId("ts-preview")).not.toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Requested vs. quoted" })).not.toBeInTheDocument();
  expect(screen.queryByTestId("ts-copy-summary")).not.toBeInTheDocument();
  expect(screen.queryByTestId("ts-download-pdf")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Draft borrower email" })).not.toBeInTheDocument();
};

describe("rep recovery from a term sheet error", () => {
  it.each([
    [401, "Sign in to continue"],
    [403, "Check your workspace access"],
    [429, "Try generating again"],
  ] as const)("does not refer a service or access failure (%i) to Pricing", async (status, heading) => {
    vi.stubGlobal("fetch", async () => new Response("internal diagnostic text", { status }));
    render(<TermSheetGeneratorClient />);
    fill("ts-purchase-price", "200000");
    fill("ts-purchase-arv", "400000");
    generate();
    const issue = await screen.findByRole("alert", { name: heading });
    expect(issue).not.toHaveTextContent(/Pricing|internal diagnostic text/);
    if (status === 401) expect(within(issue).getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/login?next=%2Ftools%2Fterm-sheet");
    noSheet();
  });

  it("fixes the missing ARV, then distinguishes a real financing exception from a valid capped quote", async () => {
    const user = userEvent.setup();
    const requests: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      requests.push(url);
      if (url === "/api/deal/engagement") {
        expect(JSON.parse(String(init.body))).toEqual({ event: "quoted" });
        return new Response(null, { status: 204 });
      }
      return POST(new Request("http://localhost" + url, init));
    });
    render(<TermSheetGeneratorClient />);
    fill("ts-purchase-price", "200000");
    fill("ts-purchase-rehab", "50000");
    fireEvent.change(screen.getByLabelText(/Experience tier/), { target: { value: "1" } });
    generate();
    const fix = await screen.findByRole("alert");
    expect(fix).not.toHaveTextContent(/Pricing|property\.arv|MISSING_COLLATERAL_VALUE/);
    noSheet();
    await user.click(within(fix).getByRole("button", { name: /go to .*ARV|go to .*after.repair/i }));
    expect(screen.getByTestId("ts-purchase-arv")).toHaveFocus();
    expect(screen.getByTestId("ts-purchase-rehab")).toHaveValue("50000");
    fill("ts-purchase-arv", "400000");
    fill("ts-purchase-requested", "230000");
    generate();
    expect(await screen.findByTestId("ts-preview")).toHaveTextContent(/Acquisition funds\s*\$180,000/);
    const summary = () => screen.getByRole("region", { name: "Requested vs. quoted" });
    expect(summary()).toHaveTextContent("The quote matches your $230,000 request");
    expect(summary()).toHaveTextContent("$180,000 toward the purchase and the full $50,000 reserved for rehab.");
    expect(screen.getByTestId("ts-copy-summary")).toBeEnabled();
    const emailAction = () => screen.getByRole("button", { name: "Draft borrower email" });
    const message = () => screen.getByRole("textbox", { name: "Email message" }) as HTMLTextAreaElement;
    await user.click(emailAction());
    expect(message().value).toContain("$230,000");
    expect(message().value).toContain("$180,000");
    expect(message().value).toContain("$50,000");
    const requestCount = requests.length;
    fireEvent.change(message(), { target: { value: "Edited privately for the sample deal" } });
    expect(Object.values(sessionStorage).join("")).not.toContain("Edited privately");
    expect(requests).toHaveLength(requestCount);
    // Document identity can change without repricing; do not retain personalized edits.
    fill("ts-meta-property", "123 Example Lane");
    expect(screen.queryByRole("textbox", { name: "Email message" })).toBeNull();
    await user.click(emailAction());
    expect(message().value).not.toContain("Edited privately");
    expect((screen.getByRole("textbox", { name: "Email subject" }) as HTMLInputElement).value).toContain("123 Example Lane");

    // Current program cannot fund the full holdback, not an input-format error.
    fill("ts-purchase-arv", "40000");
    noSheet();
    fill("ts-purchase-requested", "230000");
    generate();
    const review = await screen.findByRole("alert", { name: "Confirm with Pricing" });
    expect(review).toHaveTextContent("Nothing has been sent to Pricing.");
    expect(screen.getByTestId("ts-purchase-requested")).toHaveValue("230000");
    noSheet();

    // A cap is *not* a referral when the analyzer can produce actual terms.
    fill("ts-purchase-arv", "280000");
    generate();
    const quote = await screen.findByTestId("ts-preview");
    expect(quote).toHaveTextContent(/Acquisition funds\s*\$160,000/);
    expect(quote).toHaveTextContent(/Rehab loan\s*\$50,000/);
    expect(quote).toHaveTextContent(/Total loan[^$]*\$210,000/);
    expect(summary()).toHaveTextContent(
      "You requested $230,000. The quote is $210,000: $160,000 toward the purchase and the full $50,000 reserved for rehab.",
    );
    expect(screen.queryByRole("alert", { name: "Confirm with Pricing" })).toBeNull();
    expect(screen.getByTestId("ts-download-pdf")).toBeEnabled();
    await user.click(emailAction());
    expect(message().value).toContain("$210,000");
    expect(message().value).toContain("$160,000");
    expect(message().value).toContain("$50,000");
    expect(message().value).not.toContain("$230,000");
    await user.click(screen.getByRole("button", { name: "Start new deal" }));
    noSheet();
    expect(screen.queryByRole("textbox", { name: "Email message" })).toBeNull();
    expect(new Set(requests)).toEqual(new Set(["/api/deal/analyze", "/api/deal/engagement"]));
  });
});
