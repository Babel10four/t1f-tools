import { DOCUMENTS, type DocumentKey } from "@/lib/tools/submission";
import { SUBMISSION_EVENT_TYPES } from "./constants";
import { postEngagement } from "./post-engagement";

export type SubmissionEvent =
  | { event: "submissionCheck"; missing: DocumentKey[]; review: boolean }
  | { event: "submissionEmail" | "submissionHandoff" };

export function isDocumentList(items: unknown): items is DocumentKey[] {
  if (!Array.isArray(items) || items.length > Object.keys(DOCUMENTS).length) return false;
  for (const key of items) {
    if (typeof key !== "string" || !Object.hasOwn(DOCUMENTS, key)) return false;
  }
  return new Set(items).size === items.length;
}

// No draft text, names, dates, file identifiers or descriptions of the internal issue.
export function isSubmissionEvent(input: unknown): input is SubmissionEvent {
  if (!input || typeof input !== "object" || !("event" in input) || !Object.hasOwn(input, "event")) return false;
  const { event } = input;
  if (typeof event !== "string" || !Object.hasOwn(SUBMISSION_EVENT_TYPES, event)) return false;
  if (event !== "submissionCheck") return Object.keys(input).length === 1;
  return Object.keys(input).length === 3 &&
    "missing" in input && Object.hasOwn(input, "missing") && isDocumentList(input.missing) &&
    "review" in input && Object.hasOwn(input, "review") && typeof input.review === "boolean";
}

export function trackSubmission(data: SubmissionEvent): void {
  if (!isSubmissionEvent(data)) return;
  postEngagement(data.event === "submissionCheck"
    ? { event: data.event, missing: [...data.missing], review: data.review }
    : { event: data.event });
}
