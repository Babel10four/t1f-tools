import type { BuildRequestResult, LoanAssistantFields, LoanAssistantFlow } from "../loan-structuring-assistant/build-deal-analyze-request";
import type { DealAnalyzeResponseV1 } from "@/lib/engines/deal/schemas/canonical-response";
import { serviceProblem, technicalProblem, type QuoteProblem } from "./quote-problem";

const labels = {
  purchasePrice: "Purchase price", rehabBudget: "Rehab budget", requestedLoanAmount: "Requested loan amount",
  payoffAmount: "Existing loan payoff", arv: "After-repair value (ARV)", asIsValue: "Current as-is value",
  termMonths: "Term (months)", fico: "FICO", experienceTier: "Experience tier", noteRatePercent: "Note rate",
  originationPointsPercent: "Lender points", originationFlatFee: "Lender fee", refinanceScenario: "Seasoned refinance with rehab",
} as const;
type FieldKey = keyof typeof labels;
function field(key: FieldKey, hint: string) { return { key, label: labels[key], hint }; }
export function singleFieldProblem(key: FieldKey, hint: string): QuoteProblem {
  return { kind: "fields", message: "Correct the entry and generate the preview again.", fields: [field(key, hint)] };
}
const refiAmounts = (): QuoteProblem => ({
  kind: "fields", message: "Enter either the existing payoff or the requested loan funds. You don’t need both.",
  fields: [field("payoffAmount", "Enter the amount owed if there is a loan to pay off."),
    field("requestedLoanAmount", "Or enter the funds requested by the borrower.")],
});
function collateral(flow: LoanAssistantFlow, seasoned: boolean): QuoteProblem {
  if (flow === "purchase" || seasoned) return singleFieldProblem("arv", "Enter a positive after-repair value so the builder can size this loan.");
  return { kind: "fields", message: "The builder needs a property value. Enter either the current as-is value or the after-repair value.",
    fields: [field("asIsValue", "Enter the property’s current value, if known."), field("arv", "Or enter the estimated value after repairs.")] };
}
export function buildProblem(failure: Extract<BuildRequestResult, { ok: false }>, fields: LoanAssistantFields): QuoteProblem {
  switch (failure.reason) {
    case "purchasePrice": return singleFieldProblem("purchasePrice", "Enter the purchase price as a number greater than zero.");
    case "rehabBudget": return singleFieldProblem("rehabBudget", "Enter a non-negative rehab budget using digits, without a dollar sign or commas.");
    case "refiAmounts": return refiAmounts();
    case "seasonedInputs": {
      const hints = {
        refinanceScenario: "Verify the selected scenario against the borrower’s actual rehab plan.",
        rehabBudget: "Enter the confirmed budget for the financed rehab.",
        arv: "Enter the positive after-repair value for this scenario.",
        experienceTier: "Check the borrower’s actual experience tier.",
      };
      const statedTierUnsupported = failure.invalidFields.includes("experienceTier") && /^(?:tier\s*|t)?\d+$/i.test(fields.experienceTier.trim());
      if (statedTierUnsupported && failure.invalidFields.length === 1) return {
        kind: "pricing", fields: [field("experienceTier", hints.experienceTier)], message: "This seasoned refinance option does not size the entered tier. If the tier and scenario are correct, ask Pricing to review the structure.",
      };
      const fixes = failure.invalidFields.filter(key => !(statedTierUnsupported && key === "experienceTier")).map(key => field(key, hints[key]));
      return { kind: "fields", fields: fixes, message: "Check the missing or inconsistent facts for the selected seasoned refinance." };
    }
  }
}
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const apiFields = new Map<string, [FieldKey, string]>([
  ["deal.purchasePrice", ["purchasePrice", "Enter a purchase price greater than zero."]],
  ["deal.requestedLoanAmount", ["requestedLoanAmount", "Enter a positive requested amount."]],
  ["deal.rehabBudget", ["rehabBudget", "Check the rehab budget. Use a non-negative number."]],
  ["deal.termMonths", ["termMonths", "Enter the loan duration as a non-negative number of months."]],
  ["property.arv", ["arv", "Enter a positive after-repair value."]],
  ["property.asIsValue", ["asIsValue", "Enter a positive current as-is value."]],
  ["borrower.fico", ["fico", "Check the score; enter a valid number no higher than 850, or leave it blank if unknown."]],
]);
export function apiProblem(status: number, body: unknown, flow: LoanAssistantFlow, fields: LoanAssistantFields): QuoteProblem {
  if (status !== 400 || !object(body)) return serviceProblem(status);
  if (body.code === "MISSING_REFI_AMOUNT" && flow === "refinance") return refiAmounts();
  if (!["MISSING_COLLATERAL_VALUE", "MISSING_PURCHASE_PRICE", "INVALID_JSON", "VALIDATION_FAILED"].includes(String(body.code))) return technicalProblem;
  const fixes = new Map<FieldKey, ReturnType<typeof field>>();
  for (const issue of Array.isArray(body.issues) ? body.issues : []) {
    const mapped = object(issue) && typeof issue.path === "string" ? apiFields.get(issue.path) : undefined;
    if (!mapped || (mapped[0] === "purchasePrice" && flow !== "purchase") || (mapped[0] === "asIsValue" && flow !== "refinance")) continue;
    fixes.set(mapped[0], field(...mapped));
  }
  if (fixes.size) return { kind: "fields", message: "Check the following entries, then generate the preview again.", fields: [...fixes.values()] };
  if (body.code === "MISSING_COLLATERAL_VALUE" && (!Array.isArray(body.issues) || body.issues.length === 0)) {
    return collateral(flow, fields.refinanceScenario === "refinance_seasoned");
  }
  if (body.code === "MISSING_PURCHASE_PRICE" && flow === "purchase") return singleFieldProblem("purchasePrice", "Enter a purchase price greater than zero.");
  return technicalProblem;
}

