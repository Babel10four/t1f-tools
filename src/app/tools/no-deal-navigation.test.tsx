import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decideAccess } from "@/lib/auth/access";
import ToolsHubPage from "./page";
import { ToolRail } from "./tool-rail";

const path = "/tools/no-deal-yet";
const { getSessionPayload } = vi.hoisted(() => ({ getSessionPayload: vi.fn() }));
vi.mock("@/lib/auth/session-server", () => ({ getSessionPayload }));
vi.mock("next/navigation", () => ({ usePathname: () => path }));

afterEach(cleanup);

describe("No Deal Yet navigation", () => {
  it("requires a workspace login", () => {
    expect(decideAccess(path, null).action).toBe("need_login");
  });

  it.each(["user", "admin"] as const)("offers the assistant next to the builder for %s", async (role) => {
    expect(decideAccess(path, role).action).toBe("allow");
    getSessionPayload.mockResolvedValueOnce({ role });
    render(await ToolsHubPage());
    const link = screen.getByRole("link", { name: /No Deal Yet/ });
    expect(link).toHaveAttribute("href", path);
    expect(link.previousElementSibling).toHaveTextContent("Open Deal Sheet Builder");
    expect(link.nextElementSibling).toBeNull();
  });

  it.each(["user", "admin"] as const)("highlights the assistant in the shared desktop and mobile rail for %s", (role) => {
    render(<ToolRail role={role} />);
    const link = screen.getByRole("link", { name: "No Deal Yet", current: "page" });
    expect(link).toHaveAttribute("href", path);
    expect(link.previousElementSibling).toHaveTextContent("Deal Sheet");
    expect(link.nextElementSibling).toHaveTextContent("KPI Command");
    expect(screen.getByRole("link", { name: "Rep Reviews" }).nextElementSibling).toBeNull();
  });
});
