"use client";

import { useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Button } from "@/components/ui/button";

type Draft = { subject: string; body: string };

const fieldStyle =
  "block w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-chrome)] px-3 py-2 text-base text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]";

/** The parent keys this editor to its source sheet and removes it when the quote is stale. */
export function BorrowerEmailComposer({ draft, editRef }: { draft: Draft; editRef?: Ref<boolean> }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(draft);
  useImperativeHandle(editRef, () => text.subject !== draft.subject || text.body !== draft.body, [draft, text]);
  const [feedback, setFeedback] = useState("");
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  function edit(field: keyof Draft, value: string) {
    setText((current) => ({ ...current, [field]: value }));
    setFeedback("");
  }

  async function copy(field: keyof Draft) {
    const name = field === "subject" ? "Subject" : "Message";
    try {
      await navigator.clipboard.writeText(text[field]);
      setFeedback(`${name} copied.`);
    } catch {
      const input = field === "subject" ? subjectRef.current : bodyRef.current;
      input?.focus();
      input?.select();
      setFeedback(`Clipboard unavailable. Use your device’s Copy command on the selected ${name.toLowerCase()}.`);
    }
  }

  return (
    <div className="min-w-0 py-3 print:hidden">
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
                id={`${id}-body`} ref={bodyRef} className={fieldStyle} rows={9}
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
