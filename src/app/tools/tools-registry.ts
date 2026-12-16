/**
 * Single source of truth for /tools hub + shell navigation (TICKET-006, BRAND-001).
 * Keep labels, hrefs, and group membership in sync here only. Routes stay fixed — display names only.
 *
 * Role-based **visibility** (user vs admin) is filtered at render time — see
 * {@link TOOL_HREF_AUDIENCES} in `@/lib/tools/tool-visibility` (do not fork href lists there).
 */

export type LiveToolDef = {
  href: string;
  label: string;
  /** One-line workflow description for hub cards. */
  description: string;
  ctaLabel: string;
};

export type AdvancedToolDef = {
  href: string;
  label: string;
  description: string;
  ctaLabel: string;
};

/** Primary CTA on the hub while the Loan Calculator is temporarily hidden. */
export const HUB_PRIMARY_CTA_HREF = "/tools/term-sheet" as const;

export const TOOL_HUB = {
  href: "/tools",
  navLabel: "Overview",
} as const;

/** Shipped execution tools — routes unchanged; labels are BRAND-001 display names. */
export const LIVE_TOOLS: LiveToolDef[] = [
  {
    href: "/tools/loan-calculator",
    label: "Loan Calculator",
    description:
      "Size and price a T1F loan with tier, market, construction, and virtual-inspection eligibility checks.",
    ctaLabel: "Open",
  },
  {
    href: "/tools/loan-structuring-assistant",
    label: "Deal Structuring Copilot",
    description:
      "Guided Bridge purchase and refinance inputs with full deal analysis results.",
    ctaLabel: "Open",
  },
  {
    href: "/tools/term-sheet",
    label: "Deal Sheet Builder",
    description:
      "Internal HTML term-sheet preview from deal analysis — indicative, non-binding.",
    ctaLabel: "Open",
  },
  {
    href: "/tools/cash-to-close-estimator",
    label: "Cash to Close Calculator",
    description:
      "Cash-to-close-first view of line items and totals from deal analysis.",
    ctaLabel: "Open",
  },
  {
    href: "/tools/pricing-calculator",
    label: "Loan Pricing Engine",
    description:
      "Pricing-first layout for rate readiness and policy context from the same analyze API.",
    ctaLabel: "Open",
  },
];

/** Intel Layer — live (INTEL-001). Firecrawl + GPT borrower intelligence. */
export const BORROWER_INTEL_TOOL: LiveToolDef = {
  href: "/tools/borrower-intel",
  label: "Borrower Intel",
  description:
    "Generate a structured Borrower Snapshot (experience, markets, buy box, risk flags) from public web sources via Firecrawl + GPT.",
  ctaLabel: "Open",
};

/** Intel Layer — live (INTEL-001). Firecrawl + GPT property dossier. */
export const PROPERTY_INTEL_TOOL: LiveToolDef = {
  href: "/tools/property-intel",
  label: "Property Intel",
  description:
    "Assemble a Property Dossier (listing & price history, prior sales, tax history, market notes) for an address via Firecrawl + GPT.",
  ctaLabel: "Open",
};

/** Market research — live T1F geospatial explorer. */
export const T1F_GIS_TOOL: LiveToolDef = {
  href: "/tools/gis",
  label: "T1F GIS",
  description:
    "Explore covered lending markets with months of supply, Zillow, Redfin, Census, and private-lending activity.",
  ctaLabel: "Open",
};

export const LIVE_INTEL_TOOLS: LiveToolDef[] = [
  T1F_GIS_TOOL,
  PROPERTY_INTEL_TOOL,
];

/** Rep performance — monthly coaching and review workspace. */
export const REP_REVIEWS_TOOL: LiveToolDef = {
  href: "/tools/reviews",
  label: "Rep Reviews",
  description:
    "Open monthly coaching and performance reviews for every account executive.",
  ctaLabel: "Open",
};

export const KPI_COMMAND_TOOL: LiveToolDef = {
  href: "/tools/kpi-command",
  label: "KPI Command",
  description: "Open the existing sales performance dashboard to compare activity and results by reporting period.",
  ctaLabel: "Open",
};

export const REP_PERFORMANCE_TOOLS: LiveToolDef[] = [REP_REVIEWS_TOOL, KPI_COMMAND_TOOL];

