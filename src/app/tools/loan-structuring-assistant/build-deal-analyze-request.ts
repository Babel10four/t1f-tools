import type { DealAnalyzeRequestV1 } from "@/lib/engines/deal/schemas/canonical-request";
import { DEAL_ANALYZE_SCHEMA_VERSION } from "@/lib/engines/deal/schemas/deal-analyze-constants";

export type LoanAssistantFlow = "purchase" | "refinance";

/** Controlled form strings; numbers only on the wire after parse. */
export type LoanAssistantFields = {
  purchasePrice: string;
  rehabBudget: string;
  arv: string;
  requestedLoanAmount: string;
  termMonths: string;
  fico: string;
  experienceTier: string;
  payoffAmount: string;
  asIsValue: string;
  /** Explicit opt-in; selecting confirms >180-day seasoning. Never inferred from values. */
  refinanceScenario?: "" | "refinance_seasoned";
  /** When "no", the full approved loan is treated as acquisition; rehab loan is zero. */
  borrowingRehabFunds: "yes" | "no";
  /** Percent points (e.g. 0.65 for 0.65%). */
  originationPointsPercent: string;
  /** Flat lender / loan fee in dollars. */
  originationFlatFee: string;
  /** Indicative note rate (%), 0–100; sent as `assumptions.noteRatePercent`. */
  noteRatePercent: string;
  /**
   * Optional subject property mailing-style address for admin analytics only
   * (`assumptions.collateralPropertyAddress`); not used by the deal engine.
   */
  collateralPropertyAddress: string;
  /**
   * User-selected closing date (`YYYY-MM-DD`) used for cash-to-close / term-sheet per-diem
   * interest. Display-only — not sent to the deal engine. Blank falls back to today.
   */
  closingDate: string;
};

const MAX_COLLATERAL_ADDRESS_CHARS = 500;

function buildAssumptions(
  fields: LoanAssistantFields,
): Record<string, unknown> | undefined {
  const assumptions: Record<string, unknown> = {
    borrowingRehabFunds: fields.borrowingRehabFunds === "yes",
  };
  const addr = fields.collateralPropertyAddress.trim();
  if (addr !== "") {
    assumptions.collateralPropertyAddress = addr.slice(0, MAX_COLLATERAL_ADDRESS_CHARS);
  }
  const points = parseNonNegNumber(fields.originationPointsPercent);
  if (points !== undefined) {
    assumptions.originationPointsPercent = points;
  }
  const fee = parseNonNegNumber(fields.originationFlatFee);
  if (fee !== undefined) {
    assumptions.originationFlatFee = fee;
  }
  const noteRate = parseNoteRatePercent(fields.noteRatePercent);
  if (noteRate !== undefined) {
    assumptions.noteRatePercent = noteRate;
  }
  return assumptions;
}

function parsePositiveNumber(s: string): number | undefined {
  const t = s.trim();
  if (t === "") {
    return undefined;
  }
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) {
    return undefined;
  }
  return n;
}

function parseNonNegNumber(s: string): number | undefined {
  const t = s.trim();
  if (t === "") {
    return undefined;
  }
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) {
    return undefined;
  }
  return n;
}

function parseNoteRatePercent(s: string): number | undefined {
  const t = s.trim();
  if (t === "") {
    return undefined;
  }
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > 100) {
    return undefined;
  }
  return n;
}

function parseTermMonths(s: string): number | null {
  const t = s.trim();
  if (t === "") {
    return null;
  }
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) {
    return null;
  }
  return n;
}

export type BuildRequestResult =
  | { ok: true; request: DealAnalyzeRequestV1 }
  | { ok: false; reason: "rehabBudget" | "purchasePrice" | "refiAmounts"; clientHint: string }
  | { ok: false; reason: "seasonedInputs"; invalidFields: SeasonedInput[]; clientHint: string };

type SeasonedInput = "rehabBudget" | "refinanceScenario" | "arv" | "experienceTier";

/**
 * Serialize the form into the frozen canonical request shape (TICKET-003).
 * Returns a client-side hint when required fields are missing (non-blocking elsewhere).
 */
