import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decideAccess } from "@/lib/auth/access";
import { todayLocalYmd } from "./shared/closing-date";
import { NoDealAssistant } from "./no-deal-yet/no-deal-assistant";
import ToolsHubPage from "./page";
import { TermSheetGeneratorClient } from "./term-sheet/term-sheet-generator-client";
import { ToolRoleProvider } from "./tool-role-context";

const path = "/tools/borrower-submission";
const { getSessionPayload } = vi.hoisted(() => ({ getSessionPayload: vi.fn() }));
vi.mock("@/lib/auth/session-server", () => ({ getSessionPayload }));
vi.mock("@/lib/analytics/borrower-conversion", () => ({ trackConversion: vi.fn() }));

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

function expectBlankReviewLink() {
  const link = screen.getByRole("link", { name: /Borrower Submission Assistant.*new tab/i });
  expect(link).toBeVisible();
  expect(link).toHaveAttribute("href", path);
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
  expect(link).toHaveClass("print:hidden");
  expect(link.closest("form, details")).toBeNull();
}

describe("Borrower Submission Assistant entry points", () => {
  it("requires workspace authentication", () => {
    expect(decideAccess(path, null).action).toBe("need_login");
  });

  describe.each(["user", "admin"] as const)("%s", (role) => {
    it("features submission on the hub and keeps monthly reviews in More tools", async () => {
      getSessionPayload.mockResolvedValueOnce({ role });
      const { container } = render(await ToolsHubPage());
      expect(decideAccess(path, role).action).toBe("allow");
      const link = screen.getByRole("link", { name: "Open Borrower Submission Assistant" });
      expect(link).toHaveAttribute("href", path);
      const start = screen.getByRole("heading", { name: "Start here" }).closest("section")!;
      expect(within(start).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
        "Deal Sheet Builder", "Borrower Submission Assistant", "Credit Copilot",
      ]);
      const more = screen.getByRole("heading", { name: "More tools" }).closest("section")!;
      const reviews = within(more).getByRole("link", { name: "Open Rep Reviews" });
      expect(reviews).toHaveAttribute("href", "/tools/reviews");
      expect(container.querySelectorAll('a[href="/tools/reviews"]')).toHaveLength(1);
      expect(container).not.toHaveTextContent(/JSON harness|Advanced \/ Internal|Loan Pricing Engine|Property Intel/i);
    });

    it("leaves the current deal sheet open without forwarding deal inputs", () => {
      render(<ToolRoleProvider role={role}><TermSheetGeneratorClient /></ToolRoleProvider>);
      fireEvent.change(screen.getByTestId("ts-collateral-address"), { target: { value: "Sample Lane" } });
      expectBlankReviewLink();
      fireEvent.click(screen.getByTestId("ts-flow-refinance"));
      expectBlankReviewLink();
    });

    it("offers a separate review before and after a No Deal Yet follow-up", () => {
      render(<ToolRoleProvider role={role}><NoDealAssistant /></ToolRoleProvider>);
      expectBlankReviewLink();
      fireEvent.change(screen.getByLabelText("Call outcome"), { target: { value: "pending" } });
      fireEvent.change(screen.getByLabelText("Follow-up date"), { target: { value: todayLocalYmd() } });
      fireEvent.click(screen.getByRole("button", { name: "Prepare follow-up" }));
      fireEvent.change(screen.getByLabelText("Email message"), { target: { value: "Sample edit" } });
      expectBlankReviewLink();
    });
  });
});