/** Decision layer — live (TICKET-009). */
export const CREDIT_COPILOT_TOOL: LiveToolDef = {
  href: "/tools/credit-copilot",
  label: "Credit Copilot",
  description:
    "Internal Q&A on the published credit policy (extracted text only) — not an underwriting decision.",
  ctaLabel: "Open",
};

export const NO_DEAL_YET_TOOL: LiveToolDef = {
  href: "/tools/no-deal-yet",
  label: "No Deal Yet",
  description: "Handle objections and prepare a follow-up before there’s a property to quote.",
  ctaLabel: "Open",
};

export const BORROWER_SUBMISSION_TOOL: LiveToolDef = {
  href: "/tools/borrower-submission",
  label: "Borrower Submission Assistant",
  description: "Check application documents, draft a follow-up and prepare a loan expert handoff.",
  ctaLabel: "Open",
};

export const LENDER_CALL_GUIDE_TOOL: LiveToolDef = {
  href: "/tools/lender-call-guide",
  label: "Lender Call Guide",
  description: "Look up a lender, review borrower-reported pricing and find questions to ask on your call.",
  ctaLabel: "Open",
};

export const EMAIL_TEMPLATES_TOOL: LiveToolDef = {
  href: "/tools/email-templates",
  label: "Email Templates",
  description:
    "Ready-to-send email drafts for prospecting, intake, status updates, conditions, closing, and servicing — copy, personalize the merge fields, and send.",
  ctaLabel: "Open",
};

export const RESOURCES_TOOLS: LiveToolDef[] = [
  NO_DEAL_YET_TOOL,
  BORROWER_SUBMISSION_TOOL,
  LENDER_CALL_GUIDE_TOOL,
  EMAIL_TEMPLATES_TOOL,
];

/** Shipped deal tools only. Unfinished placeholders stay out of the rep workspace. */
export const EXECUTION_LAYER_SEQUENCE: Array<{
  kind: "live";
  tool: LiveToolDef;
}> = LIVE_TOOLS.map((tool) => ({ kind: "live", tool }));

export const ADVANCED_TOOLS: AdvancedToolDef[] = [
  {
    href: "/tools/deal-analyzer",
    label: "Deal Analyzer (JSON harness)",
    description:
      "Advanced: paste raw JSON for POST /api/deal/analyze — for contract checks and power users.",
    ctaLabel: "Open harness",
  },
];

export type NavLink = {
  href: string;
  label: string;
  isPlaceholder: boolean;
};

export type NavSection = {
  id:
    | "hub"
    | "execution"
    | "performance"
    | "intel"
    | "decision"
    | "resources"
    | "advanced";
  title: string;
  links: NavLink[];
};

export const TOOLS_NAV_SECTIONS: NavSection[] = [
  {
    id: "hub",
    title: "Overview",
    links: [
      { href: TOOL_HUB.href, label: TOOL_HUB.navLabel, isPlaceholder: false },
    ],
  },
  {
    id: "execution",
    title: "Build & Quote",
    links: EXECUTION_LAYER_SEQUENCE.map((item) => ({
      href: item.tool.href,
      label: item.tool.label,
      isPlaceholder: false,
    })),
  },
  {
    id: "performance",
    title: "Rep Performance",
    links: REP_PERFORMANCE_TOOLS.map((t) => ({
      href: t.href,
      label: t.label,
      isPlaceholder: false,
    })),
  },
  {
    id: "intel",
    title: "Property Research",
    links: LIVE_INTEL_TOOLS.map((t) => ({
      href: t.href,
      label: t.label,
      isPlaceholder: false,
    })),
  },
  {
    id: "decision",
    title: "Policy",
    links: [
      {
        href: CREDIT_COPILOT_TOOL.href,
        label: CREDIT_COPILOT_TOOL.label,
        isPlaceholder: false,
      },
    ],
  },
  {
    id: "resources",
    title: "Rep Resources",
    links: RESOURCES_TOOLS.map((t) => ({
      href: t.href,
      label: t.label,
      isPlaceholder: false,
    })),
  },
  {
    id: "advanced",
    title: "Advanced / Internal",
    links: ADVANCED_TOOLS.map((t) => ({
      href: t.href,
      label: t.label,
      isPlaceholder: false,
    })),
  },
];
