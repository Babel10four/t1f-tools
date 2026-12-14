import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { trackConversion } from "@/lib/analytics/borrower-conversion";
import type { Outcome } from "@/lib/tools/no-deal";
import { cn } from "@/lib/utils/cn";
import { fieldStyle } from "./conversation-guide";
import type { Drafts } from "./follow-up";

const labels = {
  email: "Borrower email",
  note: "HubSpot note",
  task: "Follow-up task",
  request: "Loan expert request",
};

type Output = keyof typeof labels;

export function DraftReview({ outcome, drafts, onEdit }: {
  outcome: Outcome; drafts: Drafts; onEdit: (drafts: Drafts) => void;
}) {
  const [active, setActive] = useState<Output>(outcome === "proof" ? "request" : "email");
  const [feedback, setFeedback] = useState("");
  const [copying, setCopying] = useState(false);
  const subject = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const panels: Output[] = ["email", "note", "task"];
  if (outcome === "proof") panels.unshift("request");
  const title = active === "email" ? "Email message" : labels[active];

  function edit(key: keyof Drafts, value: string) {
    setFeedback("");
    onEdit({ ...drafts, [key]: value });
  }

  async function copy(key: keyof Drafts) {
    setCopying(true);
    const input = key === "subject" ? subject.current : body.current;
    try {
      await navigator.clipboard.writeText(drafts[key]);
    } catch {
      input?.focus();
      input?.select();
      setFeedback("Clipboard unavailable. Use your device’s Copy command on the selected text.");
      return;
    } finally {
      setCopying(false);
    }
    setFeedback(key === "subject" ? "Subject copied." : title + " copied.");
    if (key !== "subject") trackConversion({ event: key, outcome });
  }

  return (
    <div className="grid min-w-0 gap-4">
      <div role="group" aria-label="Review drafts" className="flex flex-wrap gap-1 rounded-xl bg-[var(--surface-soft)] p-1">
        {panels.map(key => (
          <button key={key} type="button" disabled={copying} aria-pressed={key === active}
            className={cn("min-h-11 flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--brand)]",
              key === active ? "bg-[var(--surface-chrome)] text-[var(--brand)] shadow-sm ring-1 ring-[var(--border-subtle)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]")}
            onClick={() => { setActive(key); setFeedback(""); }}>
            {labels[key]}
          </button>
        ))}
      </div>
      {active === "email" ? (
        <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="grid min-w-0 gap-1.5 text-sm font-semibold">Email subject
            <input ref={subject} autoComplete="off" readOnly={copying} className={fieldStyle}
              value={drafts.subject} onChange={e => edit("subject", e.target.value)} />
          </label>
          <Button variant="secondary" className="min-h-11" disabled={copying || !drafts.subject.trim()}
            onClick={() => void copy("subject")}>Copy subject</Button>
        </div>
      ) : (
        <p className="text-sm text-[var(--text-muted)]">
          <strong className="text-[var(--text-primary)]">Internal only. </strong>
          {active === "request" ? "This is a review request, not a proof of funds letter. Confirm the details with your loan expert."
            : active === "task" ? "Copy the task into HubSpot and set its due date yourself."
            : "Check the recap before pasting it into HubSpot."}
        </p>
      )}
      <label className="grid min-w-0 gap-1.5 text-sm font-semibold">{title}
        <textarea key={active} ref={body} rows={active === "email" ? 9 : 5} autoComplete="off"
          className={fieldStyle + " field-sizing-content min-h-32"} readOnly={copying || active === "task"}
          value={drafts[active]} onChange={e => edit(active, e.target.value)} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button className="min-h-11 dark:text-[var(--brand-deep)]" disabled={copying || !drafts[active].trim()} onClick={() => void copy(active)}>
          {active === "email" ? "Copy message" : active === "note" ? "Copy note" : active === "task" ? "Copy task" : "Copy request"}
        </Button>
        <p role="status" className="text-sm font-medium text-[var(--brand)]">{feedback}</p>
      </div>
    </div>
  );
}
