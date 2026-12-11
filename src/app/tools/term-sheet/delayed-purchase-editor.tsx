import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { DealAnalyzeRequestV1 } from "@/lib/engines/deal/schemas/canonical-request";
import type { DealAnalyzeResponseV1 } from "@/lib/engines/deal/schemas/canonical-response";
import { DELAYED_PURCHASE_DRAFT_KEY } from "../shared/deal-form-session";
import { delayedPurchaseRequest, emptyDelayedPurchase, type DelayedFields, type DelayedKey } from "./delayed-purchase-entry";
import { DelayedPurchaseAmountCheck, groupedDelayedDollars } from "./delayed-purchase-amount-check";
import { DelayedPurchasePreview } from "./delayed-purchase-preview";
import { normalizeDollars } from "./refinance-entry";
import type { TermSheetLocalMetadata } from "./term-sheet-types";

const inputClass = "w-full rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2 text-base text-[var(--text-primary)] focus:outline-[var(--brand)]";
const sectionClass = "grid gap-4 sm:grid-cols-2";
const legendClass = "mb-3 text-base font-semibold";
const moneyFields = new Set<DelayedKey>(["purchasePrice", "paidImprovements", "eligibleAcquisitionCosts", "assignmentFees",
  "sellerConcessions", "remainingRehabCost", "payoff", "requested", "arv", "originationFlatFee"]);

function FieldLabel({ id, label, required }: { id: string; label: string; required: boolean }) {
  return <div className="flex flex-wrap items-baseline gap-x-2">
    <label htmlFor={id} className="text-sm font-medium">{label}</label>
    {required && <span aria-hidden="true" className="text-xs text-[var(--text-muted)]">Required</span>}
  </div>;
}

function readDraft(): DelayedFields {
  const defaults = emptyDelayedPurchase();
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(DELAYED_PURCHASE_DRAFT_KEY) ?? "null");
    if (saved && typeof saved === "object") {
      for (const key of Object.keys(defaults) as DelayedKey[]) {
        if (Object.hasOwn(saved, key)) {
          const value = (saved as Record<string, unknown>)[key];
          if (typeof value === "string") defaults[key] = value;
        }
      }
    }
  } catch { /* Storage is optional. */ }
  return defaults;
}

type Feedback = { kind: "error" | "review"; text: string; field?: DelayedKey };
type Result = { request: DealAnalyzeRequestV1; response: DealAnalyzeResponseV1 };

