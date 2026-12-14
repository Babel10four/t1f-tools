import { cn } from "@/lib/utils/cn";
import { HINTS, ITEMS, STATUSES, optionsFor, type Answers, type FileReview, type Item, type Status } from "./checklist";

export const control = "w-full min-w-0 max-w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-chrome)] px-3 py-2.5 text-base font-normal text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--brand)] dark:scheme-dark";
export const muted = "text-sm text-[var(--text-muted)]";

export function ReviewFields({ review, answers, onAnswer }: {
  review: FileReview; answers: Answers; onAnswer: (item: Item, status: Status | "") => void;
}) {
  if (review.stage === "sent") {
    return (
      <p className="rounded-xl bg-[var(--surface-soft)] p-4">
        <strong>Outstanding: borrower application.</strong> Prepare a reminder for the application only.
        Once it’s received, change the stage to review documents.
      </p>
    );
  }

  return (
    <div>
      <p className={muted}>
        Choose <strong>Missing</strong> only for a document the borrower needs to provide.
        Use <strong>Needs review</strong> for internal questions.
        {review.stage === "underwriting" ? " Mark anything not requested as Not applicable."
          : " Use Not applicable only after checking the file requirements in Decipher."}
      </p>
      <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
        {review.rows.map(item => {
          const status = answers[item];
          return (
            <li key={item} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center sm:gap-6">
              <div>
                <label className="font-semibold" htmlFor={"check-" + item}>{ITEMS[item]}</label>
                <p className={muted} id={"help-" + item}>{HINTS[item]}</p>
              </div>
              <select id={"check-" + item} aria-describedby={"help-" + item} value={status ?? ""}
                className={cn(control,
                  status === "missing" && "ring-1 ring-amber-600",
                  status === "review" && "ring-1 ring-sky-600",
                  status === "confirmed" && "ring-1 ring-[var(--brand)]")}
                onChange={e => onAnswer(item, e.target.value as Status | "")}>
                <option value="">Choose status</option>
                {optionsFor(review.stage, item).map(key => (
                  <option key={key} value={key}>{STATUSES[key]}</option>
                ))}
              </select>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
