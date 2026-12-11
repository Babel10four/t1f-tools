/**
 * Borrower-facing export builders for the Pricing Comparison panel.
 *
 * Pure and side-effect-free. Consumes the {@link PricingComparisonResult} from
 * `@/lib/tools/pricing-comparison` plus the duration, entered draw assumption and rates.
 * Internal-only figures (`T1F revenue`, `Adjusted total interest, points & fees`)
 * are intentionally excluded so output is safe to send to a borrower.
 */

import {
  type PricingComparisonResult,
  type SidePricingResult,
} from "@/lib/tools/pricing-comparison";
import { PRICING_COMPARISON_DISCLAIMER } from "@/lib/tools/disclaimer-copy";
import { interestMethodLabel, interestMethods, loanDurationLabel } from "./pricing-comparison-copy";

export type PricingComparisonExportInput = {
  result: PricingComparisonResult;
  loanDurationMonths: number;
  /** Null for an explicitly zero rehab holdback; otherwise the validated percentage as entered. */
  averageDrawPercent: number | null;
  t1fRatePercent: number;
  competitorRatePercent: number;
};

export type ExportRow = { label: string; value: string };

export const T1F_LABEL = "Tier One Funding";
export const COMPETITOR_LABEL = "Other offer";

const decimalCents = new Intl.NumberFormat("en-US", {
  useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2,
});
const wholeUsd = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0,
});
const percent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 12 });

// Use the exact cents shown for each side. Subtracting raw totals then rounding can report
// a different delta than the two visible amounts (and floating point can lose a cent).
function displayCents(amount: number): bigint {
  return BigInt(decimalCents.format(amount).replace(".", ""));
}

function centsAsMoney(cents: bigint): string {
  const magnitude = cents < 0 ? -cents : cents;
  const fraction = magnitude % BigInt(100);
  return (cents < 0 ? "-" : "") + wholeUsd.format(magnitude / BigInt(100))
    + (fraction ? "." + String(fraction).padStart(2, "0") : "");
}

export function comparisonMoney(amount: number): string {
  return centsAsMoney(displayCents(amount));
}

export function drawAssumptionRow(averageDrawPercent: number | null): ExportRow {
  return { label: "Assumed average rehab drawn", value: averageDrawPercent === null
    ? "Not applicable — no rehab holdback"
    : percent.format(averageDrawPercent) + "% of the rehab holdback over the modeled period" };
}

function formatRate(ratePercent: number): string {
  return Number.isFinite(ratePercent) ? percent.format(ratePercent) + "%" : "—";
}

export function buildPricingComparisonLoanInfoRows(
  input: PricingComparisonExportInput,
): ExportRow[] {
  const rows: ExportRow[] = [];
  if (input.result.purchasePrice > 0) {
    rows.push({
      label: "Purchase price",
      value: comparisonMoney(input.result.purchasePrice),
    });
  }
  rows.push({
    label: loanDurationLabel,
    value: String(input.loanDurationMonths),
  });
  rows.push(drawAssumptionRow(input.averageDrawPercent));
  return rows;
}

/** Borrower-facing per-side rows (excludes revenue and adjusted-total internal figures). */
export function buildPricingComparisonSideRows(
  side: SidePricingResult,
  ratePercent: number,
): ExportRow[] {
  const rows: ExportRow[] = [];
  rows.push({ label: interestMethodLabel, value: interestMethods[side.structure].label });
  rows.push({
    label: "Total loan amount",
    value: comparisonMoney(side.totalLoanAmount),
  });
  if (side.borrowerDownPayment !== null) {
    rows.push({
      label: "Borrower down payment",
      value: comparisonMoney(side.borrowerDownPayment),
    });
  }
  rows.push({ label: "Rate", value: formatRate(ratePercent) });
  rows.push({ label: "Interest", value: comparisonMoney(side.interest) });
  rows.push({
    label: "Origination points",
    value: comparisonMoney(side.originationPointsDollars),
  });
  rows.push({
    label: "Admin fees",
    value: comparisonMoney(side.adminFees),
  });
  rows.push({
    label: "Total interest, points & fees",
    value: comparisonMoney(side.totalInterestPointsFees),
  });
  return rows;
}

export function buildPricingComparisonOutcomeRows(
  { result: { t1f, competitor }, loanDurationMonths }: PricingComparisonExportInput,
): [ExportRow, ExportRow] {
  const total = displayCents(competitor.totalInterestPointsFees) - displayCents(t1f.totalInterestPointsFees);
  const upfront = displayCents(competitor.originationPointsDollars + competitor.adminFees)
    - displayCents(t1f.originationPointsDollars + t1f.adminFees);
  const lower = (delta: bigint) => delta > 0 ? "T1F" : COMPETITOR_LABEL;
  const gap = (delta: bigint) => centsAsMoney(delta < 0 ? -delta : delta);
  const period = `${loanDurationMonths} ${loanDurationMonths === 1 ? "month" : "months"}`;
  return [
    {
      label: "Estimated interest, points & fees",
      value: total ? `${lower(total)} costs ${gap(total)} less over ${period}` : "Same estimated cost",
    },
    {
      label: "Upfront points & fees only",
      value: upfront ? `${lower(upfront)} charges ${gap(upfront)} less in upfront points & fees` : "Same upfront points & fees",
    },
  ];
}