export function DelayedPurchaseEditor({ metadata, documentDetails }: {
  metadata: TermSheetLocalMetadata; documentDetails: ReactNode;
}) {
  const [fields, setFields] = useState(readDraft);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);
  const [stale, setStale] = useState(false);
  const pendingRequest = useRef<AbortController | null>(null);
  const resultSection = useRef<HTMLElement>(null);
  const messageBox = useRef<HTMLDivElement>(null);
  useEffect(() => () => pendingRequest.current?.abort(), []);
  useEffect(() => { if (result) resultSection.current?.focus(); }, [result]);
  useEffect(() => {
    if (!feedback) return;
    if (feedback.field) {
      const field = document.getElementById("delayed-" + feedback.field);
      const details = field?.closest("details");
      if (details) details.open = true;
      field?.focus();
    } else messageBox.current?.focus();
  }, [feedback]);

  function edit(key: DelayedKey, value: string) {
    pendingRequest.current?.abort();
    pendingRequest.current = null;
    if (result || pending) setStale(true);
    setResult(null);
    setFeedback(null);
    setPending(false);
    const next = { ...fields, [key]: value };
    setFields(next);
    try { sessionStorage.setItem(DELAYED_PURCHASE_DRAFT_KEY, JSON.stringify(next)); } catch { /* Storage is optional. */ }
  }
  async function generate() {
    if (pendingRequest.current) return;
    setResult(null);
    setFeedback(null);
    const built = delayedPurchaseRequest(fields);
    if ("field" in built) { setFeedback({ kind: "error", text: built.message, field: built.field }); return; }
    const controller = new AbortController();
    pendingRequest.current = controller;
    setPending(true);
    try {
      const res = await fetch("/api/deal/analyze", {
        method: "POST", headers: { "Content-Type": "application/json", "X-T1F-Tool-Key": "term_sheet" },
        body: JSON.stringify(built.request), signal: controller.signal,
      });
      const body = await res.json();
      if (controller.signal.aborted) return;
      if (!res.ok) {
        const message = body?.issues?.[0]?.message ?? body?.error;
        setFeedback({ kind: "error", text: typeof message === "string" ? message : "Could not generate the sheet. Check your inputs and try again." });
        return;
      }
      const response = body as DealAnalyzeResponseV1;
      const { amount, acquisitionLoanAmount: initial, rehabLoanAmount: holdback, delayedPurchaseCostBasis: basis } = response.loan ?? {};
      if (response.pricing?.status !== "indicative" || !(typeof basis === "number" && basis > 0)
        || !(typeof amount === "number" && amount > 0 && typeof initial === "number" && initial > 0
          && typeof holdback === "number" && holdback >= 0 && Math.round(initial * 100) + Math.round(holdback * 100) === Math.round(amount * 100))) {
        const reason = response.analysis?.flags?.find(flag => flag.code === "DELAYED_PURCHASE_REVIEW");
        setFeedback({ kind: "review", text: reason?.message ?? "An indicative delayed-purchase amount is not available for these inputs. Check the figures or confirm the exception with Pricing." });
        return;
      }
      setResult({ request: built.request, response });
      setStale(false);
    } catch {
      if (!controller.signal.aborted) setFeedback({ kind: "error", text: "Unable to generate the sheet. Check your connection and try again." });
    } finally {
      if (!controller.signal.aborted) { setPending(false); pendingRequest.current = null; }
    }
  }
  function input(key: DelayedKey, label: string, hint?: string, type: "text" | "date" = "text", required = false) {
    const id = "delayed-" + key;
    const grouped = moneyFields.has(key) ? groupedDelayedDollars(fields[key]) : undefined;
    return <div className="space-y-1">
      <FieldLabel id={id} label={label} required={required} />
      <div className="relative">
        <input id={id} name={key} type={type} className={inputClass + " peer"} value={fields[key]} aria-required={required || undefined}
          aria-invalid={feedback?.field === key || undefined}
          aria-describedby={[hint && id + "-hint", feedback?.field === key && "delayed-feedback"].filter(Boolean).join(" ") || undefined}
          inputMode={type === "date" ? undefined : key === "tier" || key === "fico" ? "numeric" : "decimal"}
          onChange={event => edit(key, event.target.value)} />
        {/* Keep the real input and selection stable for typing, paste, autofill, and assistive technology. */}
        {grouped !== undefined && grouped !== fields[key] &&
          <span aria-hidden="true" className="pointer-events-none absolute inset-px flex items-center overflow-hidden rounded-lg bg-white px-3 text-base text-[var(--text-primary)] peer-focus:hidden">{grouped}</span>}
      </div>
      {hint && <p className="text-xs text-[var(--text-muted)]" id={id + "-hint"}>{hint}</p>}
    </div>;
  }
  function choice(key: "rehabPlan" | "existingLender", label: string, options: [string, string][]) {
    const id = "delayed-" + key;
    return <div className="space-y-1">
      <FieldLabel id={id} label={label} required />
      <select id={id} name={key} value={fields[key]} onChange={e => edit(key, e.target.value)} className={inputClass}
        aria-required="true" aria-invalid={feedback?.field === key || undefined} aria-describedby={feedback?.field === key ? "delayed-feedback" : undefined}>
        <option value="">Select an option</option>
        {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </div>;
  }
  const complete = fields.rehabPlan === "complete";
  return <>
    <form onSubmit={e => { e.preventDefault(); void generate(); }} aria-labelledby="delayed-title" noValidate
      className="space-y-6 rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-sm">
      <div>
        <h2 id="delayed-title" className="text-xl font-semibold">Delayed-purchase term sheet</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">Enter the original purchase, work already paid for, and any remaining work. Generate an indicative estimate here; it is not an approval or a rate lock.</p>
      </div>
      <fieldset className={sectionClass}><legend className={legendClass}>1. What did the borrower already invest?</legend>
        {input("purchaseDate", "Original purchase date", undefined, "date", true)}
        {input("applicationDate", "Application submission date", "Use the application date, not the refinance closing date.", "date", true)}
        {input("purchasePrice", "Documented purchase price ($)", "Use the original acquisition price, not today’s value.", "text", true)}
        {input("paidImprovements", "Documented improvements already paid ($)", "Include only post-purchase work supported by receipts. Leave blank if none.")}
        <details className="sm:col-span-2 rounded-lg border border-[var(--border-subtle)] p-3">
          <summary className="cursor-pointer text-sm font-semibold">Adjust the cost basis (if applicable)</summary>
          <p className="mt-2 text-sm">Use documented amounts. Do not enter a cost already included in the purchase price or another field.</p>
          <div className={sectionClass + " mt-3"}>
            {input("eligibleAcquisitionCosts", "Other eligible acquisition costs ($)", "Use documented eligible costs from the original acquisition, not charges for the new loan.")}
            {input("assignmentFees", "Documented assignment fees ($)")}
            {input("sellerConcessions", "Seller concessions to deduct ($)", "Use documented concessions from the original purchase.")}
          </div>
        </details>
      </fieldset>
      <fieldset className={sectionClass}><legend className={legendClass}>2. What still needs funding?</legend>
        {choice("rehabPlan", "Remaining rehab", [["financed", "T1F finances the full remaining scope"], ["self-funded", "Borrower funds the full remaining scope"], ["complete", "No remaining rehab / project complete"]])}
        {!complete && input("remainingRehabCost", "Cost of remaining rehab ($)", "Future work only. Financed rehab is reserved for draws; it is not cash to the borrower at closing.", "text", true)}
        {input("payoff", "Existing loan payoff ($)", "Balance to pay off at this closing. Leave blank if there is no loan.")}
        {Number(normalizeDollars(fields.payoff)) > 0 && choice("existingLender", "Who holds the existing loan?", [["other", "Another lender"], ["t1f", "Tier One Funding"]])}
        {input("requested", "Requested total loan ($, optional)", "Includes the future rehab holdback. Leave blank to size the maximum indicative amount.")}
        {input("arv", "After-repair value ($)", undefined, "text", true)}
      </fieldset>
      <fieldset className={sectionClass}><legend className={legendClass}>3. Borrower and terms</legend>
        {input("tier", "Borrower experience tier", "Use the borrower’s verified tier.", "text", true)}
        {input("fico", "Borrower FICO", undefined, "text", true)}
        <details className="sm:col-span-2 rounded-lg border border-[var(--border-subtle)] p-3">
          <summary className="cursor-pointer text-sm font-semibold">Rate and fees (optional)</summary>
          <p className="mt-2 text-sm">Enter applicable indicative pricing if known. Unspecified terms are not a promise of a rate or zero fees.</p>
          <div className={sectionClass + " mt-3"}>
            {input("noteRatePercent", "Note rate (%)")}{input("originationPointsPercent", "Lender points (%)")}{input("originationFlatFee", "Flat lender fee ($)")}
          </div>
        </details>
      </fieldset>
      {documentDetails}
      <DelayedPurchaseAmountCheck fields={fields} />
      {feedback && <div ref={messageBox} tabIndex={-1} role="alert" id="delayed-feedback" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        {feedback.kind === "review" && <p className="font-semibold">No term sheet generated</p>}{feedback.text}
      </div>}
      {stale && !feedback && !pending && <p role="status" className="text-sm">Inputs changed. Generate a new sheet to copy or download.</p>}
      <Button type="submit" disabled={pending} data-testid="delayed-generate">{pending ? "Generating estimate…" : "Generate delayed-purchase term sheet"}</Button>
      {pending && <span className="sr-only" role="status">Generating delayed-purchase term sheet.</span>}
    </form>
    {result && <section tabIndex={-1} ref={resultSection} aria-label="Generated delayed-purchase term sheet">
      {result.response.analysis.flags.some(flag => flag.code === "REQUEST_EXCEEDS_POLICY_MAX") && (
        <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">The request is above the program maximum. The term sheet shows the lower, policy-sized amount.</p>
      )}
      <DelayedPurchasePreview request={result.request} response={result.response} metadata={metadata} />
    </section>}
  </>;
}
