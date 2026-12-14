import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Reviews from "./page";

const { session, execute } = vi.hoisted(() => ({ session: vi.fn(), execute: vi.fn() }));
vi.mock("@/lib/auth/session-server", () => ({ getSessionPayload: session }));
vi.mock("@/db/client", () => ({ getDb: () => ({ execute }) }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url); } }));

const example = ["2026-11", "2026-10", "2026-09"].flatMap(month =>
  ["manager", "example", ...(month === "2026-09" ? [] : ["new-rep"])].map(slug => ({
    month, slug, label: slug === "manager" ? "Manager overview" : slug,
    content: [{ tag: "h1", attrs: {}, children: [month + " " + slug] }],
  })),
);
async function open(query: Record<string, string> = {}, role = "user") {
  session.mockResolvedValue({ role });
  execute.mockResolvedValue(example);
  render(await Reviews({ searchParams: Promise.resolve(query) }));
}

afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllEnvs(); });

describe("monthly review workspace", () => {
  it("requires sign-in before querying reports, even via deep link", async () => {
    session.mockResolvedValue(null);
    await expect(Reviews({ searchParams: Promise.resolve({ view: "manager" }) })).rejects.toThrow("/login?");
    expect(execute).not.toHaveBeenCalled();
  });

  it("keeps production reviews out of preview deployments", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    await open();
    expect(execute).not.toHaveBeenCalled();
    expect(screen.getByText(/unavailable/)).toBeVisible();
  });

  it.each(["user", "admin"])("opens the latest roster with both views for %s", async role => {
    await open({}, role);
    const months = within(screen.getByRole("navigation", { name: "Review month" }));
    expect(months.getByText("November 2026")).toHaveAttribute("aria-current", "true");
    expect(months.getAllByRole("link")).toHaveLength(3);
    expect(screen.getByText("Manager overview")).toHaveAttribute("href", "/tools/reviews?month=2026-11&view=manager");
    expect(screen.getByRole("link", { name: "example" })).toHaveAttribute("href", "/tools/reviews?month=2026-11&view=example");
    expect(screen.queryByRole("article")).toBeNull();
  });

  it.each(["2026-09", "2026-10", "2026-11"])("shows the manager report to reps in %s", async month => {
    await open({ month, view: "manager" });
    expect(screen.getByRole("article")).toHaveTextContent(month + " manager");
    expect(screen.getByText("Rep reviews")).toHaveAttribute("href", "/tools/reviews?month=" + month);
    expect(screen.queryByText(/2026-.. example/)).toBeNull();
  });

  it("preserves the rep across months, with only one report displayed", async () => {
    await open({ month: "2026-10", view: "example" });
    expect(screen.getByText("September 2026")).toHaveAttribute("href", "/tools/reviews?month=2026-09&view=example");
    expect(screen.getByRole("article")).toHaveTextContent("2026-10 example");
    expect(screen.getByRole("button", { name: "Print / save PDF" })).toBeVisible();
    expect(screen.queryByText("2026-10 manager")).toBeNull();
  });

  it("does not substitute someone else's review for missing history", async () => {
    await open({ month: "2026-09", view: "new-rep" });
    expect(screen.getByRole("status")).toHaveTextContent("isn’t available");
    expect(screen.queryByRole("article")).toBeNull();
    expect(screen.queryByText("new-rep")).toBeNull();
    expect(screen.getByText("example")).toBeVisible();
  });

  it("includes collapsed notes in print and restores their previous state", async () => {
    await open({ view: "example" });
    const article = screen.getByRole("article");
    const closed = document.createElement("details");
    const expanded = document.createElement("details");
    expanded.open = true;
    article.append(closed, expanded);
    window.dispatchEvent(new Event("beforeprint"));
    expect(closed.open).toBe(true);
    window.dispatchEvent(new Event("afterprint"));
    expect(closed.open).toBe(false);
    expect(expanded.open).toBe(true);
  });
});
