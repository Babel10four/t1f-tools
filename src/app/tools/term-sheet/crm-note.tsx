import { useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { trackSalesEvent } from "@/lib/analytics/sales-engagement";
import { crmQuoteSummary } from "./crm-note-summary";
import type { StandardQuote } from "./standard-quote";

const fieldClass = "w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-chrome)] px-3 py-2 text-base font-normal focus-visible:outline-2 focus-visible:outline-[var(--brand)]";

/** Mounted with a fresh key for each selected quote. Only explicit rep choices are copied. */
export function CrmNote({ quote, editRef }: { quote: StandardQuote; editRef?: Ref<boolean> }) {
  const id = useId();
  const preview = useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = useState(false);
  const [concern, setConcern] = useState("");
  const [step, setStep] = useState("");
  const [other, setOther] = useState("");
  const [status, setStatus] = useState<"idle" | "copying" | "copied" | "failed">("idle");
  useImperativeHandle(editRef, () => Boolean(concern || step || other) && status !== "copied", [concern, step, other, status]);

  const summary = crmQuoteSummary(quote);
  if (!summary) return null;
  const purchase = quote.response.loan.purpose === "purchase";
  const rehab = (quote.response.loan.rehabLoanAmount ?? 0) > 0;
  const next = step === "Other" ? other.trim() : step;
  const note = [
    summary,
    concern && "Borrower concern: " + concern,
    next && "Next step: " + next,
  ].filter(Boolean).join("\n");
  const ready = Boolean(concern && next) && status !== "copying";

  async function copy() {
    if (!ready) return;
    setStatus("copying");
    try {
      await navigator.clipboard.writeText(note);
    } catch {
      setStatus("failed");
      preview.current?.focus();
      preview.current?.select();
      return;
    }
    setStatus("copied");
    trackSalesEvent("crm");
  }

  return (
    <div className="min-w-0 print:hidden">
      <Button variant="secondary" className="min-h-11" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {open ? "Hide CRM note" : "Copy CRM note"}
      </Button>
      <div id={id} hidden={!open}>
        {open && <section aria-label="CRM note" className="mt-3 grid min-w-0 gap-3 rounded-xl border border-[var(--border-subtle)] p-4">
          <div>
            <h3 className="font-semibold">CRM note · Internal only</h3>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Confirm the concern and next step, then copy and paste into HubSpot. Nothing is saved or sent automatically.
            </p>
          </div>
          <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2" disabled={status === "copying"} onChange={() => setStatus("idle")}>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              Borrower concern
              <select className={fieldClass} value={concern} required onChange={e => setConcern(e.target.value)}>
                <option value="">Choose a concern</option>
                <option>None raised</option>
                <option>Cash to close</option>
                <option>Requested vs. quoted amount</option>
                <option>Lower rate elsewhere</option>
                <option>Lender points</option>
                <option>Competing leverage</option>
                {rehab && <option>Rehab funds upfront</option>}
              </select>
            </label>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              Next step
              <select className={fieldClass} value={step} required onChange={e => setStep(e.target.value)}>
                <option value="">Choose a next step</option>
                {purchase && rehab && <option>Awaiting purchase contract and rehab scope</option>}
                <option>{purchase ? "Awaiting purchase contract" : "Awaiting payoff statement"}</option>
                {rehab && <option>Awaiting rehab scope</option>}
                <option>Review competing offer</option>
                <option>Follow up on terms</option>
                <option>Other</option>
              </select>
            </label>
            {step === "Other" && <label className="grid min-w-0 gap-1.5 text-sm font-medium sm:col-span-2">
              Custom next step
              <input className={fieldClass} autoComplete="off" required maxLength={240} value={other} onChange={e => setOther(e.target.value)} />
            </label>}
          </fieldset>
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">
            CRM note preview
            <textarea ref={preview} readOnly rows={note.split("\n").length + 1}
              className={fieldClass + " text-sm leading-relaxed tabular-nums"} value={note} />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={!ready} onClick={() => void copy()}>Copy note</Button>
            <p role="status" className="text-sm text-[var(--text-muted)]">
              {status === "copied" && "Note copied. Paste it into HubSpot."}
              {status === "failed" && "Clipboard unavailable. Use your device’s Copy command on the selected note."}
            </p>
          </div>
        </section>}
      </div>
    </div>
  );
}
