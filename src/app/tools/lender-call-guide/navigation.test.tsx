import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ToolsNav } from "@/components/tools/tools-nav";
import ToolsHubPage from "../page";
import { ToolRail } from "../tool-rail";

const { session } = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("@/lib/auth/session-server", () => ({ getSessionPayload: session }));
vi.mock("next/navigation", () => ({ usePathname: () => "/tools/term-sheet" }));

afterEach(cleanup);

it.each(["user", "admin"] as const)("opens the guide in a new tab for %s without replacing the current tool", async role => {
  session.mockResolvedValue({ role });
  render(<>{await ToolsHubPage()}<ToolRail role={role} /><ToolsNav role={role} /></>);
  const more = screen.getByRole("heading", { name: "More tools" }).closest("section")!;
  const rail = screen.getByRole("navigation", { name: "Workbench tools" });
  const nav = screen.getByRole("navigation", { name: "Tool navigation" });
  for (const section of [more, rail, nav]) {
    const link = within(section).getByRole("link", { name: /Call Guide.*new tab/ });
    expect(link).toHaveAttribute("href", "/tools/lender-call-guide");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  expect(within(rail).getByRole("link", { current: "page" })).toHaveTextContent("Deal Sheet");
  expect(within(rail).getByRole("link", { name: "KPI Command" })).not.toHaveAttribute("target");
});
