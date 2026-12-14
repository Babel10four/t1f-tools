import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));
import { AdminShell } from "./admin-shell";
import { ADMIN_PRIMARY_NAV } from "./admin-nav";
import type { DashboardKpis } from "@/lib/analytics/dashboard";
import { summarizeSales } from "@/lib/analytics/sales-summary";
import { AdminDashboardView } from "./dashboard/dashboard-view";
import { DocumentsManager } from "./documents/documents-manager";
import { RulesManager } from "./rules/rules-manager";
import AdminPublishHistoryPage from "./publish-history/page";

afterEach(() => {
  cleanup();
});

describe("ADMIN_PRIMARY_NAV", () => {
  it("lists dashboard, documents, rules, publish-history", () => {
    expect(ADMIN_PRIMARY_NAV.map((x) => x.href)).toEqual([
      "/admin/dashboard",
      "/admin/documents",
      "/admin/rules",
      "/admin/bindings",
      "/admin/publish-history",
    ]);
  });
});

describe("AdminShell", () => {
  it("renders admin primary navigation links", () => {
    render(
      <AdminShell>
        <p>child</p>
      </AdminShell>,
    );
    const nav = screen.getByTestId("admin-primary-nav");
    expect(withinNav(nav, "Dashboard")).toHaveAttribute("href", "/admin/dashboard");
    expect(withinNav(nav, "Documents")).toHaveAttribute("href", "/admin/documents");
    expect(withinNav(nav, "Rule Sets & Rates")).toHaveAttribute(
      "href",
      "/admin/rules",
    );
    expect(withinNav(nav, "Tool bindings")).toHaveAttribute(
      "href",
      "/admin/bindings",
    );
    expect(withinNav(nav, "Publish History")).toHaveAttribute(
      "href",
      "/admin/publish-history",
    );
  });

  it("includes deal workbench tools nav", () => {
    render(
      <AdminShell>
        <p>child</p>
      </AdminShell>,
    );
    expect(
      screen.getByRole("navigation", { name: "Tool navigation" }),
    ).toBeInTheDocument();
  });
});

function withinNav(nav: HTMLElement, name: string) {
  const link = Array.from(nav.querySelectorAll("a")).find(
    (a) => a.textContent === name,
  );
  if (!link) {
    throw new Error(`Link ${name} not found`);
  }
  return link;
}

const MOCK_KPIS: DashboardKpis = {
  windowDays: 7,
  dbAvailable: true,
  sales: summarizeSales([]),
  totals: {
    loanStructuringAssistantRuns: 3,
    dealAnalyzerRuns: 1,
    pricingCheckRuns: 2,
    cashToCloseRuns: 1,
    creditCopilotQuestions: 0,
    termSheetPreviewRuns: 2,
    termSheetTermsApiEvents: 0,
    documentUploads: 4,
    documentPublishes: 2,
    ruleSetUpdates: 1,
    sessionLogins: 5,
    propertyAnalyzeRuns: 0,
    propertyValuationRuns: 0,
    intelMarketRuns: 0,
    intelBorrowerRuns: 0,
    intelProspectRuns: 0,
  },
  errorsInWindow: 0,
  toolUsageByDay: [{ day: "2026-04-10", count: 5 }],
  toolUsageByToolKey: [{ toolKey: "loan_structuring", count: 3 }],
  stackedUsageByDay: [
    { day: "2026-04-10", counts: { deal_analyze_run: 4, session_login: 1 } },
  ],
  chartStackKeys: ["deal_analyze_run", "session_login"],
  publishedDocumentCount: 2,
  publishedRuleSets: [{ ruleType: "rates", versionLabel: "v1" }],
  termSheetCollateralAddresses: [],
  cashToCloseCollateralAddresses: [],
  recentEvents: [
    {
      id: "00000000-0000-4000-8000-000000000001",
      createdAtIso: "2026-04-10T12:00:00.000Z",
      eventType: "deal_analyze_run",
      toolKey: "term_sheet",
      role: "user",
      route: "/api/deal/analyze",
      status: "success",
      metadataPreview: '{"httpStatus":200}',
    },
  ],
};

