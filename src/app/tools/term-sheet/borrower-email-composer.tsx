"use client";

import { useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { FOLLOW_UP_TYPES, type FollowUpType } from "@/lib/analytics/sales-engagement";
import type { BorrowerEmailDraft as Draft, FollowUp } from "./borrower-email-draft";

type Props = {
  draft: Draft;
  editRef?: Ref<boolean>;
  items?: string[];
  build?: (followUp: FollowUp) => Draft | null;
  onMessageCopied?: (objective: FollowUpType) => void;
};

const fieldStyle =
  "block w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-chrome)] px-3 py-2 text-base text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]";

/** The parent keys this editor to its source sheet and removes it when the quote is stale. */
export function BorrowerEmailComposer({ draft, editRef, items = [], build, onMessageCopied }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [followUp, setFollowUp] = useState<FollowUp>({ objective: "initial", items: [] });
  const [edits, setEdits] = useState<Partial<Draft>>({});
  const generated = build?.(followUp) ?? draft;
  const text = { ...generated, ...edits };
  const personalized = text.subject !== generated.subject || text.body !== generated.body;
  useImperativeHandle(editRef, () => personalized || followUp.objective !== "initial" || followUp.items.length > 0,
    [personalized, followUp]);
  const [feedback, setFeedback] = useState("");
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  function edit(field: keyof Draft, value: string) {
    setEdits((current) => ({ ...current, [field]: value }));
    setFeedback("");
  }

  function update(next: FollowUp) {
    if (personalized && !window.confirm("Rebuild this email and discard your manual edits? Cancel to keep the current draft.")) return;
    setEdits({});
    setFollowUp(next);
    setFeedback("");
  }

  async function copy(field: keyof Draft) {
    const name = field === "subject" ? "Subject" : "Message";
    try {
      await navigator.clipboard.writeText(text[field]);
      if (field === "body") onMessageCopied?.(followUp.objective);
      setFeedback(`${name} copied.`);
    } catch {
      const input = field === "subject" ? subjectRef.current : bodyRef.current;
      input?.focus();
      input?.select();
      setFeedback(`Clipboard unavailable. Use your device’s Copy command on the selected ${name.toLowerCase()}.`);
    }
  }

  return (
    <div className="min-w-0 print:hidden">
      <Button
        variant="secondary"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen(!open);
          setFeedback("");
        }}
      >
        {open ? "Hide email draft" : "Draft borrower email"}
      </Button>
      <div id={id} hidden={!open}>
        {open && (
          <section
            aria-labelledby={`${id}-title`}
            className="mt-3 grid gap-3 rounded-xl border border-[var(--border-subtle)] p-4"
          >
            <div>
              <h3 id={`${id}-title`} className="font-semibold">Borrower email draft</h3>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Review the figures and personalize the message. Edits affect only this draft.
                Copy the subject and message into your email app to send. Nothing is sent or attached automatically.
              </p>
            </div>
            {build && <div className="grid min-w-0 gap-3 rounded-lg bg-[var(--surface-soft)] p-3">
              <label className="grid min-w-0 gap-1.5 text-sm font-medium">
                Follow-up goal
                <select className={fieldStyle} value={followUp.objective}
                  onChange={e => update({ ...followUp, objective: e.target.value as FollowUpType })}>
                  {Object.entries(FOLLOW_UP_TYPES).map(([value, label]) =>
                    <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <fieldset className="min-w-0">
                <legend className="text-sm font-medium">Request only what’s outstanding (optional)</legend>
                <div className="grid gap-x-3 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map(item => (
                    <label key={item} className="flex min-h-11 items-center gap-2 text-sm">
                      <input type="checkbox" className="size-4 shrink-0 accent-[var(--brand)]"
                        checked={followUp.items.includes(item)}
                        onChange={e => update({ ...followUp, items: e.target.checked
                          ? [...followUp.items, item] : followUp.items.filter(value => value !== item) })} />
                      {item}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>}
            <div className="grid min-w-0 gap-1.5">
              <label htmlFor={`${id}-subject`} className="text-sm font-medium">Email subject</label>
              <input
                id={`${id}-subject`} ref={subjectRef} className={fieldStyle}
                autoComplete="off" value={text.subject} onChange={(e) => edit("subject", e.target.value)}
              />
              <Button
                variant="secondary" size="sm" className="justify-self-start"
                disabled={!text.subject.trim()} onClick={() => void copy("subject")}
              >
                Copy subject
              </Button>
            </div>
            <div className="grid min-w-0 gap-1.5">
              <label htmlFor={`${id}-body`} className="text-sm font-medium">Email message</label>
              <textarea
                id={`${id}-body`} ref={bodyRef} className={fieldStyle + " field-sizing-content min-h-52 max-h-[32rem]"} rows={14}
                autoComplete="off" value={text.body} onChange={(e) => edit("body", e.target.value)}
              />
              <Button
                variant="secondary" size="sm" className="justify-self-start"
                disabled={!text.body.trim()} onClick={() => void copy("body")}
              >
                Copy message
              </Button>
            </div>
            <p role="status" className="text-sm text-[var(--text-muted)] empty:sr-only">{feedback}</p>
          </section>
        )}
      </div>
    </div>
  );
}
