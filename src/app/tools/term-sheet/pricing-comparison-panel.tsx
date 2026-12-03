"use client";

import { useMemo, useState } from "react";
import type { ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { formatMoneyWholeDollars } from "../loan-structuring-assistant/display-helpers";
import {
  computePricingComparison,
  type LoanStructure,
} from "@/lib/tools/pricing-comparison";
import {
  buildPricingComparisonEmailHtml,
  buildPricingComparisonPlainText,
  type PricingComparisonExportInput,
} from "./pricing-comparison-export";
import { downloadPricingComparisonPdf } from "./pricing-comparison-pdf";
import { getComparisonReadiness } from "./pricing-comparison-readiness";
import { interestMethodLabel, interestMethods, loanDurationLabel } from "./pricing-comparison-copy";

/** Rich-HTML clipboard write (so it pastes into email as a table) with plain-text fallbacks. */
async function copyRichOrPlain(html: string, plain: string): Promise<boolean> {
  try {
    if (
      typeof ClipboardItem !== "undefined" &&
      navigator.clipboard?.write
    ) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([plain], { type: "text/plain" }),
        }),
      ]);
      return true;
    }
  } catch {
    // fall through to plain-text paths
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(plain);
      return true;
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = plain;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

type SideFields = {
  structure: LoanStructure;
  leveragePercentOfPurchase: string;
  ratePercent: string;
  originationPointsPercent: string;
  adminFees: string;
};

const T1F_DEFAULT: SideFields = {
  structure: "non_dutch",
  leveragePercentOfPurchase: "",
  ratePercent: "",
  originationPointsPercent: "",
  adminFees: "",
};

const COMPETITOR_DEFAULT: SideFields = {
  structure: "dutch",
  leveragePercentOfPurchase: "",
  ratePercent: "",
  originationPointsPercent: "",
  adminFees: "",
};

const inputClass =
  "rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";
const labelClass = "flex flex-col gap-1 text-sm";
const labelSpanClass = "font-medium text-zinc-800 dark:text-zinc-200";

/**
 * Pricing Comparison — illustrative, non-binding calculator comparing a T1F loan against a
 * competitor's pricing/terms. All inputs are entered manually; see
 * `@/lib/tools/pricing-comparison` for the math.
 */
export function PricingComparisonPanel() {
  const [purchasePrice, setPurchasePrice] = useState("");
  const [initialLoanAmount, setInitialLoanAmount] = useState("");
  const [holdbackAmount, setHoldbackAmount] = useState("");
  const [avgHoldbackDisbursedPct, setAvgHoldbackDisbursedPct] = useState("50");
  const [loanDurationMonths, setLoanDurationMonths] = useState("");
  const [t1f, setT1f] = useState<SideFields>(T1F_DEFAULT);
  const [competitor, setCompetitor] = useState<SideFields>(COMPETITOR_DEFAULT);

  const readiness = useMemo(() => getComparisonReadiness({
    purchasePrice, initialLoanAmount, holdbackAmount, avgHoldbackDisbursedPct,
    loanDurationMonths, t1f, competitor,
  }), [purchasePrice, initialLoanAmount, holdbackAmount, avgHoldbackDisbursedPct, loanDurationMonths, t1f, competitor]);
  const result = useMemo(() => computePricingComparison(readiness.model), [readiness]);
  const [copied, setCopied] = useState(false);
  const exportInput: PricingComparisonExportInput | null = readiness.readyToShare ? {
    result,
    loanDurationMonths: readiness.model.loanDurationMonths,
    t1fRatePercent: readiness.model.t1f.ratePercent,
    competitorRatePercent: readiness.model.competitor.ratePercent,
  } : null;

  async function onCopyForEmail() {
    if (!exportInput) return;
    const ok = await copyRichOrPlain(
      buildPricingComparisonEmailHtml(exportInput),
      buildPricingComparisonPlainText(exportInput),
    );
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      window.alert("Could not copy. Select the on-screen values manually or try HTTPS.");
    }
  }

  function onDownloadPdf() {
    if (exportInput) void downloadPricingComparisonPdf(exportInput);
  }

  function validation(id: string) {
    const isInvalid = readiness.fields[id]?.status === "invalid";
    return { "aria-invalid": isInvalid || undefined, "aria-describedby": isInvalid ? id + "-error" : undefined };
  }

  function error(id: string) {
    return readiness.fields[id]?.status === "invalid" ? (
      <span id={id + "-error"} className="text-xs text-red-700 dark:text-red-300">
        Enter a valid value for this field.
      </span>
    ) : null;
  }

  const known = (ready: boolean, value: number) => ready ? formatMoneyWholeDollars(value) : "Not available";

  const setSide =
    (
      setter: React.Dispatch<React.SetStateAction<SideFields>>,
      key: keyof Omit<SideFields, "structure">,
    ) =>
    (e: ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setter((s) => ({ ...s, [key]: value }));
    };

  const setStructure =
    (setter: React.Dispatch<React.SetStateAction<SideFields>>) =>
    (e: ChangeEvent<HTMLSelectElement>) => {
      const value = e.target.value as LoanStructure;
      setter((s) => ({ ...s, structure: value }));
    };

  return (
    <section
      data-testid="pricing-comparison"
      className="flex flex-col gap-6 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
    >
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Pricing Comparison
          </h2>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              data-testid="pc-copy-email"
              onClick={() => void onCopyForEmail()}
              disabled={!exportInput}
            >
              {copied && exportInput ? "Copied" : "Copy for email"}
            </Button>
            <Button
              size="sm"
              data-testid="pc-download-pdf"
              onClick={onDownloadPdf}
              disabled={!exportInput}
            >
              Download PDF
            </Button>
          </div>
        </div>
        <p className="max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
          Enter the competitor&apos;s pricing and terms alongside T1F&apos;s to estimate the
          borrower&apos;s savings. Set a purchase price to compare leverage — e.g. a competitor
          offering 90%, 95%, or 100% of the purchase price. Illustrative and non-binding — interest
          is a simple estimate, not an amortization schedule. Check each offer’s interest method and the draw assumption before sharing. Export hides internal-only figures.
        </p>
        {!readiness.readyToShare && (
          <div className="rounded-lg border border-zinc-300 bg-zinc-50 p-3 text-sm dark:border-zinc-700 dark:bg-zinc-900">
            <p className="font-medium" aria-live="polite">Comparison not ready to share</p>
            <p className="mt-1">Complete both offers to see savings or export. Enter 0 for confirmed zero fees or points.</p>
            {readiness.messages.length > 0 && <details className="mt-2">
              <summary className="cursor-pointer">What’s missing or invalid?</summary>
              <ul className="ml-5 mt-1 list-disc">{readiness.messages.map(message => <li key={message}>{message}</li>)}</ul>
            </details>}
          </div>
        )}
      </header>

      {/* Loan Information */}
      <fieldset className="flex flex-col gap-4">
        <legend className="text-sm font-semibold uppercase tracking-wide text-zinc-700 dark:text-zinc-300">
          Loan Information
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            <span className={labelSpanClass}>Purchase price</span>
            <input
              data-testid="pc-purchase-price"
              {...validation("pc-purchase-price")}
              value={purchasePrice}
              onChange={(e) => setPurchasePrice(e.target.value)}
              inputMode="decimal"
              placeholder="e.g. 300000"
              className={inputClass}
            />
            {error("pc-purchase-price")}
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Required if you enter a purchase leverage percentage.
            </span>
          </label>
          <label className={labelClass}>
            <span className={labelSpanClass}>Acquisition loan amount</span>
            <input
              data-testid="pc-initial-loan"
              {...validation("pc-initial-loan")}
              value={initialLoanAmount}
              onChange={(e) => setInitialLoanAmount(e.target.value)}
              inputMode="decimal"
              placeholder="e.g. 250000"
              className={inputClass}
            />
            {error("pc-initial-loan")}
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Used for either side without a leverage percentage.
            </span>
          </label>
          <label className={labelClass}>
            <span className={labelSpanClass}>Holdback amount (enter 0 if none)</span>
            <input
              data-testid="pc-holdback"
              {...validation("pc-holdback")}
              value={holdbackAmount}
              onChange={(e) => setHoldbackAmount(e.target.value)}
              inputMode="decimal"
              placeholder="e.g. 50000"
              className={inputClass}
            />
            {error("pc-holdback")}
          </label>
          <label className={labelClass}>
            <span id="pc-avg-holdback-label" className={labelSpanClass}>Assumed average rehab drawn (%)</span>
            <input
              data-testid="pc-avg-holdback"
              {...validation("pc-avg-holdback")}
              aria-labelledby="pc-avg-holdback-label"
              aria-describedby={["pc-avg-holdback-help", validation("pc-avg-holdback")["aria-describedby"]].filter(Boolean).join(" ")}
              value={avgHoldbackDisbursedPct}
              onChange={(e) => setAvgHoldbackDisbursedPct(e.target.value)}
              inputMode="decimal"
              placeholder="e.g. 50"
              className={inputClass}
            />
            {error("pc-avg-holdback")}
            <span id="pc-avg-holdback-help" className="text-xs text-zinc-500 dark:text-zinc-400">
              Estimate the average share of the rehab holdback drawn over the modeled period. The 50% starting assumption is editable, not a lending rule.
            </span>
          </label>
          <label className={labelClass}>
            <span className={labelSpanClass}>{loanDurationLabel}</span>
            <input
              data-testid="pc-duration"
              {...validation("pc-duration")}
              value={loanDurationMonths}
              onChange={(e) => setLoanDurationMonths(e.target.value)}
              inputMode="numeric"
              placeholder="e.g. 8"
              className={inputClass}
            />
            {error("pc-duration")}
          </label>
        </div>
      </fieldset>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* T1F Loan Economics */}
        <fieldset className="flex flex-col gap-4 rounded-lg border border-emerald-200 p-4 dark:border-emerald-900/50">
          <legend className="px-1 text-sm font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
            T1F Loan Economics
          </legend>
          <label className={labelClass}>
            <span id="pc-t1f-method-label" className={labelSpanClass}>{interestMethodLabel}</span>
            <select
              data-testid="pc-t1f-structure"
              aria-labelledby="pc-t1f-method-label"
              aria-describedby="pc-t1f-method-help"
              value={t1f.structure}
              onChange={setStructure(setT1f)}
              className={inputClass}
            >
              <option value="non_dutch">{interestMethods.non_dutch.label}</option>
              <option value="dutch">{interestMethods.dutch.label}</option>
            </select>
            <span id="pc-t1f-method-help" className="text-xs text-zinc-500 dark:text-zinc-400">{interestMethods[t1f.structure].help}</span>
          </label>
          <label className={labelClass}>
            <span className={labelSpanClass}>Leverage (% of purchase price)</span>
            <input
              data-testid="pc-t1f-leverage"
              {...validation("pc-t1f-leverage")}
              value={t1f.leveragePercentOfPurchase}
              onChange={setSide(setT1f, "leveragePercentOfPurchase")}
              inputMode="decimal"
              placeholder="e.g. 90"
              className={inputClass}
            />
            {error("pc-t1f-leverage")}
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Optional — leave blank to use the acquisition loan amount above.
            </span>
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className={labelClass}>
              <span className={labelSpanClass}>Rate (%)</span>
              <input
                data-testid="pc-t1f-rate"
                {...validation("pc-t1f-rate")}
                value={t1f.ratePercent}
                onChange={setSide(setT1f, "ratePercent")}
                inputMode="decimal"
                placeholder="e.g. 8.5"
                className={inputClass}
              />
              {error("pc-t1f-rate")}
            </label>
            <label className={labelClass}>
              <span className={labelSpanClass}>Origination points (%)</span>
              <input
                data-testid="pc-t1f-points"
                {...validation("pc-t1f-points")}
                value={t1f.originationPointsPercent}
                onChange={setSide(setT1f, "originationPointsPercent")}
                inputMode="decimal"
                placeholder="e.g. 0.5"
                className={inputClass}
              />
              {error("pc-t1f-points")}
            </label>
            <label className={labelClass}>
              <span className={labelSpanClass}>Admin fees ($)</span>
              <input
                data-testid="pc-t1f-admin"
                {...validation("pc-t1f-admin")}
                value={t1f.adminFees}
                onChange={setSide(setT1f, "adminFees")}
                inputMode="decimal"
                placeholder="e.g. 1195"
                className={inputClass}
              />
              {error("pc-t1f-admin")}
            </label>
          </div>
          <dl className="mt-1 space-y-0 text-sm">
            <ResultRow
              label="Acquisition loan"
              value={known(readiness.t1f.acquisition, result.t1f.acquisitionLoanAmount)}
            />
            <ResultRow
              label="Total loan amount"
              value={known(readiness.t1f.totalLoan, result.t1f.totalLoanAmount)}
              testId="pc-t1f-total-loan"
            />
            {readiness.t1f.downPayment && result.t1f.borrowerDownPayment !== null ? (
              <ResultRow
                label="Borrower down payment"
                value={formatMoneyWholeDollars(result.t1f.borrowerDownPayment)}
              />
            ) : null}
            <ResultRow label="Interest" value={known(readiness.t1f.interest, result.t1f.interest)} />
            <ResultRow
              label="Origination points"
              value={known(readiness.t1f.origination, result.t1f.originationPointsDollars)}
            />
            <ResultRow label="Admin fees" value={known(readiness.t1f.admin, result.t1f.adminFees)} />
            <ResultRow
              label="Total interest, points & fees"
              value={known(readiness.t1f.cost, result.t1f.totalInterestPointsFees)}
              emphasis
            />
            <ResultRow
              label="T1F revenue"
              value={known(readiness.t1f.revenue, result.t1f.revenue)}
              highlight
              testId="pc-t1f-revenue"
            />
            <ResultRow
              label="Adjusted total interest, points & fees"
              value={known(readiness.t1f.cost, result.t1f.adjustedTotalInterestPointsFees)}
            />
          </dl>
        </fieldset>

        {/* Competitor Loan Economics */}
        <fieldset className="flex flex-col gap-4 rounded-lg border border-zinc-300 p-4 dark:border-zinc-700">
          <legend className="px-1 text-sm font-semibold uppercase tracking-wide text-zinc-700 dark:text-zinc-300">
            Competitor Loan Economics
          </legend>
          <label className={labelClass}>
            <span id="pc-comp-method-label" className={labelSpanClass}>{interestMethodLabel}</span>
            <select
              data-testid="pc-comp-structure"
              aria-labelledby="pc-comp-method-label"
              aria-describedby="pc-comp-method-help"
              value={competitor.structure}
              onChange={setStructure(setCompetitor)}
              className={inputClass}
            >
              <option value="non_dutch">{interestMethods.non_dutch.label}</option>
              <option value="dutch">{interestMethods.dutch.label}</option>
            </select>
            <span id="pc-comp-method-help" className="text-xs text-zinc-500 dark:text-zinc-400">{interestMethods[competitor.structure].help}</span>
          </label>
          <label className={labelClass}>
            <span className={labelSpanClass}>Leverage (% of purchase price)</span>
            <input
              data-testid="pc-comp-leverage"
              {...validation("pc-comp-leverage")}
              value={competitor.leveragePercentOfPurchase}
              onChange={setSide(setCompetitor, "leveragePercentOfPurchase")}
              inputMode="decimal"
              placeholder="e.g. 100"
              className={inputClass}
            />
            {error("pc-comp-leverage")}
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Optional — leave blank to use the acquisition loan amount above.
            </span>
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className={labelClass}>
              <span className={labelSpanClass}>Rate (%)</span>
              <input
                data-testid="pc-comp-rate"
                {...validation("pc-comp-rate")}
                value={competitor.ratePercent}
                onChange={setSide(setCompetitor, "ratePercent")}
                inputMode="decimal"
                placeholder="e.g. 8.5"
                className={inputClass}
              />
              {error("pc-comp-rate")}
            </label>
            <label className={labelClass}>
              <span className={labelSpanClass}>Origination points (%)</span>
              <input
                data-testid="pc-comp-points"
                {...validation("pc-comp-points")}
                value={competitor.originationPointsPercent}
                onChange={setSide(setCompetitor, "originationPointsPercent")}
                inputMode="decimal"
                placeholder="e.g. 0.5"
                className={inputClass}
              />
              {error("pc-comp-points")}
            </label>
            <label className={labelClass}>
              <span className={labelSpanClass}>Admin fees ($)</span>
              <input
                data-testid="pc-comp-admin"
                {...validation("pc-comp-admin")}
                value={competitor.adminFees}
                onChange={setSide(setCompetitor, "adminFees")}
                inputMode="decimal"
                placeholder="e.g. 1195"
                className={inputClass}
              />
              {error("pc-comp-admin")}
            </label>
          </div>
          <dl className="mt-1 space-y-0 text-sm">
            <ResultRow
              label="Acquisition loan"
              value={known(readiness.competitor.acquisition, result.competitor.acquisitionLoanAmount)}
            />
            <ResultRow
              label="Total loan amount"
              value={known(readiness.competitor.totalLoan, result.competitor.totalLoanAmount)}
              testId="pc-comp-total-loan"
            />
            {readiness.competitor.downPayment && result.competitor.borrowerDownPayment !== null ? (
              <ResultRow
                label="Borrower down payment"
                value={formatMoneyWholeDollars(result.competitor.borrowerDownPayment)}
              />
            ) : null}
            <ResultRow
              label="Interest"
              value={known(readiness.competitor.interest, result.competitor.interest)}
            />
            <ResultRow
              label="Origination points"
              value={known(readiness.competitor.origination, result.competitor.originationPointsDollars)}
            />
            <ResultRow
              label="Admin fees"
              value={known(readiness.competitor.admin, result.competitor.adminFees)}
            />
            <ResultRow
              label="Total interest, points & fees"
              value={known(readiness.competitor.cost, result.competitor.totalInterestPointsFees)}
              emphasis
            />
          </dl>
        </fieldset>
      </div>

      {/* Comparison */}
      {readiness.readyToShare && <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border-2 border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/30">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
            Pricing Gap
          </p>
          <p
            data-testid="pc-pricing-gap"
            className="mt-1 text-2xl font-semibold tabular-nums text-emerald-900 dark:text-emerald-100"
          >
            {formatMoneyWholeDollars(result.pricingGap)}
          </p>
          <p className="mt-1 text-xs text-emerald-800/80 dark:text-emerald-300/80">
            Total interest, points &amp; fees saved with T1F vs the competitor.
          </p>
        </div>
        <div className="rounded-lg border-2 border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/30">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
            Upfront Savings
          </p>
          <p
            data-testid="pc-upfront-savings"
            className="mt-1 text-2xl font-semibold tabular-nums text-emerald-900 dark:text-emerald-100"
          >
            {formatMoneyWholeDollars(result.upfrontSavings)}
          </p>
          <p className="mt-1 text-xs text-emerald-800/80 dark:text-emerald-300/80">
            Difference in upfront points &amp; fees (competitor minus T1F).
          </p>
        </div>
      </div>}
    </section>
  );
}

function ResultRow({
  label,
  value,
  emphasis,
  highlight,
  testId,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  highlight?: boolean;
  testId?: string;
}) {
  return (
    <div
      className={`flex justify-between gap-4 border-b border-zinc-100 py-2 last:border-b-0 dark:border-zinc-800/80 ${
        highlight ? "rounded bg-yellow-100 px-2 dark:bg-yellow-500/20" : ""
      }`}
    >
      <dt className={`text-zinc-600 dark:text-zinc-400 ${emphasis ? "font-semibold text-zinc-900 dark:text-zinc-100" : ""}`}>
        {label}
      </dt>
      <dd
        data-testid={testId}
        className={`text-right tabular-nums text-zinc-900 dark:text-zinc-100 ${
          emphasis || highlight ? "font-semibold" : "font-medium"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
