import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderReport } from "./document";

afterEach(cleanup);

describe("monthly review documents", () => {
  it("renders text literally, preserves chart labels and links only to workspace pages", () => {
    const review = "/tools/reviews?month=2026-11&view=sample";
    const { container } = render(renderReport([
      { tag: "p", attrs: { class: "note" }, children: ["<strong>Example</strong>"] },
      { tag: "a", attrs: { href: review }, children: ["Sample"] },
      { tag: "a", attrs: { href: "/tools/kpi-command" }, children: ["KPIs"] },
      {
        tag: "svg", attrs: { role: "img", "aria-label": "Activity", viewBox: "0 0 50 30" },
        children: [
          { tag: "line", attrs: { stroke: "#16665d", "stroke-width": "3" }, children: [] },
          { tag: "text", attrs: { "text-anchor": "end" }, children: ["100"] },
        ],
      },
    ]));
    expect(screen.getByText("<strong>Example</strong>")).toHaveClass("note");
    expect(container.querySelector("strong")).toBeNull();
    expect(screen.getByRole("link", { name: "Sample" })).toHaveAttribute("href", review);
    expect(screen.getByRole("link", { name: "KPIs" })).toHaveAttribute("href", "/tools/kpi-command");
    const chart = screen.getByRole("img", { name: "Activity" });
    expect(chart).toHaveAttribute("viewBox", "0 0 50 30");
    expect(chart.querySelector("line")).toHaveAttribute("stroke-width", "3");
    expect(chart.querySelector("text")).toHaveAttribute("text-anchor", "end");
  });

  it.each([
    ["script", {}],
    ["iframe", {}],
    ["a", { href: "javascript:void(0)" }],
    ["a", { href: "//example.test" }],
    ["a", { href: "/tools/reviews?month=2026-11&view=sample&extra=1" }],
    ["rect", { fill: "url(https://example.test)" }],
    ["line", { stroke: "url(#external)" }],
    ["p", { onClick: "alert(1)" }],
    ["div", { dangerouslySetInnerHTML: { __html: "<strong>Unsafe</strong>" } }],
  ])("rejects nested %s with %j", (tag, attrs) => {
    expect(() => renderReport([
      { tag: "section", attrs: {}, children: [{ tag, attrs, children: [] }] },
    ])).toThrow(/Unsupported report/);
  });
});
