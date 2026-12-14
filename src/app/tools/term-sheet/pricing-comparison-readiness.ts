import type { LoanStructure } from "@/lib/tools/pricing-comparison";

type Kind = "money" | "percent" | "months";
type Value = { status: "missing" | "invalid"; value: null } | { status: "known"; value: number };
const missing: Value = { status: "missing", value: null };
const invalid: Value = { status: "invalid", value: null };

function parse(raw: string, kind: Kind, min: number, max: number): Value {
  const trimmed = raw.trim();
  if (!trimmed) return missing;
  const core = kind === "money" ? trimmed.replace(/^\$\s*/, "")
    : kind === "percent" ? trimmed.replace(/\s*%$/, "") : trimmed;
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,12})?|\.\d{1,12})$/.test(core)
    || (kind !== "money" && core.includes(",")) || (kind === "money" && (core.split(".")[1]?.length ?? 0) > 2)) return invalid;
  const value = Number(core.replaceAll(",", ""));
  if (!Number.isFinite(value) || value < min || value > max) return invalid;
  return { status: "known", value };
}

export const money = (s: string) => parse(s, "money", 0, Number.MAX_SAFE_INTEGER / 100);
const positiveMoney = (s: string) => parse(s, "money", 0.01, Number.MAX_SAFE_INTEGER / 100);
export const percent = (s: string) => parse(s, "percent", 0, 100);
export const months = (s: string) => parse(s, "months", Number.MIN_VALUE, Number.MAX_SAFE_INTEGER);
type SideRaw = {
  structure: LoanStructure;
  leveragePercentOfPurchase: string;
  ratePercent: string;
  originationPointsPercent: string;
  adminFees: string;
};
type Raw = {
  purchasePrice: string;
  initialLoanAmount: string;
  holdbackAmount: string;
  avgHoldbackDisbursedPct: string;
  loanDurationMonths: string;
  t1f: SideRaw;
  competitor: SideRaw;
};

export function getComparisonReadiness(raw: Raw) {
  const purchase = positiveMoney(raw.purchasePrice);
  const initial = positiveMoney(raw.initialLoanAmount);
  const holdback = money(raw.holdbackAmount);
  const average = percent(raw.avgHoldbackDisbursedPct);
  const duration = months(raw.loanDurationMonths);
  const fields: Record<string, Value> = {
    "pc-purchase-price": purchase,
    "pc-initial-loan": initial,
    "pc-holdback": holdback,
    "pc-avg-holdback": average,
    "pc-duration": duration,
  };
  const messages: string[] = [];
  function need(field: Value, label: string, required = true) {
    if (field.status === "invalid") messages.push(`Check ${label}.`);
    else if (required && field.status === "missing") messages.push(`Enter ${label}.`);
  }

  function side(rawSide: SideRaw, key: "t1f" | "comp", label: string) {
    const leverage = parse(rawSide.leveragePercentOfPurchase, "percent", Number.MIN_VALUE, 100);
    const rate = percent(rawSide.ratePercent);
    const points = percent(rawSide.originationPointsPercent);
    const fees = money(rawSide.adminFees);
    fields[`pc-${key}-leverage`] = leverage;
    fields[`pc-${key}-rate`] = rate;
    fields[`pc-${key}-points`] = points;
    fields[`pc-${key}-admin`] = fees;
    need(leverage, `${label} leverage`, false);
    need(rate, `${label} rate`);
    need(points, `${label} points`);
    need(fees, `${label} admin fees`);

    const usesLeverage = leverage.status === "known";
    const acquisition = usesLeverage ? purchase.status === "known"
      : leverage.status === "missing" && initial.status === "known";
    const totalLoan = acquisition && holdback.status === "known";
    const interest = totalLoan && rate.status === "known" && duration.status === "known"
      && (holdback.value === 0 || average.status === "known");
    const origination = totalLoan && points.status === "known";
    const admin = fees.status === "known";
    return {
      ready: { acquisition, totalLoan, downPayment: acquisition && purchase.status === "known", interest, origination, admin,
        cost: interest && origination && admin, revenue: origination && admin },
      model: {
        structure: rawSide.structure,
        leveragePercentOfPurchase: leverage.value,
        ratePercent: rate.value ?? 0,
        originationPointsPercent: points.value ?? 0,
        adminFees: fees.value ?? 0,
      },
    };
  }

  const usesSharedAmount = !raw.t1f.leveragePercentOfPurchase.trim() || !raw.competitor.leveragePercentOfPurchase.trim();
  const usesPurchase = Boolean(raw.t1f.leveragePercentOfPurchase.trim() || raw.competitor.leveragePercentOfPurchase.trim());
  need(purchase, "purchase price", usesPurchase);
  need(initial, "shared acquisition loan amount", usesSharedAmount);
  need(holdback, "rehab holdback (enter 0 when there is none)");
  need(average, "average holdback disbursed", holdback.value !== 0);
  need(duration, "loan duration");
  const t1f = side(raw.t1f, "t1f", "T1F");
  const competitor = side(raw.competitor, "comp", "other lender’s");
  return {
    readyToShare: messages.length === 0 && t1f.ready.cost && competitor.ready.cost,
    fields, messages,
    t1f: t1f.ready, competitor: competitor.ready,
    model: {
      purchasePrice: purchase.value ?? 0,
      initialLoanAmount: initial.value ?? 0,
      holdbackAmount: holdback.value ?? 0,
      avgHoldbackDisbursedFraction: (average.value ?? 0) / 100,
      loanDurationMonths: duration.value ?? 0,
      t1f: t1f.model,
      competitor: competitor.model,
    },
  };
}