export function buildDealAnalyzeRequest(
  flow: LoanAssistantFlow,
  fields: LoanAssistantFields,
): BuildRequestResult {
  const termMonths = parseTermMonths(fields.termMonths);
  const rehab = parseNonNegNumber(fields.rehabBudget);
  if (fields.rehabBudget.trim() !== "" && rehab === undefined) {
    return {
      ok: false,
      reason: "rehabBudget",
      clientHint: "Rehab budget must be a non-negative number.",
    };
  }
  const rehabBudget = rehab ?? 0;

  const borrower: NonNullable<DealAnalyzeRequestV1["borrower"]> = {};
  const fico = parsePositiveNumber(fields.fico);
  if (fico !== undefined) {
    borrower.fico = fico;
  }
  const tier = fields.experienceTier.trim();
  if (tier !== "") {
    borrower.experienceTier = tier;
  }
  const hasBorrower = Object.keys(borrower).length > 0;

  if (flow === "purchase") {
    const purchasePrice = parsePositiveNumber(fields.purchasePrice);
    if (purchasePrice === undefined) {
      return {
        ok: false,
        reason: "purchasePrice",
        clientHint:
          "Purchase price is required and must be a positive number.",
      };
    }
    const requestedLoanAmount = parsePositiveNumber(fields.requestedLoanAmount);
    const deal: DealAnalyzeRequestV1["deal"] = {
      purpose: "purchase",
      productType: "bridge_purchase",
      purchasePrice,
      rehabBudget,
      termMonths,
    };
    if (requestedLoanAmount !== undefined) {
      deal.requestedLoanAmount = requestedLoanAmount;
    }

    const property: NonNullable<DealAnalyzeRequestV1["property"]> = {};
    const arv = parsePositiveNumber(fields.arv);
    if (arv !== undefined) {
      property.arv = arv;
    }
    const hasProperty = Object.keys(property).length > 0;

    const request: DealAnalyzeRequestV1 = {
      schemaVersion: DEAL_ANALYZE_SCHEMA_VERSION,
      deal,
      assumptions: buildAssumptions(fields),
      ...(hasProperty ? { property } : {}),
      ...(hasBorrower ? { borrower } : {}),
    };
    return { ok: true, request };
  }

  const payoffAmount = parsePositiveNumber(fields.payoffAmount);
  const requestedLoanAmount = parsePositiveNumber(fields.requestedLoanAmount);
  if (payoffAmount === undefined && requestedLoanAmount === undefined) {
    return {
      ok: false,
      reason: "refiAmounts",
      clientHint:
        "Enter at least one of payoff amount or requested loan amount (positive numbers).",
    };
  }

  const deal: DealAnalyzeRequestV1["deal"] = {
    purpose: "refinance",
    productType: "bridge_refinance",
    rehabBudget,
    termMonths,
  };
  if (payoffAmount !== undefined) {
    deal.payoffAmount = payoffAmount;
  }
  if (requestedLoanAmount !== undefined) {
    deal.requestedLoanAmount = requestedLoanAmount;
  }

  const property: NonNullable<DealAnalyzeRequestV1["property"]> = {};
  const asIsValue = parsePositiveNumber(fields.asIsValue);
  if (asIsValue !== undefined) {
    property.asIsValue = asIsValue;
  }
  const arv = parsePositiveNumber(fields.arv);
  const seasonedRefinance = fields.refinanceScenario === "refinance_seasoned";
  const invalidFields: SeasonedInput[] = [];
  if (seasonedRefinance) {
    if (fields.borrowingRehabFunds !== "yes") invalidFields.push("refinanceScenario");
    else if (rehabBudget <= 0) invalidFields.push("rehabBudget");
    if (arv === undefined) invalidFields.push("arv");
    if (!/^(?:tier\s*|t)?[01]$/i.test(tier)) invalidFields.push("experienceTier");
  }
  if (invalidFields.length) {
    return {
      ok: false,
      reason: "seasonedInputs",
      invalidFields,
      clientHint:
        "Seasoned refinance with rehab requires a positive rehab budget, Taking rehab funds = Yes, a positive ARV, and experience Tier 0 or Tier 1. Confirm the property has been held for more than 180 days, or deselect this scenario to use generic refinance. No fallback calculation has been run.",
    };
  }
  if (arv !== undefined) {
    property.arv = arv;
  }
  const hasProperty = Object.keys(property).length > 0;

  const request: DealAnalyzeRequestV1 = {
    schemaVersion: DEAL_ANALYZE_SCHEMA_VERSION,
    deal,
    assumptions: buildAssumptions(fields),
    ...(seasonedRefinance
      ? { programContext: { scenario: "refinance_seasoned" as const } }
      : {}),
    ...(hasProperty ? { property } : {}),
    ...(hasBorrower ? { borrower } : {}),
  };
  return { ok: true, request };
}
