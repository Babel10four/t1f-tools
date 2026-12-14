"use client";

import { useState } from "react";
import { T1fTermSheetLogo } from "@/components/branding/t1f-term-sheet-logo";
import { Button } from "@/components/ui/button";
import {
  buildDelayedPurchaseDocument, delayedPurchaseDocumentText, type DelayedPurchasePreviewProps,
} from "./delayed-purchase-document";
import { createDelayedPurchasePdf, delayedPurchaseFilename } from "./delayed-purchase-document-pdf";
import { BorrowerEmailComposer } from "./borrower-email-composer";
import { buildDelayedBorrowerEmail, followUpItems } from "./borrower-email-draft";
import { useFollowUpCopies } from "./use-follow-up-copies";

export function DelayedPurchasePreview(props: DelayedPurchasePreviewProps) {
  const [notice, setNotice] = useState("");
  const copied = useFollowUpCopies();
  const doc = buildDelayedPurchaseDocument(props);
  if (!doc) return <p role="alert">The delayed-purchase terms are incomplete. No term sheet is available to export.</p>;
  const email = buildDelayedBorrowerEmail(props.metadata, doc);
  return (
    <article aria-labelledby="delayed-sheet-heading" data-testid="delayed-purchase-preview"
      className="space-y-5 rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-sm">
      <header className="space-y-2 border-b border-[var(--border-subtle)] pb-4">
        <T1fTermSheetLogo />
        <h2 id="delayed-sheet-heading" className="text-xl font-semibold">{doc.title}</h2>
        <p className="text-sm">For discussion only. Not a commitment to lend or a rate lock.</p>
      </header>
      {doc.sections.map(({ heading, rows, note }) => (
        <section key={heading} aria-label={heading}>
          <h3 className="mb-2 font-semibold">{heading}</h3>
          <dl className="divide-y divide-[var(--border-subtle)] text-sm">
            {rows.map(({ label, value }) => (
              <div key={label} className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-baseline gap-3 py-1.5">
                <dt>{label}</dt>
                <dd className="break-words text-right font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {note && <p className="mt-2 text-sm text-[var(--text-muted)]">{note}</p>}
        </section>
      ))}
      <p className="border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]">{doc.disclosures.join(" ")}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => {
          try { createDelayedPurchasePdf(doc).save(delayedPurchaseFilename); setNotice(""); }
          catch { setNotice("The PDF could not be downloaded. You can still copy the terms summary."); }
        }}>Download PDF</Button>
        <Button variant="secondary" onClick={async () => {
          try { await navigator.clipboard.writeText(delayedPurchaseDocumentText(doc)); setNotice("Terms copied."); }
          catch { setNotice("Could not copy. Select the term sheet text to copy it manually."); }
        }}>Copy terms summary</Button>
      </div>
      <p role="status" className="text-sm">{notice}</p>
      {email && <BorrowerEmailComposer key={JSON.stringify([props.metadata, email])} draft={email}
        items={followUpItems("delayed", (props.response.loan.rehabLoanAmount ?? 0) > 0)}
        build={settings => buildDelayedBorrowerEmail(props.metadata, doc, settings)}
        onMessageCopied={copied} />}
    </article>
  );
}
