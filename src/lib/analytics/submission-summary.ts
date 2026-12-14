import { DOCUMENTS, type DocumentKey } from "@/lib/tools/submission";
import { SUBMISSION_EVENT_TYPES as events } from "./constants";
import { isDocumentList } from "./submission";

type Group = {
  eventType: string;
  metadata: Record<string, unknown>;
  count: number;
};

export function summarizeSubmissions(rows: Group[]) {
  const totals = { checks: 0, flagged: 0, clean: 0, emails: 0, handoffs: 0 };
  const byDocument = new Map<DocumentKey, number>();
  for (const { eventType, metadata, count } of rows) {
    if (eventType === events.submissionEmail) totals.emails += count;
    if (eventType === events.submissionHandoff) totals.handoffs += count;
    if (eventType !== events.submissionCheck) continue;
    const { missing, review } = metadata;
    if (!isDocumentList(missing) || typeof review !== "boolean") continue;
    totals.checks += count;
    if (review) totals.flagged += count;
    if (!review && missing.length === 0) totals.clean += count;
    for (const key of missing) byDocument.set(key, (byDocument.get(key) ?? 0) + count);
  }
  const documents = Array.from(byDocument, ([key, checks]) => ({ label: DOCUMENTS[key], checks }))
    .sort((a, b) => b.checks - a.checks || a.label.localeCompare(b.label));
  return { ...totals, documents };
}