describe("admin placeholder pages", () => {
  it("dashboard renders KPI sections when DB is available", () => {
    render(<AdminDashboardView kpis={MOCK_KPIS} />);
    expect(screen.getByTestId("admin-dashboard")).toBeInTheDocument();
    expect(screen.getByText(/Tool & API activity/i)).toBeInTheDocument();
    expect(screen.getByTestId("tool-usage-by-day")).toBeInTheDocument();
    expect(screen.getByTestId("admin-activity-log")).toBeInTheDocument();
    expect(screen.getByTestId("dashboard-usage-charts")).toBeInTheDocument();
    expect(screen.getByText("Sales Tool Engagement")).toBeInTheDocument();
    expect(screen.getByText("No objections selected.")).toBeInTheDocument();
    expect(screen.getByText("No follow-up messages copied.")).toBeInTheDocument();
  });

  it("distinguishes message copies from quote follow-through and keeps the new metrics aggregate", () => {
    const sales = summarizeSales([
      { eventType: "term_sheet_quote_ready", count: 4 },
      { eventType: "term_sheet_follow_up_copied", objective: "cash", firstForQuote: true, count: 3 },
      { eventType: "term_sheet_follow_up_copied", objective: "cash", firstForQuote: false, count: 2 },
      { eventType: "term_sheet_competitor_compared", count: 2 },
      { eventType: "term_sheet_crm_note_copied", count: 1 },
    ]);
    render(<AdminDashboardView kpis={{ ...MOCK_KPIS, sales }} />);
    const panel = screen.getByRole("region", { name: "Sales Tool Engagement" });
    expect(panel).toHaveTextContent("Quote-to-follow-up activity75%");
    expect(panel).toHaveTextContent("First message copies: 3 · Original quotes: 4");
    expect(panel).toHaveTextContent("Follow-up emails copied5");
    expect(panel).toHaveTextContent("Concerned about cash to close5");
    expect(panel).toHaveTextContent("Competitor comparisons completed2");
    expect(panel).toHaveTextContent("CRM notes copied1");
    expect(panel).not.toHaveTextContent("term_sheet_");
  });

  it("shows ranked rep interactions and the recorded action ratio", () => {
    const sales = summarizeSales([
      { eventType: "term_sheet_concern_selected", concern: "cash", count: 3 },
      { eventType: "term_sheet_concern_selected", concern: "draw", count: 1 },
      { eventType: "term_sheet_concern_action", concern: "cash", count: 2 },
    ]);
    render(<AdminDashboardView kpis={{ ...MOCK_KPIS, sales }} />);
    const panel = screen.getByRole("region", { name: "Sales Tool Engagement" });
    expect(panel).toHaveTextContent("50%");
    expect(panel).toHaveTextContent(/Cash at closing3.*Rehab funds upfront1/);
    expect(panel).not.toHaveTextContent("term_sheet_concern");
  });

  it("dashboard explains missing DB when unavailable", () => {
    render(
      <AdminDashboardView kpis={{ ...MOCK_KPIS, dbAvailable: false }} />,
    );
    expect(screen.getByTestId("admin-dashboard-db-unavailable")).toBeInTheDocument();
  });

  it("documents, rules, publish-history render", () => {
    render(<DocumentsManager initial={[]} />);
    expect(screen.getByTestId("admin-documents")).toBeInTheDocument();
    cleanup();
    render(<RulesManager initial={[]} />);
    expect(screen.getByTestId("admin-rules")).toBeInTheDocument();
    cleanup();
    render(<AdminPublishHistoryPage />);
    expect(screen.getByTestId("admin-publish-history")).toBeInTheDocument();
  });
});
