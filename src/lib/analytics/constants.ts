export const SALES_EVENT_TYPES = {
  compared: "term_sheet_options_compared",
  selected: "term_sheet_alternative_selected",
  exported: "term_sheet_exported_after_comparison",
  concern: "term_sheet_concern_selected",
  action: "term_sheet_concern_action",
  quoted: "term_sheet_quote_ready",
  followUp: "term_sheet_follow_up_copied",
  competitor: "term_sheet_competitor_compared",
  crm: "term_sheet_crm_note_copied",
} as const;

export const SALES_ALTERNATIVE_TOOL_KEY = "term_sheet_alternative";

export const SUBMISSION_TOOL_KEY = "borrower_submission";
export const SUBMISSION_EVENT_TYPES = {
  submissionCheck: "submission_check_completed",
  submissionEmail: "submission_email_copied",
  submissionHandoff: "submission_handoff_copied",
} as const;

export const CONVERSION_TOOL_KEY = "no_deal";
export const CONVERSION_EVENT_TYPES = {
  topic: "no_deal_topic_selected",
  prepared: "no_deal_follow_up_prepared",
  email: "no_deal_email_copied",
  note: "no_deal_crm_note_copied",
  task: "no_deal_task_copied",
  request: "no_deal_internal_request_copied",
} as const;

/**
 * ANALYTICS-001 — explicit event taxonomy (no vague catch-all types).
 * `tool_key` aligns with spec examples; optional headers use these values.
 */
export const ANALYTICS_EVENT_TYPES = [
  "session_login",
  "deal_analyze_run",
  "term_sheet_generated",
  ...Object.values(SALES_EVENT_TYPES),
  ...Object.values(CONVERSION_EVENT_TYPES),
  ...Object.values(SUBMISSION_EVENT_TYPES),
  "pricing_check_run",
  "cash_to_close_run",
  "credit_copilot_question",
  /** Voice harness — not Credit Copilot (TICKET-009A). */
  "voice_session_run",
  "property_analyze_run",
  "property_valuation_run",
  "property_dossier_run",
  "intel_market_run",
  "intel_borrower_run",
  "intel_prospect_run",
  "intel_competitor_sweep",
  "document_uploaded",
  "document_published",
  "rule_set_updated",
] as const;

export type AnalyticsEventType = (typeof ANALYTICS_EVENT_TYPES)[number];

/** Suggested tool_key values (spec + internal harness; canonical analyze keys in kpi-semantics). */
export const ANALYTICS_TOOL_KEYS = [
  "loan_structuring_assistant",
  "pricing_calculator",
  "cash_to_close_estimator",
  "term_sheet",
  SALES_ALTERNATIVE_TOOL_KEY,
  CONVERSION_TOOL_KEY,
  SUBMISSION_TOOL_KEY,
  "credit_copilot",
  /** Voice session API — not Credit Copilot (TICKET-009A). */
  "voice_operator",
  "deal_analyzer",
  /** POST /api/property/analyze */
  "property_analyzer",
  /** POST /api/property/valuation */
  "property_valuation",
  /** POST /api/property/dossier */
  "property_dossier",
  /** POST /api/intel/market */
  "market_intel",
  /** POST /api/intel/borrower */
  "borrower_intel",
  /** POST /api/intel/prospect */
  "prospect_intel",
  /** GET /api/intel/competitor/cron — nightly sweep */
  "competitor_intel",
] as const;

export type AnalyticsToolKey = (typeof ANALYTICS_TOOL_KEYS)[number];

/** Clients send this header on POST /api/deal/analyze to disambiguate KPIs (body unchanged). */
export const ANALYTICS_TOOL_KEY_HEADER = "x-t1f-tool-key";

export const ANALYTICS_STATUS = ["success", "error"] as const;
export type AnalyticsStatus = (typeof ANALYTICS_STATUS)[number];

/** Max JSON metadata size (chars) stored server-side — keeps rows bounded. */
export const ANALYTICS_METADATA_MAX_CHARS = 12_000;