/** Reject a malformed OK envelope before sending it to the quote preview. */
export function hasQuoteEnvelope(body: unknown): body is DealAnalyzeResponseV1 {
  return object(body) && body.schemaVersion === "deal_analyze.v1" && object(body.loan)
    && object(body.analysis) && Array.isArray(body.analysis.flags) && body.analysis.flags.every(f => object(f) && typeof f.code === "string" && typeof f.message === "string")
    && object(body.cashToClose) && Array.isArray(body.cashToClose.items) && body.cashToClose.items.every(item => object(item) && typeof item.label === "string" && typeof item.amount === "number")
    && object(body.pricing) && Array.isArray(body.risks) && body.risks.every(risk => object(risk) && typeof risk.code === "string" && typeof risk.title === "string" && typeof risk.detail === "string");
}

export function unsizedProblem(response: DealAnalyzeResponseV1, flow: LoanAssistantFlow, fields: LoanAssistantFields): QuoteProblem | null {
  // Incomplete context and pricing warnings alone do NOT invalidate a sized, indicative quote.
  if (typeof response.loan.amount === "number" && Number.isFinite(response.loan.amount) && response.loan.amount > 0) return null;
  const codes = new Set(response.analysis.flags.map(flag => flag.code));
  if (codes.has("MISSING_COLLATERAL_VALUE")) return collateral(flow, fields.refinanceScenario === "refinance_seasoned");
  if (codes.has("PURCHASE_REHAB_HOLDBACK_SHORTFALL") || codes.has("REFINANCE_REHAB_HOLDBACK_SHORTFALL")) {
    return { kind: "pricing", message: "The loan cannot cover the full rehab reserve. Check the entered amounts against the borrower’s request. If they’re correct, ask Pricing to review this structure.",
      fields: [field("rehabBudget", "Verify the full budget for future rehab draws."),
        field("requestedLoanAmount", flow === "purchase"
          ? "Check that the total requested loan includes the future rehab reserve once."
          : "If entering a total, include the reserve once. If entering funds at closing, exclude future rehab draws."),
        flow === "refinance" && fields.refinanceScenario !== "refinance_seasoned" && Number(fields.asIsValue) > 0
          ? field("asIsValue", "Verify the current as-is value.") : field("arv", "Verify the after-repair value.")] };
  }
  if (codes.has("PURCHASE_TIER_POLICY_UNAVAILABLE") || codes.has("PURCHASE_REHAB_POLICY_UNAVAILABLE") || codes.has("SEASONED_REFINANCE_POLICY_UNAVAILABLE") || codes.has("UNSUPPORTED_PRODUCT_V1")) {
    return { kind: "pricing", message: "The builder has no verified sizing rule for this deal as entered. Ask Pricing to review the structure before quoting it." };
  }
  return technicalProblem;
}
