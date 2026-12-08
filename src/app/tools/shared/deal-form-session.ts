import type {
  LoanAssistantFields,
  LoanAssistantFlow,
} from "../loan-structuring-assistant/build-deal-analyze-request";
import { todayLocalYmd } from "./closing-date";

/** Tab session only — cleared when the tab closes or the user clears the session. */
export const DEAL_FORM_SESSION_STORAGE_KEY = "t1f_deal_form_session_v1";
/** Delayed-purchase input draft only; separate from ordinary deal fields and never a saved quote. */
export const DELAYED_PURCHASE_DRAFT_KEY = "t1f_delayed_purchase_draft_v1";

export const DEAL_FORM_SESSION_CHANGED_EVENT = "t1f:deal-form-session-changed";

export const DEFAULT_DEAL_FORM_FIELDS: LoanAssistantFields = {
  purchasePrice: "",
  rehabBudget: "",
  arv: "",
  requestedLoanAmount: "",
  termMonths: "",
  fico: "",
  experienceTier: "",
  payoffAmount: "",
  asIsValue: "",
  refinanceScenario: "",
  borrowingRehabFunds: "yes",
  originationPointsPercent: "",
  originationFlatFee: "",
  noteRatePercent: "",
  collateralPropertyAddress: "",
  closingDate: todayLocalYmd(),
};

export type DealFormSessionPayload = {
  flow: LoanAssistantFlow;
  fields: LoanAssistantFields;
  /** Term Sheet UI only; never part of a deal analysis request. */
  purchaseReimbursementReview?: true;
};

function isLoanAssistantFlow(v: unknown): v is LoanAssistantFlow {
  return v === "purchase" || v === "refinance";
}

function isBorrowingRehabFunds(v: unknown): v is LoanAssistantFields["borrowingRehabFunds"] {
  return v === "yes" || v === "no";
}

function parseFields(raw: unknown): LoanAssistantFields | null {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const o = raw as Record<string, unknown>;
  const strings = [
    "purchasePrice",
    "rehabBudget",
    "arv",
    "requestedLoanAmount",
    "termMonths",
    "fico",
    "experienceTier",
    "payoffAmount",
    "asIsValue",
    "originationPointsPercent",
    "originationFlatFee",
    "noteRatePercent",
  ] as const;
  for (const k of strings) {
    if (typeof o[k] !== "string") {
      return null;
    }
  }
  if (!isBorrowingRehabFunds(o.borrowingRehabFunds)) {
    return null;
  }
  // Older sessions predate explicit refinance scenarios. Do not infer seasoning.
  const refinanceScenario = o.refinanceScenario ?? "";
  if (refinanceScenario !== "" && refinanceScenario !== "refinance_seasoned") {
    return null;
  }
  const collateralPropertyAddress =
    typeof o.collateralPropertyAddress === "string" ? o.collateralPropertyAddress : "";
  // Older sessions predate the closing date; default to today so the field stays populated.
  const closingDate =
    typeof o.closingDate === "string" ? o.closingDate : todayLocalYmd();
  return {
    purchasePrice: o.purchasePrice as string,
    rehabBudget: o.rehabBudget as string,
    arv: o.arv as string,
    requestedLoanAmount: o.requestedLoanAmount as string,
    termMonths: o.termMonths as string,
    fico: o.fico as string,
    experienceTier: o.experienceTier as string,
    payoffAmount: o.payoffAmount as string,
    asIsValue: o.asIsValue as string,
    refinanceScenario,
    borrowingRehabFunds: o.borrowingRehabFunds,
    originationPointsPercent: o.originationPointsPercent as string,
    originationFlatFee: o.originationFlatFee as string,
    noteRatePercent: o.noteRatePercent as string,
    collateralPropertyAddress,
    closingDate,
  };
}

export function loadDealFormSession(): DealFormSessionPayload | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(DEAL_FORM_SESSION_STORAGE_KEY);
    if (!raw?.trim()) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const o = parsed as Record<string, unknown>;
    if (!isLoanAssistantFlow(o.flow)) {
      return null;
    }
    const fields = parseFields(o.fields);
    if (!fields) {
      return null;
    }
    return {
      flow: o.flow,
      fields: o.flow === "purchase" ? { ...fields, refinanceScenario: "" } : fields,
      ...(o.flow === "refinance" && o.purchaseReimbursementReview === true ? { purchaseReimbursementReview: true } : {}),
    };
  } catch {
    return null;
  }
}

export function writeDealFormSession(payload: DealFormSessionPayload): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(
      DEAL_FORM_SESSION_STORAGE_KEY,
      JSON.stringify({
        flow: payload.flow,
        ...(payload.flow === "refinance" && payload.purchaseReimbursementReview ? { purchaseReimbursementReview: true } : {}),
        fields: payload.flow === "purchase"
          ? { ...payload.fields, refinanceScenario: "" }
          : payload.fields,
      }),
    );
    window.dispatchEvent(new Event(DEAL_FORM_SESSION_CHANGED_EVENT));
  } catch {
    // Quota / private mode — ignore
  }
}

export function clearDealFormSession(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.removeItem(DEAL_FORM_SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(DELAYED_PURCHASE_DRAFT_KEY);
    window.dispatchEvent(new Event(DEAL_FORM_SESSION_CHANGED_EVENT));
  } catch {
    // ignore
  }
}
