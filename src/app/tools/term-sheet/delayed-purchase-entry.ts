import type { DealAnalyzeRequestV1 } from "@/lib/engines/deal/schemas/canonical-request";
import { parseLocalYmd, todayLocalYmd } from "../shared/closing-date";
import { normalizeDollars } from "./refinance-entry";

export function emptyDelayedPurchase() {
  return {
    purchaseDate: "", applicationDate: todayLocalYmd(), purchasePrice: "", paidImprovements: "",
    eligibleAcquisitionCosts: "", assignmentFees: "", sellerConcessions: "", payoff: "", existingLender: "",
    rehabPlan: "", remainingRehabCost: "", arv: "", tier: "", fico: "", requested: "",
    noteRatePercent: "", originationPointsPercent: "", originationFlatFee: "",
  };
}
export type DelayedFields = ReturnType<typeof emptyDelayedPurchase>;
export type DelayedKey = keyof DelayedFields;
type EntryResult = { request: DealAnalyzeRequestV1 } | { field: DelayedKey; message: string };

export function parseDelayedDollars(raw: string): number | undefined {
  const normalized = normalizeDollars(raw).trim();
  const value = Number(normalized);
  return /^\d+(?:\.\d{1,2})?$/.test(normalized) && Number.isSafeInteger(Math.round(value * 100)) ? value : undefined;
}

export function delayedPurchaseRequest(f: DelayedFields): EntryResult {
  if (!parseLocalYmd(f.purchaseDate)) return { field: "purchaseDate", message: "Enter the original purchase date." };
  if (!parseLocalYmd(f.applicationDate)) return { field: "applicationDate", message: "Enter the application submission date, not the closing date." };
  const price = parseDelayedDollars(f.purchasePrice);
  if (!price) return { field: "purchasePrice", message: "Enter a positive documented purchase price in dollars and cents." };
  if (!["financed", "self-funded", "complete"].includes(f.rehabPlan)) return { field: "rehabPlan", message: "Choose the status of the remaining work." };
  const ongoing = f.rehabPlan !== "complete";
  const remaining = ongoing ? parseDelayedDollars(f.remainingRehabCost) : 0;
  if (remaining === undefined || (ongoing && !remaining)) return { field: "remainingRehabCost", message: "Enter the positive cost of the remaining scope of work." };
  const arv = parseDelayedDollars(f.arv);
  if (!arv) return { field: "arv", message: "Enter a positive after-repair value." };
  const tier = f.tier.trim().replace(/^tier\s+(\d+)$/i, "$1");
  if (!tier) return { field: "tier", message: "Enter the borrower’s experience tier." };
  if (!/^\d{3}$/.test(f.fico) || Number(f.fico) > 850 || Number(f.fico) < 300) {
    return { field: "fico", message: "Enter the borrower’s FICO score (300–850)." };
  }
  const optionalMoney = {} as Record<"paidImprovements" | "eligibleAcquisitionCosts" | "assignmentFees" | "sellerConcessions" | "payoff", number>;
  for (const key of ["paidImprovements", "eligibleAcquisitionCosts", "assignmentFees", "sellerConcessions", "payoff", "requested", "originationFlatFee"] as const) {
    const n = f[key].trim() ? parseDelayedDollars(f[key]) : 0;
    if (n === undefined) return { field: key, message: "Enter a non-negative dollar amount with no more than two decimal places." };
    if (key === "requested" && f[key].trim() && !n) return { field: key, message: "Enter a positive requested total, or leave it blank for the policy maximum." };
    if (key !== "requested" && key !== "originationFlatFee") optionalMoney[key] = n;
  }
  const pricing: Record<string, number> = {};
  for (const key of ["noteRatePercent", "originationPointsPercent"] as const) {
    const raw = f[key].trim();
    if (!raw) continue;
    if (!/^\d+(?:\.\d+)?$/.test(raw) || Number(raw) > 100 || (key === "noteRatePercent" && !Number(raw))) {
      return { field: key, message: "Enter a percentage up to 100, or leave this field blank." };
    }
    pricing[key] = Number(raw);
  }
  if (f.originationFlatFee.trim()) pricing.originationFlatFee = parseDelayedDollars(f.originationFlatFee)!;
  const { payoff, ...costs } = optionalMoney;
  if (payoff > 0 && !["other", "t1f"].includes(f.existingLender)) {
    return { field: "existingLender", message: "Select who holds the existing loan." };
  }
  return { request: {
    schemaVersion: "deal_analyze.v1",
    deal: {
      purpose: "refinance", productType: "bridge_refinance", payoffAmount: payoff,
      ...(f.requested.trim() ? { requestedLoanAmount: parseDelayedDollars(f.requested)! } : {}),
      rehabBudget: f.rehabPlan === "financed" ? remaining : 0, termMonths: null,
    },
    property: { arv },
    borrower: { experienceTier: tier, fico: Number(f.fico) },
    programContext: { scenario: "delayed_purchase_rehab" },
    assumptions: {
      ...pricing, borrowingRehabFunds: f.rehabPlan === "financed",
      delayedPurchase: {
        purchaseDate: f.purchaseDate, applicationDate: f.applicationDate, purchasePrice: price,
        ...costs, ...(payoff > 0 ? { existingLender: f.existingLender } : {}),
        ongoingRehab: ongoing, remainingRehabCost: remaining,
      },
    },
  } };
}
