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
import { summarizeConversion } from "@/lib/analytics/conversion-summary";
import { summarizeSales } from "@/lib/analytics/sales-summary";
import { summarizeSubmissions } from "@/lib/analytics/submission-summary";
import { TOPICS } from "@/lib/tools/no-deal";
import { DOCUMENTS } from "@/lib/tools/submission";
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
  conversion: summarizeConversion([]),
  readiness: summarizeSubmissions([]),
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
    expect(screen.getByText("No topics selected.")).toBeInTheDocument();
    expect(screen.getByText("No documents marked missing.")).toBeInTheDocument();
  });

  it("separates missing documents, internal flags, clean checks and copies without listing individual reviews", () => {
    const readiness = summarizeSubmissions([
      { eventType: "submission_check_completed", metadata: { missing: ["agreement", "formation"], review: true }, count: 2 },
      { eventType: "submission_check_completed", metadata: { missing: ["agreement"], review: false }, count: 1 },
      { eventType: "submission_check_completed", metadata: { missing: [], review: true }, count: 1 },
      { eventType: "submission_check_completed", metadata: { missing: [], review: false }, count: 4 },
      { eventType: "submission_email_copied", metadata: {}, count: 3 },
      { eventType: "submission_handoff_copied", metadata: {}, count: 5 },
      { eventType: "submission_check_completed", metadata: { missing: ["untrusted"], review: true }, count: 99 },
      { eventType: "submission_check_completed", metadata: { missing: [], review: "false" }, count: 99 },
      { eventType: "no_deal_email_copied", metadata: { outcome: "ready" }, count: 99 },
    ]);
    render(<AdminDashboardView kpis={{ ...MOCK_KPIS, readiness }} />);
    const panel = screen.getByRole("region", { name: "Application Readiness" });
    expect(panel).toHaveTextContent("Submission checks performed8");
    expect(panel).toHaveTextContent("Flagged for internal review3");
    expect(panel).toHaveTextContent("Checks with no outstanding items4");
    expect(panel).toHaveTextContent(DOCUMENTS.agreement + "3" + DOCUMENTS.formation + "2");
    expect(panel).toHaveTextContent("Missing-item emails copied3");
    expect(panel).toHaveTextContent("Loan expert handoffs copied5");
    expect(panel).not.toHaveTextContent(/submission_|untrusted/);
    expect(screen.getByRole("region", { name: "Borrower Conversion" })).toHaveTextContent("Borrower emails0");
  });

  it("ranks all topic selections but counts one use per conversation and only Ready to apply emails as invitations", () => {
    const conversion = summarizeConversion([
      { eventType: "no_deal_topic_selected", topic: "lender", first: true, count: 1 },
      { eventType: "no_deal_topic_selected", topic: "proof", first: true, count: 1 },
      { eventType: "no_deal_topic_selected", topic: "proof", first: false, count: 2 },
      { eventType: "no_deal_follow_up_prepared", outcome: "ready", count: 4 },
      { eventType: "no_deal_email_copied", outcome: "ready", count: 2 },
      { eventType: "no_deal_email_copied", outcome: "proof", count: 3 },
      { eventType: "no_deal_crm_note_copied", outcome: "ready", count: 1 },
      { eventType: "no_deal_task_copied", outcome: "later", count: 2 },
      { eventType: "no_deal_internal_request_copied", outcome: "proof", count: 3 },
      { eventType: "no_deal_topic_selected", topic: "untrusted", first: true, count: 5 },
      { eventType: "no_deal_email_copied", outcome: "untrusted", count: 5 },
      { eventType: "term_sheet_crm_note_copied", outcome: "ready", count: 5 },
    ]);
    render(<AdminDashboardView kpis={{ ...MOCK_KPIS, conversion }} />);
    const panel = screen.getByRole("region", { name: "Borrower Conversion" });
    expect(panel).toHaveTextContent("No Deal Yet uses2");
    expect(panel).toHaveTextContent(TOPICS.proof + "3" + TOPICS.lender + "1");
    expect(panel).toHaveTextContent("Dated follow-ups prepared4");
    expect(panel).toHaveTextContent("Application invitations copied2");
    expect(panel).toHaveTextContent("Borrower emails5");
    expect(panel).toHaveTextContent("CRM notes1");
    expect(panel).toHaveTextContent("Follow-up tasks2");
    expect(panel).toHaveTextContent("Internal requests3");
    expect(panel).not.toHaveTextContent(/no_deal_|untrusted/);
    expect(screen.getByRole("region", { name: "Sales Tool Engagement" })).toHaveTextContent("CRM notes copied0");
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
