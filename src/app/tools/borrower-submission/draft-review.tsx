import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { trackSubmission } from "@/lib/analytics/submission";
import { cn } from "@/lib/utils/cn";
import type { Drafts } from "./drafts";
import { control, muted } from "./review-fields";

const PANELS = {
  email: { name: "Borrower email", copy: "Copy message", hint: "Review the missing items before sending this yourself." },
  phone: { name: "Phone script", copy: "Copy script", hint: "Borrower talking points for the outstanding items only." },
  note: { name: "HubSpot note", copy: "Copy note", hint: "Internal only. Review before pasting into HubSpot." },
  task: { name: "Follow-up task", copy: "Copy task", hint: "Internal only. Set the due date in HubSpot yourself." },
  handoff: { name: "Loan expert handoff", copy: "Copy handoff", hint: "Internal only. Share in the appropriate file or team thread, never with the borrower." },
} as const;
type Panel = keyof typeof PANELS;

export function DraftReview({ drafts, onEdit }: { drafts: Drafts; onEdit: (value: Drafts) => void }) {
  const [active, setActive] = useState<Panel>(drafts.borrower ? "email" : "handoff");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const body = useRef<HTMLTextAreaElement>(null);
  const subject = useRef<HTMLInputElement>(null);
  const { borrower } = drafts;
  const panels: Panel[] = borrower ? ["email", "phone", "note", "task", "handoff"] : ["handoff", "note", "task"];
  const panel = PANELS[active];
  const value = active === "email" || active === "phone" ? borrower?.[active] ?? "" : drafts[active];

  function edit(key: Panel | "subject", text: string) {
    setFeedback("");
    if (key === "email" || key === "phone" || key === "subject") {
      if (borrower) onEdit({ ...drafts, borrower: { ...borrower, [key]: text } });
    } else {
      onEdit({ ...drafts, [key]: text });
    }
  }

  async function copy(isSubject = false) {
    const field = isSubject ? subject.current : body.current;
    if (!field?.value.trim() || busy) return;
    setBusy(true);
    try {
      await navigator.clipboard.writeText(field.value);
      setFeedback(isSubject ? "Subject copied." : panel.name + " copied.");
      if (!isSubject && active === "email") trackSubmission({ event: "submissionEmail" });
      if (active === "handoff") trackSubmission({ event: "submissionHandoff" });
    } catch {
      field.focus();
      field.select();
      setFeedback("Clipboard unavailable. Use Copy on the selected text.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-w-0 gap-4">
      <div role="group" aria-label="Review drafts" className="flex flex-wrap gap-1 rounded-xl bg-[var(--surface-soft)] p-1">
        {panels.map(key => (
          <button key={key} type="button" disabled={busy} aria-pressed={active === key}
            onClick={() => { setActive(key); setFeedback(""); }}
            className={cn("min-h-11 flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--brand)]",
              active === key ? "bg-[var(--surface-chrome)] text-[var(--brand)] shadow-sm ring-1 ring-[var(--border-subtle)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]")}>
            {PANELS[key].name}
          </button>
        ))}
      </div>
      <p className={muted}>{panel.hint}</p>
      {active === "email" && borrower && (
        <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
            Email subject
            <input ref={subject} className={control} autoComplete="off" readOnly={busy}
              value={borrower.subject} onChange={e => edit("subject", e.target.value)} />
          </label>
          <Button variant="secondary" className="min-h-11" disabled={busy || !borrower.subject.trim()}
            onClick={() => void copy(true)}>Copy subject</Button>
        </div>
      )}
      <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
        {active === "email" ? "Email message" : panel.name}
        <textarea key={active} ref={body} rows={active === "email" || active === "handoff" ? 10 : 5}
          autoComplete="off" className={control + " field-sizing-content min-h-32"} readOnly={busy || active === "task"}
          value={value} onChange={e => edit(active, e.target.value)} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button className="min-h-11 dark:text-[var(--brand-deep)]" disabled={busy || !value.trim()}
          onClick={() => void copy()}>{panel.copy}</Button>
        <p role="status" className="text-sm font-medium text-[var(--brand)]">{feedback}</p>
      </div>
    </div>
  );
}