/** Plain-text comparison for clipboard fallback / plain email. */
export function buildPricingComparisonPlainText(
  input: PricingComparisonExportInput,
): string {
  const { result } = input;
  const lines: string[] = [];
  lines.push(T1F_LABEL);
  lines.push("Pricing Comparison");
  lines.push("");
  lines.push("LOAN INFORMATION");
  for (const row of buildPricingComparisonLoanInfoRows(input)) {
    lines.push(`${row.label}: ${row.value}`);
  }
  lines.push("");
  lines.push(T1F_LABEL.toUpperCase());
  for (const row of buildPricingComparisonSideRows(result.t1f, input.t1fRatePercent)) {
    lines.push(`${row.label}: ${row.value}`);
  }
  lines.push("");
  lines.push(COMPETITOR_LABEL.toUpperCase());
  for (const row of buildPricingComparisonSideRows(
    result.competitor,
    input.competitorRatePercent,
  )) {
    lines.push(`${row.label}: ${row.value}`);
  }
  lines.push("");
  lines.push("COST COMPARISON");
  for (const row of buildPricingComparisonOutcomeRows(input)) {
    lines.push(`${row.label}: ${row.value}`);
  }
  lines.push("");
  lines.push(...PRICING_COMPARISON_DISCLAIMER);
  return lines.join("\n");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const BRAND_HEX = "#285c2e";

/**
 * Self-contained, inline-styled HTML table. Inline styles (not classes) so it survives a paste into
 * Gmail / Outlook with layout intact.
 */
export function buildPricingComparisonEmailHtml(
  input: PricingComparisonExportInput,
): string {
  const { result } = input;
  const loanInfoRows = buildPricingComparisonLoanInfoRows(input);
  const t1fRows = buildPricingComparisonSideRows(result.t1f, input.t1fRatePercent);
  const compRows = buildPricingComparisonSideRows(
    result.competitor,
    input.competitorRatePercent,
  );
  const outcomeRows = buildPricingComparisonOutcomeRows(input);

  const cell = "padding:6px 10px;border-bottom:1px solid #e4e4e7;font-size:14px;";
  const labelCell = `${cell}color:#52525b;text-align:left;`;
  const valueCell = `${cell}text-align:right;font-weight:600;color:#18181b;`;
  const headCell =
    "padding:8px 10px;font-size:13px;text-transform:uppercase;letter-spacing:0.04em;text-align:right;color:#ffffff;background:" +
    BRAND_HEX +
    ";";

  const loanInfoHtml = loanInfoRows
    .map(
      (r) =>
        `<tr><td style="${labelCell}">${escapeHtml(r.label)}</td><td style="${valueCell}">${escapeHtml(r.value)}</td></tr>`,
    )
    .join("");

  const comparisonRowsHtml = t1fRows
    .map((r, i) => {
      const comp = compRows[i];
      return `<tr><td style="${labelCell}">${escapeHtml(r.label)}</td><td style="${valueCell}">${escapeHtml(r.value)}</td><td style="${valueCell}">${escapeHtml(comp ? comp.value : "—")}</td></tr>`;
    })
    .join("");

  const outcomesHtml = outcomeRows
    .map(
      (r) =>
        `<tr><td style="${labelCell}">${escapeHtml(r.label)}</td><td style="${valueCell}">${escapeHtml(r.value)}</td></tr>`,
    )
    .join("");

  const disclaimerHtml = PRICING_COMPARISON_DISCLAIMER.map(
    (line) =>
      `<p style="margin:2px 0;font-size:11px;color:#71717a;">${escapeHtml(line)}</p>`,
  ).join("");

  return [
    `<div style="font-family:Arial,Helvetica,sans-serif;color:#18181b;max-width:640px;">`,
    `<p style="margin:0;font-size:13px;color:${BRAND_HEX};font-weight:700;">${T1F_LABEL}</p>`,
    `<h2 style="margin:2px 0 12px;font-size:20px;color:#18181b;">Pricing Comparison</h2>`,
    `<table role="presentation" cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;margin-bottom:14px;">${loanInfoHtml}</table>`,
    `<table role="presentation" cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;margin-bottom:14px;">`,
    `<tr><td style="padding:8px 10px;font-size:13px;text-transform:uppercase;letter-spacing:0.04em;color:#ffffff;background:${BRAND_HEX};text-align:left;">Item</td><td style="${headCell}">${escapeHtml(T1F_LABEL)}</td><td style="${headCell}">${escapeHtml(COMPETITOR_LABEL)}</td></tr>`,
    comparisonRowsHtml,
    `</table>`,
    `<table role="presentation" cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;margin-bottom:14px;background:#f4f4f5;border:1px solid #d4d4d8;">${outcomesHtml}</table>`,
    disclaimerHtml,
    `</div>`,
  ].join("");
}
