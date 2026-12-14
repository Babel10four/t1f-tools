"use client";

import { useRef, useState } from "react";
import { ToolPageHeader } from "@/components/tools/tool-page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { trackConversion } from "@/lib/analytics/borrower-conversion";
import { OUTCOMES, type Outcome, type Topic } from "@/lib/tools/no-deal";
import { BorrowerSubmissionLink } from "../shared/borrower-submission-link";
import { formatLocalYmdLong, parseLocalYmd, todayLocalYmd } from "../shared/closing-date";
import { GUIDES, type Guide } from "./call-guides";
import { fieldStyle, TalkingPoints, TopicPicker } from "./conversation-guide";
import { DraftReview } from "./draft-review";
import { buildFollowUp, type Drafts } from "./follow-up";

const heading = "text-lg font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-[var(--brand)]";

export function NoDealAssistant() {
  const [topic, setTopic] = useState<Topic>();
  const [choosing, setChoosing] = useState(true);
  const [guide, setGuide] = useState<Guide>();
  const [outcome, setOutcome] = useState<Outcome | "">("");
  const [date, setDate] = useState("");
  const [drafts, setDrafts] = useState<Drafts>();
  const callTitle = useRef<HTMLHeadingElement>(null);
  const followTitle = useRef<HTMLHeadingElement>(null);

  function choose(key: Topic) {
    if (key !== topic) {
      if (guide && topic && guide !== GUIDES[topic] && !window.confirm("Change topic and discard your edited talking points?")) return;
      trackConversion({ event: "topic", topic: key, first: !topic });
      setTopic(key);
      setGuide(GUIDES[key]);
    }
    setChoosing(false);
    callTitle.current?.focus();
  }

  function reset() {
    if (!window.confirm("Start a new conversation? This clears your selections and drafts from this page.")) return;
    setTopic(undefined);
    setChoosing(true);
    setGuide(undefined);
    setOutcome("");
    setDate("");
    setDrafts(undefined);
    // The guide is mounted again only after leaving draft review.
    requestAnimationFrame(() => callTitle.current?.focus());
  }

  function prepare() {
    if (!outcome || !parseLocalYmd(date) || date < todayLocalYmd()) return;
    setDrafts(buildFollowUp(topic, outcome, date));
    trackConversion({ event: "prepared", outcome });
    followTitle.current?.focus();
  }

  function revise() {
    if (!drafts || !outcome) return;
    const initial = buildFollowUp(topic, outcome, date);
    const edited = (Object.keys(initial) as (keyof Drafts)[]).some(key => initial[key] !== drafts[key]);
    if (edited && !window.confirm("Change details and discard manual edits to these drafts? Cancel to keep them.")) return;
    setDrafts(undefined);
    requestAnimationFrame(() => followTitle.current?.focus());
  }

  const invalidDate = date && (!parseLocalYmd(date) || date < todayLocalYmd());
  return (
    <div className="mx-auto grid max-w-5xl gap-5 print:hidden">
      <ToolPageHeader href="/tools/no-deal-yet" collapseOverview actions={
        <Button variant="secondary" className="min-h-11" disabled={!topic && !outcome && !date} onClick={reset}>
          New conversation
        </Button>
      } />
      {!drafts && (
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 ref={callTitle} tabIndex={-1} className={heading}>
              {choosing ? "What did the borrower say?" : "Pre-approval call guide"}
            </h2>
            {choosing && topic && (
              <Button variant="ghost" onClick={() => choose(topic)}>Back to guide</Button>
            )}
          </div>
          {choosing || !topic || !guide
            ? <TopicPicker current={topic} onSelect={choose} />
            : <TalkingPoints topic={topic} guide={guide} onChange={setGuide}
                onChoose={() => { setChoosing(true); callTitle.current?.focus(); }} />}
        </Card>
      )}
      <Card className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 ref={followTitle} tabIndex={-1} className={heading}>Smart Next Steps</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {drafts && outcome
                ? OUTCOMES[outcome] + " · Follow up " + formatLocalYmdLong(date)
                : "Already finished the call? Choose the outcome and a date to prepare your follow-up."}
            </p>
          </div>
          {drafts && <Button variant="secondary" onClick={revise}>Change details</Button>}
        </div>
        {drafts && outcome ? <DraftReview outcome={outcome} drafts={drafts} onEdit={setDrafts} /> : (
          <div>
            <div className="grid min-w-0 items-end gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,0.72fr)_auto]">
              <label className="grid min-w-0 gap-1.5 text-sm font-semibold">Call outcome
                <select className={fieldStyle} value={outcome} required
                  onChange={e => setOutcome(e.target.value as Outcome | "")}>
                  <option value="">Choose an outcome</option>
                  {Object.entries(OUTCOMES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
              <label className="grid min-w-0 gap-1.5 text-sm font-semibold">Follow-up date
                <input type="date" required className={fieldStyle + " dark:scheme-dark"} value={date}
                  onChange={e => setDate(e.target.value)} aria-invalid={Boolean(invalidDate)}
                  aria-describedby={invalidDate ? "date-error" : undefined} />
              </label>
              <Button className="min-h-12 dark:text-[var(--brand-deep)]" disabled={!outcome || !date || Boolean(invalidDate)} onClick={prepare}>
                Prepare follow-up
              </Button>
            </div>
            {invalidDate && <p role="alert" id="date-error" className="mt-2 text-sm text-red-700 dark:text-red-300">
              Choose today or a future date for the follow-up.
            </p>}
          </div>
        )}
        <p className="border-t border-[var(--border-subtle)] pt-3 text-sm text-[var(--text-muted)]">
          Review and copy only. Nothing is sent or added to HubSpot. Drafts stay on this page until you leave or reset.
        </p>
        <BorrowerSubmissionLink />
      </Card>
    </div>
  );
}
