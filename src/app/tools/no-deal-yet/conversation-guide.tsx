import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TOPICS, type Topic } from "@/lib/tools/no-deal";
import { cn } from "@/lib/utils/cn";
import type { Guide } from "./call-guides";

export const fieldStyle = "block w-full min-w-0 max-w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-chrome)] px-3 py-2.5 text-base font-normal text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]";
const actions = { ask: "What to ask", respond: "How to respond", close: "How to close" };
const icons: Record<Topic, string> = {
  noDeal: "M3 10 12 3l9 7M5 9v11h5v-6h4v6h5V9",
  later: "M4 5h16v15H4zM8 3v4m8-4v4M4 10h16m-12 5h3",
  lender: "M2 9 12 3l10 6H2Zm4 3v5m6-5v5m6-5v5M3 20h18",
  info: "M3 5h18v14H3zM3 6l9 7 9-7",
  hesitant: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2",
  proof: "M14 3H5v18h14V8l-5-5ZM14 3v5h5m-10 6 2 2 4-4",
};

export function TopicPicker({ current, onSelect }: { current?: Topic; onSelect: (key: Topic) => void }) {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      {(Object.keys(TOPICS) as Topic[]).map(key => (
        <button key={key} type="button" aria-pressed={current === key} onClick={() => onSelect(key)}
          className={cn("group flex min-h-16 items-center gap-3 rounded-xl border p-3 text-left font-medium transition-colors hover:border-[var(--brand)] hover:bg-[var(--brand-muted)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]",
            current === key ? "border-[var(--brand)] bg-[var(--brand-muted)]" : "border-[var(--border-subtle)]")}>
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--brand-muted)] text-[var(--brand)]">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7">
              <path d={icons[key]} />
            </svg>
          </span>
          {TOPICS[key]}
          <span aria-hidden="true" className="ml-auto text-xl text-[var(--brand)]">›</span>
        </button>
      ))}
    </div>
  );
}

export function TalkingPoints({ topic, guide, onChange, onChoose }: {
  topic: Topic; guide: Guide; onChange: (guide: Guide) => void; onChoose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl bg-[var(--brand-muted)] px-4 py-2">
        <p className="text-lg font-semibold">“{TOPICS[topic]}”</p>
        <Button variant="ghost" className="min-h-11 underline underline-offset-4" onClick={onChoose}>Change topic</Button>
      </div>
      <dl className="divide-y divide-[var(--border-subtle)]">
        {(Object.keys(actions) as (keyof Guide)[]).map(key => (
          <div key={key} className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
            <dt className="font-semibold text-[var(--brand)]">{actions[key]}</dt>
            <dd className="min-w-0 whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">
              {editing ? (
                <textarea className={fieldStyle + " field-sizing-content min-h-20"} rows={3} autoComplete="off"
                  aria-label={actions[key]} value={guide[key]}
                  onChange={e => onChange({ ...guide, [key]: e.target.value })} />
              ) : guide[key]}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--text-muted)]">Internal prompts only. Use your own words.</p>
        <Button variant="secondary" className="min-h-11" onClick={() => setEditing(!editing)}>
          {editing ? "Done editing" : "Edit talking points"}
        </Button>
      </div>
    </>
  );
}
