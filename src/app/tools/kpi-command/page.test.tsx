import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decideAccess } from "@/lib/auth/access";
import ToolsHubPage from "../page";
import KpiCommandPage from "./page";

vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/auth/session-server", () => ({ getSessionPayload: async () => ({ role: "user" }) }));

afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe("KPI Command link-only workspace", () => {
  const exampleUrl = "https://sample-report.example-team.chatgpt.site/";

  it("adds one hub link distinct from the monthly reviews and keeps the route protected", async () => {
    render(await ToolsHubPage());
    expect(screen.getByRole("link", { name: "Open KPI Command" })).toHaveAttribute("href", "/tools/kpi-command");
    expect(screen.getByRole("link", { name: "Open Rep Reviews" })).toHaveAttribute("href", "/tools/reviews");
    expect(decideAccess("/tools/kpi-command", null).action).toBe("need_login");
    for (const role of ["user", "admin"] as const) {
      expect(decideAccess("/tools/kpi-command", role).action).toBe("allow");
    }
  });

  it("opens only the configured reporting root in a new tab", async () => {
    vi.stubEnv("T1F_KPI_DASHBOARD_URL", exampleUrl);
    const { container } = render(await KpiCommandPage());
    expect(screen.getByRole("heading", { name: "KPI Command", level: 1 })).toBeVisible();
    const link = screen.getByRole("link", { name: "Open dashboard (opens in a new tab)" });
    expect(link).toHaveAttribute("href", exampleUrl);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(container.querySelector("iframe, form")).toBeNull();
  });

  it.each([
    undefined, "", "not a URL", "http://sample-report.example-team.chatgpt.site/",
    "https://example.com/", exampleUrl + "admin", exampleUrl + "?rep=example",
    exampleUrl + "#owner", "https://owner@sample-report.example-team.chatgpt.site/",
  ])("shows no link when the reporting root is missing or unsuitable (%s)", async (value) => {
    vi.stubEnv("T1F_KPI_DASHBOARD_URL", value);
    render(await KpiCommandPage());
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText(/link is not available in this workspace/)).toBeVisible();
  });
});
