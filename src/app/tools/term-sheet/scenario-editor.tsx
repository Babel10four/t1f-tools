import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { QuoteProblemPanel, type QuoteProblem } from "./quote-problem-panel";
import { fieldError, normalizeDollars } from "./refinance-entry";
import { ScenarioComparisonResults } from "./scenario-comparison-results";
import { requestStandardQuote, type StandardQuote } from "./standard-quote";
import { singleFieldProblem } from "./standard-quote-problem";

const editable = [
  ["requestedLoanAmount", "Total loan requested ($)"],
  ["termMonths", "Loan term (months)"],
  ["noteRatePercent", "Note rate (%)"],
  ["originationPointsPercent", "Lender points (%)"],
  ["originationFlatFee", "Lender fee ($)"],
] as const;

type Field = typeof editable[number][0];
const clean = (key: Field, value: string) =>
  key === "requestedLoanAmount" || key === "originationFlatFee" ? normalizeDollars(value) : value.trim();

// Start from what the analyzer actually received. Never reinterpret an omitted
// purchase field (e.g. a formatted dollar string) when only the rate changes.
function initialTerms({ request }: StandardQuote): Record<Field, string> {
  return {
    requestedLoanAmount: String(request.deal.requestedLoanAmount ?? ""),
    termMonths: String(request.deal.termMonths ?? ""),
    noteRatePercent: String(request.assumptions?.noteRatePercent ?? ""),
    originationPointsPercent: String(request.assumptions?.originationPointsPercent ?? ""),
    originationFlatFee: String(request.assumptions?.originationFlatFee ?? ""),
  };
}

export function ScenarioEditor({ original, selected, onSelect, onCompared, onFocusField }: {
  original: StandardQuote;
  selected: boolean;
  onSelect: (quote: StandardQuote) => void;
  onCompared: () => void;
  onFocusField: (key: string) => void;
}) {
  const [baseline] = useState(() => initialTerms(original));
  const [draft, setDraft] = useState(baseline);
  const [alternative, setAlternative] = useState<StandardQuote | null>(null);
  const [problem, setProblem] = useState<QuoteProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => () => pending.current?.abort(), []);

  function focusField(key: string) {
    const input = form.current?.elements.namedItem(key);
    if (input instanceof HTMLInputElement) input.focus();
    else onFocusField(key);
  }

  const changed = editable.some(([key]) => {
    const a = baseline[key], b = clean(key, draft[key]);
    return a !== b && (!a || !b || Number(a) !== Number(b));
  });

  async function calculate() {
    if (!changed || selected || alternative || pending.current) return;
    const fields = { ...original.fields };
    for (const [key] of editable) {
      const value = clean(key, draft[key]);
      const error = fieldError(key, value) || (value && !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)
        ? "Enter a valid number." : undefined);
      if (error) {
        setProblem(singleFieldProblem(key, error));
        return;
      }
      fields[key] = value;
    }
    const controller = new AbortController();
    pending.current = controller;
    setProblem(null);
    setBusy(true);
    const result = await requestStandardQuote(original.request.deal.purpose, fields, { signal: controller.signal });
    if (controller.signal.aborted) return;
    pending.current = null;
    setBusy(false);
    if ("problem" in result) {
      setProblem(result.problem);
      return;
    }
    setAlternative(result.quote);
    onCompared();
  }

  return (
    <section aria-label="Compare T1F options" className="space-y-3 rounded-xl border border-[var(--border-subtle)] p-3 sm:p-4">
      <form aria-label="Option B" ref={form} onSubmit={event => { event.preventDefault(); void calculate(); }}>
        <fieldset disabled={busy || selected} className="min-w-0 space-y-3">
          <legend className="font-semibold">Option B · same deal</legend>
          <p className="text-sm text-[var(--text-muted)]">
            {selected ? "Return to the original to edit Option B." :
              "Change only the terms you want to compare. Use authorized rates and fees. These estimates aren’t approvals."}
            {original.fields.borrowingRehabFunds === "yes" && original.request.deal.rehabBudget > 0 &&
              " Include the full rehab reserve once in the total loan."}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1.45fr_1.25fr_1fr_1fr_1fr]">
            {editable.map(([key, label]) => {
              const flagged = problem?.fields?.some(f => f.key === key);
              return (
                <label key={key} className="grid min-w-0 gap-1 text-sm font-medium">
                  {label}
                  <input name={key} inputMode="decimal" autoComplete="off" value={draft[key]}
                    className="w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-chrome)] px-3 py-2 text-base font-normal tabular-nums focus:outline-[var(--brand)]"
                    aria-invalid={flagged && problem?.kind === "fields" || undefined}
                    aria-describedby={flagged ? "quote-fix-" + key : undefined}
                    onChange={e => {
                      setDraft({ ...draft, [key]: e.target.value });
                      setProblem(null);
                      setAlternative(null);
                    }} />
                </label>
              );
            })}
          </div>
          {!alternative && <Button type="submit" disabled={!changed || busy}>
            {busy ? "Calculating…" : "Calculate option B"}
          </Button>}
        </fieldset>
      </form>
      {problem && <QuoteProblemPanel problem={problem} onFocusField={focusField} />}
      {alternative && <>
        <ScenarioComparisonResults original={original} alternative={alternative} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm">{selected ? "Option B is active." : "Your original quote is still active."}</span>
          <Button onClick={() => onSelect(selected ? original : alternative)}>
            {selected ? "Use original" : "Use option B"}
          </Button>
        </div>
      </>}
    </section>
  );
}
