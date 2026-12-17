import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoanCalculatorClient } from "./loan-calculator-client";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("LoanCalculatorClient", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              snapshot: { lastUpdated: "2026-12-03", dataThrough: "2026-11-30", sourceVersion: "v12.09.26" },
              cities: [
                {
                  state: "FL",
                  regionId: 10001,
                  city: "Example Bay, FL",
                  periodEnd: "2026-11-30",
                  monthsOfSupply: 6.1,
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        ),
      ),
    );
  });

  it("loads a state market, calculates the workbook example, and renders eligibility", async () => {
    const user = userEvent.setup();
    render(<LoanCalculatorClient />);
    const form = screen.getByTestId("loan-calculator-form");
    expect(screen.getByText("Construction advance formula updated Dec 9, 2026")).toBeInTheDocument();

    await user.selectOptions(within(form).getByLabelText("Property state *"), "FL");
    await waitFor(() => {
      expect(screen.getByText(/Market data through Nov 30, 2026/)).toBeInTheDocument();
    });
    await user.type(within(form).getByLabelText("City *"), "Example Bay, FL");
    await user.selectOptions(within(form).getByLabelText("Borrower tier *"), "2");
    await user.type(within(form).getByLabelText("Guarantor FICO *"), "736");
    await user.type(within(form).getByLabelText("Flips completed with T1F *"), "0");
    await user.type(within(form).getByLabelText("Purchase price *"), "250000");
    await user.type(within(form).getByLabelText("After-repair value *"), "1000000");
    await user.type(within(form).getByLabelText("Rehab budget *"), "50000");
    await user.type(within(form).getByLabelText("Financed rehab holdback *"), "50000");
    await user.type(within(form).getByLabelText("Requested borrower points"), "1");
    await user.click(within(form).getByTestId("loan-calculator-submit"));

    const results = await screen.findByTestId("loan-calculator-results");
    expect(within(results).getAllByText("$275,000").length).toBeGreaterThan(0);
    expect(within(results).getAllByText("$225,000").length).toBeGreaterThan(0);
    expect(within(results).getAllByText("9.875%")).toHaveLength(2);
    expect(within(results).getAllByText("Not eligible")).toHaveLength(2);
  });

  async function fillPurchase(form: HTMLElement, user: ReturnType<typeof userEvent.setup>) {
    await user.selectOptions(within(form).getByLabelText("Borrower tier *"), "1");
    await user.type(within(form).getByLabelText("Guarantor FICO *"), "736");
    await user.type(within(form).getByLabelText("Flips completed with T1F *"), "3");
    await user.type(within(form).getByLabelText("Purchase price *"), "250000");
    await user.type(within(form).getByLabelText("After-repair value *"), "1000000");
    await user.type(within(form).getByLabelText("Rehab budget *"), "50000");
    await user.type(within(form).getByLabelText("Financed rehab holdback *"), "50000");
  }

  it("does not choose silently between duplicate market names", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      snapshot: { lastUpdated: "2026-12-03", dataThrough: "2026-11-30", sourceVersion: "v12.09.26" },
      cities: [
        { state: "CA", city: "Example Valley, CA", regionId: 10002, monthsOfSupply: 2.2, periodEnd: "2026-11-30" },
        { state: "CA", city: "Example Valley, CA", regionId: 10003, monthsOfSupply: 15.1, periodEnd: "2026-11-30" },
      ],
    })));
    const user = userEvent.setup();
    render(<LoanCalculatorClient />);
    const form = screen.getByTestId("loan-calculator-form");
    await user.selectOptions(within(form).getByLabelText("Property state *"), "CA");
    await screen.findByText(/Market data through Nov 30, 2026/);
    const city = within(form).getByLabelText("City *");
    await user.type(city, "Example Valley, CA");
    expect(screen.getByText(/Multiple regions share this name/)).toBeInTheDocument();
    await fillPurchase(form, user);
    await user.click(within(form).getByTestId("loan-calculator-submit"));
    expect((await screen.findAllByText("Not verified")).length).toBe(2);
    await user.clear(city);
    await user.type(city, "Example Valley, CA (region 10002)");
    expect(screen.getByText(/2.2 months of supply/)).toBeInTheDocument();
    await user.click(within(form).getByTestId("loan-calculator-submit"));
    expect((await screen.findAllByText("Eligible")).length).toBe(2);
  });

  it("allows basic pricing and sizing when the private market store is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 503 })));
    const user = userEvent.setup();
    render(<LoanCalculatorClient />);
    const form = screen.getByTestId("loan-calculator-form");
    await user.selectOptions(within(form).getByLabelText("Property state *"), "CO");
    await screen.findByText(/You can still calculate basic loan sizing and pricing/);
    await user.type(within(form).getByLabelText("City *"), "Example Ridge, CO");
    await fillPurchase(form, user);
    await user.click(within(form).getByTestId("loan-calculator-submit"));
    const results = await screen.findByTestId("loan-calculator-results");
    expect(within(results).getAllByText("$225,000").length).toBeGreaterThan(0);
    expect(within(results).getAllByText("Not verified")).toHaveLength(2);
  });

  it("requires an exact eligible city selection", async () => {
    const user = userEvent.setup();
    render(<LoanCalculatorClient />);
    const form = screen.getByTestId("loan-calculator-form");
    await user.selectOptions(within(form).getByLabelText("Property state *"), "FL");
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await user.type(within(form).getByLabelText("City *"), "Not a city");
    await user.click(within(form).getByTestId("loan-calculator-submit"));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Select an eligible city from the market data list.",
    );
  });
});
