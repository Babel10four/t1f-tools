import Link from "next/link";
import { hrefVisibleToRole } from "@/lib/tools/tool-visibility";
import { useToolRole } from "../tool-role-context";
import { BORROWER_SUBMISSION_TOOL } from "../tools-registry";

/** Keep the rep’s current draft open and start a separate, blank review. */
export function BorrowerSubmissionLink() {
  const { href, label } = BORROWER_SUBMISSION_TOOL;
  const role = useToolRole();
  if (!hrefVisibleToRole(href, role)) return null;

  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 w-fit max-w-full flex-wrap items-center gap-x-2 rounded text-sm font-semibold text-[var(--brand)] focus-visible:outline-2 focus-visible:outline-offset-2 print:hidden"
    >
      <span className="underline underline-offset-4">{label}</span>
      <span className="text-xs font-normal text-[var(--text-muted)]">
        Opens in a new tab <span aria-hidden>↗</span>
      </span>
    </Link>
  );
}
