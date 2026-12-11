import type { DealAnalyzeRequestV1 } from "../schemas/canonical-request";
import type { AnalysisFlag, DealAnalyzeResponseV1 } from "../schemas/canonical-response";
import type { DealAnalyzePolicySnapshot } from "./policy-snapshot";

import { readReimbursementConfig } from "./reimbursement-config.server";

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

// Enforce exact monetary inputs (never coerce absent/invalid money to zero).
function cents(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  const n = Math.round(value * 100);
  return Number.isSafeInteger(n) && n / 100 === value ? n : null;
}

function utcDay(iso: unknown): number | null {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const t = Date.parse(iso + "T00:00:00Z");
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === iso ? t / 86_400_000 : null;
}

function percent(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
}

export function analyzeDelayedPurchase(
  req: DealAnalyzeRequestV1, policy: DealAnalyzePolicySnapshot, existingFlags: AnalysisFlag[] = [],
): DealAnalyzeResponseV1 {
  const { deal, borrower, assumptions } = req;
  const baseLoan = {
    purpose: deal.purpose, productType: deal.productType, termMonths: deal.termMonths,
    rehabBudget: deal.rehabBudget, payoffAmount: deal.payoffAmount,
    ...(deal.requestedLoanAmount !== undefined && { requestedLoanAmount: deal.requestedLoanAmount }),
  };
  const emptyPricing = { noteRatePercent: null, marginBps: null, discountPoints: null, lockDays: null };
  // Public remediation only: no policy values, thresholds or configuration details.
  // A field list means the rep can check the inputs; a Pricing hold is not a data-entry error.
  const hold = (message: string, action: string[] | "pricing" | "technical" = "pricing"): DealAnalyzeResponseV1 => ({
    schemaVersion: "deal_analyze.v1", loan: baseLoan,
    analysis: { status: "incomplete", flags: [{ code: "DELAYED_PURCHASE_REVIEW", severity: "high", message,
      context: Array.isArray(action) ? { disposition: "fields", fields: action } : { disposition: action } }, ...existingFlags] },
    pricing: { status: "needs_review", ...emptyPricing },
    cashToClose: { status: "needs_review", estimatedTotal: null, items: [] }, risks: [],
  });
  const input = assumptions?.delayedPurchase;
  if (deal.purpose !== "refinance" || deal.productType !== "bridge_refinance" || !isRecord(input)) {
    return hold("The builder could not read the delayed-purchase information.", "technical");
  }
  const config = readReimbursementConfig();
  if (!config) return hold("Indicative delayed-purchase terms are unavailable. Confirm with Pricing.");
  if (deal.termMonths !== null && deal.termMonths !== config.termMonths) {
    return hold("Confirm the requested loan term with Pricing.");
  }
  const bought = utcDay(input.purchaseDate), applied = utcDay(input.applicationDate);
  if (bought === null || applied === null || applied < bought || applied - bought > config.windowDays) {
    return bought === null || applied === null || applied < bought
      ? hold("Enter both documented dates. The application date cannot be earlier than the original purchase.", ["purchaseDate", "applicationDate"])
      : hold("If the documented purchase and application dates are correct, this timing needs Pricing review.");
  }
  if (typeof input.ongoingRehab !== "boolean" ||
      !config.eligibleProgress.includes(input.ongoingRehab ? "ongoing" : "complete")) {
    return hold("Confirm the appropriate refinance option for this project stage with Pricing.");
  }
  const tierKey = borrower?.experienceTier ?? "";
  if (!Object.hasOwn(config.tiers, tierKey)) return hold("Check the borrower tier or confirm terms with Pricing.");
  const rule = config.tiers[tierKey];
  const fico = borrower?.fico;
  if (fico === undefined || !Number.isInteger(fico) || fico < rule.minFico || fico > 850) {
    return hold("Check the borrower’s FICO or confirm terms with Pricing.");
  }
  const price = cents(input.purchasePrice), paid = cents(input.paidImprovements);
  const fees = cents(input.eligibleAcquisitionCosts), assignments = cents(input.assignmentFees);
  const concessions = cents(input.sellerConcessions), remaining = cents(input.remainingRehabCost);
  const arv = cents(req.property?.arv), reserve = cents(deal.rehabBudget), payoff = cents(deal.payoffAmount);
  const requested = deal.requestedLoanAmount === undefined ? undefined : cents(deal.requestedLoanAmount);
  if (!price || paid === null || fees === null || assignments === null || concessions === null ||
    !arv || reserve === null || payoff === null || remaining === null ||
    (input.ongoingRehab ? remaining === 0 : remaining !== 0) || requested === null || requested === 0) {
    const invalid = Object.entries({ purchasePrice: !price, paidImprovements: paid === null, eligibleAcquisitionCosts: fees === null,
      assignmentFees: assignments === null, sellerConcessions: concessions === null, arv: !arv, payoff: payoff === null,
      rehabPlan: reserve === null || (!input.ongoingRehab && remaining !== 0),
      remainingRehabCost: remaining === null || (input.ongoingRehab && remaining === 0), requested: requested === null || requested === 0,
    }).filter(([, problem]) => problem).map(([field]) => field);
    return hold("Check the documented amounts and use dollars and cents.", invalid);
  }
  if (payoff > 0 && ((input.existingLender !== "t1f" && input.existingLender !== "other") ||
      !config.eligibleLenders.includes(input.existingLender))) {
    return input.existingLender !== "t1f" && input.existingLender !== "other"
      ? hold("Select the lender shown on the existing payoff.", ["existingLender"])
      : hold("If the existing lender is correct, confirm the appropriate refinance option with Pricing.");
  }
  const basis = price + fees + assignments + paid - concessions;
  if (basis <= 0 || !Number.isSafeInteger(price + paid + fees + assignments + concessions) ||
    !Number.isSafeInteger(basis * Math.max(rule.ltcPct, rule.maxRehabPct)) ||
    !Number.isSafeInteger(arv * rule.arvPct) || !Number.isSafeInteger(remaining * 100)) {
    return hold("Check the purchase price, cost adjustments and property value against the acquisition documents.",
      basis <= 0 ? ["sellerConcessions", "purchasePrice", "paidImprovements", "eligibleAcquisitionCosts", "assignmentFees"]
        : ["purchasePrice", "sellerConcessions", "eligibleAcquisitionCosts", "assignmentFees", "paidImprovements", "arv", "remainingRehabCost"]);
  }
  const allowedFunding = rule.fundingShares.some(share =>
    share === 0 ? reserve === 0 : reserve > 0 && reserve === Math.floor(remaining * share / 100));
  if (!allowedFunding || (reserve > 0 && reserve < Math.round(config.minReserve * 100)) ||
    remaining > Math.floor(basis * rule.maxRehabPct / 100)) {
    return hold("Check the remaining scope and how it will be funded, or confirm this structure with Pricing.");
  }
  const published = policy.calculator.purchaseTierRules?.[tierKey];
  if (published && (published.initialAdvancePct !== rule.ltcPct / 100 ||
    published.maxArvLtvPct !== rule.arvPct / 100 || (reserve > 0 && published.rehabAdvancePct !== reserve / remaining))) {
    return hold("The applicable sizing configuration needs review. Confirm this structure with Pricing.");
  }
  const costCap = Math.floor(basis * rule.ltcPct / 100) + reserve;
  if (!Number.isSafeInteger(costCap)) return hold("Check the documented amounts before sizing.", ["purchasePrice", "paidImprovements", "remainingRehabCost"]);
  const totalCap = Math.min(costCap, Math.floor(arv * rule.arvPct / 100), Math.round(rule.maxTotal * 100));
  const total = Math.min(requested ?? totalCap, totalCap);
  const initial = total - reserve;
  if (initial < Math.round(rule.minInitial * 100)) {
    return hold("Check the requested amount, scope and ARV, or confirm this structure with Pricing.");
  }
  const rate = assumptions?.noteRatePercent ?? policy.rates?.noteRatePercent;
  const points = assumptions?.originationPointsPercent;
  const fee = assumptions?.originationFlatFee;
  if ((rate != null && (!percent(rate) || rate === 0)) || (points !== undefined && !percent(points)) ||
    (fee !== undefined && cents(fee) === null)) {
    const invalid = Object.entries({
      noteRatePercent: assumptions?.noteRatePercent != null && (!percent(rate) || rate === 0),
      originationPointsPercent: points !== undefined && !percent(points),
      originationFlatFee: fee !== undefined && cents(fee) === null,
    }).filter(([, problem]) => problem).map(([field]) => field);
    return invalid.length ? hold("Check the entered rate or fee against the intended terms.", invalid)
      : hold("An indicative rate is unavailable. Confirm the terms with Pricing.");
  }
  const flags: AnalysisFlag[] = [{ code: "DELAYED_PURCHASE_SIZED", severity: "info",
    message: "Indicative delayed-purchase sizing uses the documented cost basis and ARV; payoff does not increase the advance." }, ...existingFlags];
  if (requested !== undefined && requested > totalCap) flags.push({ code: "REQUEST_EXCEEDS_POLICY_MAX",
    severity: "medium", message: "The requested total exceeds the program limit. The sheet shows the lower indicative amount." });
  return {
    schemaVersion: "deal_analyze.v1", analysis: { status: "complete", flags },
    loan: { ...baseLoan, termMonths: config.termMonths, amount: total / 100, acquisitionLoanAmount: initial / 100, rehabLoanAmount: reserve / 100,
      delayedPurchaseCostBasis: basis / 100, initialLtcPercent: Math.round(initial / basis * 10_000) / 100,
      arvLtv: Math.round(total / arv * 10_000) / 100,
      ...(typeof points === "number" && { originationPointsPercent: points }),
      ...(typeof fee === "number" && { originationFlatFee: fee }),
    },
    pricing: { ...emptyPricing, status: "indicative", noteRatePercent: typeof rate === "number" ? rate : null,
      discountPoints: policy.rates?.discountPoints ?? null },
    // Closing proceeds after payoff are a before-fees figure, not a settlement statement.
    cashToClose: { status: "insufficient_inputs", estimatedTotal: null, items: [] }, risks: [],
  };
}
