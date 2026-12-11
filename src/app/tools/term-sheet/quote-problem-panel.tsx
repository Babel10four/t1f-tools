import { useEffect, useId, useRef } from "react";
import Link from "next/link";
import type { QuoteProblem } from "./quote-problem";
export type { QuoteProblem } from "./quote-problem";

/** Rep-only feedback. It never changes deal facts, generates a quote, or sends a referral. */
export function QuoteProblemPanel({ problem, onFocusField, id, testId, focusOnMount = true }: {
  problem: QuoteProblem;
  onFocusField: (key: string) => void;
  id?: string;
  testId?: string;
  focusOnMount?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const { kind, message, fields } = problem;
  useEffect(() => {
    if (focusOnMount) panel.current?.focus();
  }, [problem, focusOnMount]);
  const title = kind === "fields" ? ((fields?.length ?? 0) > 1 ? "Check these fields" : "Check this field")
    : kind === "pricing" ? "Confirm with Pricing"
    : kind === "session" ? "Sign in to continue"
    : kind === "access" ? "Check your workspace access" : "Try generating again";
  const actionStyle = "font-semibold text-[var(--brand)] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2";

  return <div ref={panel} id={id} data-testid={testId} role="alert" aria-labelledby={titleId} tabIndex={-1}
    className="scroll-mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-zinc-900 print:hidden">
    <h3 id={titleId} className="text-base font-semibold">{title}</h3>
    <p className="mt-1">{message}</p>
    {fields && fields.length > 0 && <ul className="mt-3 space-y-2">
      {fields.map(field => <li key={field.key}>
        <button type="button" className={actionStyle} onClick={() => onFocusField(field.key)}>Go to {field.label}</button>
        <span id={"quote-fix-" + field.key} className="block">{field.hint}</span>
      </li>)}
    </ul>}
    {kind === "pricing" && <p className="mt-3 text-xs">Nothing has been sent to Pricing.</p>}
    {kind === "session" && <Link href="/login?next=%2Ftools%2Fterm-sheet" className={"mt-3 inline-block " + actionStyle}>Sign in to the rep workspace</Link>}
  </div>;
}
