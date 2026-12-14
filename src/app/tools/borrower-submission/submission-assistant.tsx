"use client";

import { useRef, useState } from "react";
import { ToolPageHeader } from "@/components/tools/tool-page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { trackSubmission } from "@/lib/analytics/submission";
import { formatLocalYmdLong } from "../shared/closing-date";
import { GUIDANCE, ITEMS, STAGES, reviewFile, type Stage, type Answers } from "./checklist";
import { buildDrafts, validFollowUp, type Drafts } from "./drafts";
import { control, muted, ReviewFields } from "./review-fields";
import { DraftReview } from "./draft-review";

const heading = "text-lg font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-[var(--brand)]";

export function SubmissionAssistant() {
  const [stage, setStage] = useState<Stage>();
  const [answers, setAnswers] = useState<Answers>({});
  const [date, setDate] = useState("");
  const [drafts, setDrafts] = useState<Drafts>();
  const title = useRef<HTMLHeadingElement>(null);
  const lastCheck = useRef<string | null>(null);
  const review = stage ? reviewFile(stage, answers) : null;

  function focusTitle() {
    requestAnimationFrame(() => title.current?.focus());
  }

  function reset() {
    if (!window.confirm("Start a new borrower review? This clears the checklist, follow-up date and all draft edits.")) return;
    setStage(undefined);
    setAnswers({});
    setDate("");
    setDrafts(undefined);
    lastCheck.current = null;
    focusTitle();
  }

  function changeStage() {
    if (Object.keys(answers).length && !window.confirm("Change stage? Recheck the items for the new stage. Your follow-up date will stay.")) return;
    setStage(undefined);
    setAnswers({});
    focusTitle();
  }

  function prepare() {
    if (!review) return;
    const next = buildDrafts(review, date);
    if (!next) return;
    // Date-only edits and reopening the same review don't count as new file checks.
    const signature = JSON.stringify([review.stage, review.missing, review.internal, review.confirmed]);
    if (signature !== lastCheck.current) {
      lastCheck.current = signature;
      trackSubmission({ event: "submissionCheck", missing: review.missing, review: review.internal.length > 0 });
    }
    setDrafts(next);
    focusTitle();
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-5 print:hidden">
      <ToolPageHeader href="/tools/borrower-submission" collapseOverview actions={
        <Button className="min-h-11" variant="secondary" onClick={reset} disabled={!stage && !date}>
          New borrower
        </Button>
      } />
      {!stage || !review ? (
        <Card>
          <h2 ref={title} tabIndex={-1} className={heading}>Where is the application?</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(Object.keys(STAGES) as Stage[]).map(key => (
              <button key={key} type="button" aria-label={STAGES[key]}
                className="rounded-xl border border-[var(--border-subtle)] p-4 text-left hover:border-[var(--brand)] hover:bg-[var(--brand-muted)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
                onClick={() => { setStage(key); focusTitle(); }}>
                <span className="flex items-start justify-between gap-3 font-semibold">
                  {STAGES[key]} <span aria-hidden="true" className="text-[var(--brand)]">→</span>
                </span>
                <span className={muted + " mt-2 block"}>{GUIDANCE[key]}</span>
              </button>
            ))}
          </div>
        </Card>
      ) : drafts ? (
        <Card className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 ref={title} tabIndex={-1} className={heading}>
                {review.clean ? "No open items on this checklist"
                  : review.open + (review.open === 1 ? " item needs attention" : " items need attention")}
              </h2>
              <p className={muted}>{STAGES[stage]} · Follow up {formatLocalYmdLong(date)}</p>
            </div>
            <Button variant="secondary" className="min-h-11" onClick={() => {
              const original = buildDrafts(review, date);
              if (JSON.stringify(original) !== JSON.stringify(drafts) &&
                  !window.confirm("Edit the checklist and discard changes to your drafts? Cancel to keep them.")) return;
              setDrafts(undefined);
              focusTitle();
            }}>Edit checklist</Button>
          </div>
          {review.open > 0 ? (
            <div className="grid gap-2 rounded-xl bg-[var(--surface-soft)] p-4 text-sm">
              {review.missing.length > 0 && <p><strong>Request from borrower: </strong>
                {review.missing.map(key => ITEMS[key]).join(" · ")}</p>}
              {review.internal.length > 0 && <p><strong>Internal review only: </strong>
                {review.internal.map(key => ITEMS[key]).join(" · ")}</p>}
            </div>
          ) : (
            <p className="rounded-xl bg-[var(--brand-muted)] p-4 text-sm">
              {stage === "underwriting" ? "Check the latest conditions with Underwriting."
                : "Verify the full file in Decipher before moving it to Entity/Guarantor Review."}
              {" "}This check does not submit or approve a file.
            </p>
          )}
          <DraftReview drafts={drafts} onEdit={setDrafts} />
        </Card>
      ) : (
        <Card className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className={muted}>{STAGES[stage]}</p>
              <h2 ref={title} tabIndex={-1} className={heading}>
                {stage === "sent" ? "Follow up on the application" : "Borrower file review"}
              </h2>
            </div>
            <Button variant="secondary" className="min-h-11" onClick={changeStage}>Change stage</Button>
          </div>
          <ReviewFields review={review} answers={answers} onAnswer={(item, status) => {
            setAnswers(prev => {
              const next = { ...prev };
              if (status) next[item] = status;
              else delete next[item];
              return next;
            });
          }} />
          <div className="grid gap-4 rounded-xl bg-[var(--surface-soft)] p-4">
            {stage !== "sent" && <p role="status" className="text-sm font-semibold">
              {review.rows.length - review.unchecked.length} of {review.rows.length} checked
              {" · "}{review.missing.length} missing · {review.internal.length} for internal review
            </p>}
            {review.irrelevant && <p role="alert" className="text-sm">Check the request in Decipher. Review at least one applicable item.</p>}
            {review.needsFinalCheck ? (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-sm">Nothing outstanding? Verify these selections in a final check.</p>
                <Button variant="secondary" onClick={() => { setStage("preparing"); focusTitle(); }}>
                  Continue to pre-submission review
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-end gap-3">
                <label className="grid min-w-0 max-w-full gap-1.5 text-sm font-semibold">
                  Follow-up date
                  <input className={control} type="date" required value={date}
                    aria-invalid={Boolean(date && !validFollowUp(date))}
                    aria-describedby={date && !validFollowUp(date) ? "submission-date-error" : undefined}
                    onChange={e => setDate(e.target.value)} />
                </label>
                <Button className="min-h-12 dark:text-[var(--brand-deep)]"
                  onClick={prepare} disabled={!review.complete || !validFollowUp(date)}>
                  Prepare next steps
                </Button>
              </div>
            )}
            {date && !validFollowUp(date) && <p role="alert" id="submission-date-error" className="text-sm text-red-700 dark:text-red-300">
              Choose today or a future follow-up date.
            </p>}
          </div>
        </Card>
      )}
      <p className={muted}>
        Internal review aid only. Use Decipher for current requirements and file status.
        Don’t enter personal or financial details. Drafts stay on this page. Nothing is sent or updated in HubSpot or Decipher.
      </p>
    </div>
  );
}
