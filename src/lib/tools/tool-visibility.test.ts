import { describe, expect, it } from "vitest";
import { TOOL_RAIL_ITEMS } from "@/app/tools/tool-rail-config";
import { TOOLS_NAV_SECTIONS } from "@/app/tools/tools-registry";
import {
  filterHubPageModel,
  filterNavSections,
  filterToolRailItems,
  hrefVisibleToRole,
  primaryCtaHrefForRole,
  primaryCtaLabelForRole,
  TOOL_HREF_AUDIENCES,
  toolAudiencesForHref,
  workflowStepTitleWithoutIndex,
  workflowStepsForRole,
} from "./tool-visibility";

/** User nav: shipped rep tools only. */
const USER_NAV_HREFS = new Set([
  "/tools",
  "/tools/term-sheet",
  "/tools/no-deal-yet",
  "/tools/borrower-submission",
  "/tools/lender-call-guide",
  "/tools/reviews",
  "/tools/kpi-command",
  "/tools/credit-copilot",
  "/tools/gis",
  "/tools/email-templates",
]);

/** Submission review is linked from the hub and its source tools, not the rail. */
const USER_RAIL_HREFS = new Set([
  "/tools",
  "/tools/term-sheet",
  "/tools/no-deal-yet",
  "/tools/lender-call-guide",
  "/tools/reviews",
  "/tools/kpi-command",
  "/tools/credit-copilot",
  "/tools/gis",
  "/tools/email-templates",
]);

const UNLISTED = new Set([
  "/tools/loan-calculator",
  "/tools/pricing-calculator",
  "/tools/deal-analyzer",
  "/tools/property-intel",
]);

const USER_HIDDEN_HREFS = new Set([
  ...UNLISTED,
  "/tools/loan-structuring-assistant",
  "/tools/pricing-comparator",
  "/tools/disclosure-builder",
  "/tools/borrower-intel",
]);

describe("tool-visibility (launch restriction)", () => {
  it("documents every tool rail href in TOOL_HREF_AUDIENCES (default admin-only otherwise)", () => {
    for (const item of TOOL_RAIL_ITEMS) {
      expect(TOOL_HREF_AUDIENCES, `missing audiences for ${item.href}`).toHaveProperty(item.href);
    }
  });

  it("user sees the focused rep workspace in rail/nav; admin tools stay hidden", () => {
    const railHrefs = filterToolRailItems("user").map((i) => i.href);
    expect(new Set(railHrefs)).toEqual(USER_RAIL_HREFS);

    const navHrefs = new Set(
      filterNavSections("user").flatMap((s) => s.links.map((l) => l.href)),
    );
    expect(navHrefs).toEqual(USER_NAV_HREFS);

    for (const href of USER_HIDDEN_HREFS) {
      expect(railHrefs).not.toContain(href);
      expect(navHrefs.has(href)).toBe(false);
    }
  });

  it("user hub model shows shipped rep tools and hides advanced tools", () => {
    const hub = filterHubPageModel("user");
    expect(hub.performanceTools.map((t) => t.href)).toEqual(["/tools/reviews", "/tools/kpi-command"]);
    expect(hub.liveIntelTools.map((t) => t.href)).toEqual(["/tools/gis"]);
    expect(hub.resourcesTools.map((t) => t.href)).toEqual([
      "/tools/no-deal-yet",
      "/tools/borrower-submission",
      "/tools/lender-call-guide",
      "/tools/email-templates",
    ]);
    expect(hub.advancedTools).toHaveLength(0);
    expect(hub.executionSequence).toHaveLength(1);
    expect(hub.executionSequence.map((x) => x.tool.href)).toEqual([
      "/tools/term-sheet",
    ]);
  });

  it("primary CTA points to the visible Deal Sheet Builder for both roles", () => {
    for (const role of ["user", "admin"] as const) {
      expect(primaryCtaHrefForRole(role)).toBe("/tools/term-sheet");
      expect(primaryCtaLabelForRole(role)).toBe("Deal Sheet Builder");
      expect(hrefVisibleToRole(primaryCtaHrefForRole(role), role)).toBe(true);
    }
  });

  it("admin rail and nav omit unlisted tools and empty sections", () => {
    expect(filterToolRailItems("admin").map((i) => i.href)).toEqual(
      TOOL_RAIL_ITEMS.filter((i) => !UNLISTED.has(i.href)).map((i) => i.href),
    );
    expect(filterNavSections("admin")).toEqual(
      TOOLS_NAV_SECTIONS.map((section) => ({
        ...section,
        links: section.links.filter((link) => !UNLISTED.has(link.href)),
      })).filter((section) => section.links.length > 0),
    );
  });

  it("admin hub retains GIS, structuring and cash to close without the internal tools section", () => {
    const hub = filterHubPageModel("admin");
    expect(hub.performanceTools.map((t) => t.href)).toEqual(["/tools/reviews", "/tools/kpi-command"]);
    expect(hub.advancedTools).toHaveLength(0);
    expect(hub.liveIntelTools.map((t) => t.href)).toEqual(["/tools/gis"]);
    expect(hub.executionSequence.map((x) => x.tool.href)).toEqual([
      "/tools/loan-structuring-assistant",
      "/tools/term-sheet",
      "/tools/cash-to-close-estimator",
    ]);
    for (const href of UNLISTED) {
      expect(toolAudiencesForHref(href)).toEqual([]);
    }
  });

  it("toolAudiencesForHref returns admin-only for unknown hrefs", () => {
    expect(toolAudiencesForHref("/tools/unknown-tool")).toEqual(["admin"]);
    expect(hrefVisibleToRole("/tools/unknown-tool", "user")).toBe(false);
    expect(hrefVisibleToRole("/tools/unknown-tool", "admin")).toBe(true);
  });

  it("workflowStepTitleWithoutIndex strips leading index prefix", () => {
    expect(workflowStepTitleWithoutIndex("2. Deal Sheet")).toBe("Deal Sheet");
    expect(workflowStepTitleWithoutIndex("Deal Sheet")).toBe("Deal Sheet");
  });

  it("workflowStepsForRole renumbers labels sequentially after filtering by role", () => {
    const userSteps = workflowStepsForRole("user");
    expect(userSteps.map((s) => s.href)).toEqual([
      "/tools/term-sheet",
      "/tools/credit-copilot",
    ]);
    expect(userSteps.map((s) => s.label)).toEqual([
      "1. Deal Sheet",
      "2. Policy Q&A",
    ]);

    const adminSteps = workflowStepsForRole("admin");
    expect(adminSteps).toHaveLength(4);
    expect(adminSteps.map((s) => s.label)).toEqual([
      "1. Structure",
      "2. Deal Sheet",
      "3. Cash to Close",
      "4. Policy Q&A",
    ]);
  });
});
