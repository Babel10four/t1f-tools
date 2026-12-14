import { DOCUMENTS, type DocumentKey } from "@/lib/tools/submission";

export const STAGES = {
  sent: "Application sent, not completed",
  waiting: "Application received, waiting on documents",
  preparing: "Documents received, preparing for submission",
  underwriting: "Underwriting requested additional information",
} as const;
export type Stage = keyof typeof STAGES;

export const GUIDANCE: Record<Stage, string> = {
  sent: "Check that the borrower received the application and offer help completing it.",
  waiting: "Identify what’s missing. Keep incomplete new files in Pre-Qual in Decipher.",
  preparing: "Check the file against Decipher before sending it for review.",
  underwriting: "Use the actual requests in Decipher. Confirm any unclear conditions with Underwriting.",
};

export const ITEMS = { ...DOCUMENTS, names: "Entity name consistency", other: "Other underwriting request" };
export type Item = keyof typeof ITEMS;
export const STATUSES = {
  confirmed: "Confirmed",
  missing: "Missing",
  review: "Needs review",
  na: "Not applicable",
} as const;
export type Status = keyof typeof STATUSES;
export type Answers = Partial<Record<Item, Status>>;

export const HINTS: Record<Item, string> = {
  application: "Check that the application is complete.",
  formation: "Check the entity’s formation paperwork.",
  agreement: "Check the agreement for ownership and signing authority.",
  names: "Compare the entity name on the application, formation records and EIN documentation.",
  bank: "Match statement ownership to the entity and EIN records. Flag discrepancies for review.",
  experience: "Check that the file includes support for all projects being used to show experience.",
  other: "Check for additional conditions in Decipher. Clarify anything outstanding internally.",
};

export const QUESTIONS: Record<Item, string> = {
  application: "What’s needed to complete the application?",
  formation: "Do the formation records match the entity on file?",
  agreement: "Does the agreement establish ownership and signing authority?",
  names: "Can you reconcile the entity names across the application and supporting records?",
  bank: "Does the statement owner match the entity and EIN documentation?",
  experience: "Is the evidence for the listed projects sufficient?",
  other: "Can you confirm how to address the remaining Decipher condition with Underwriting?",
};

export function rowsFor(stage: Stage): Item[] {
  if (stage === "sent") return ["application"];
  const rows: Item[] = ["application", "formation", "agreement", "names", "bank", "experience"];
  if (stage === "underwriting") rows.push("other");
  return rows;
}

function isDocument(item: Item): item is DocumentKey {
  return Object.hasOwn(DOCUMENTS, item);
}

export function optionsFor(stage: Stage, item: Item): Status[] {
  if (stage === "sent") return ["missing"];
  const options: Status[] = ["confirmed"];
  if (isDocument(item) && !(item === "application" && stage === "waiting")) options.push("missing");
  options.push("review");
  if (item !== "application" || stage === "underwriting") options.push("na");
  return options;
}

// Only explicit "Missing" on a document can feed borrower-facing copy.
// Unknown, non-applicable and internal flags never become document requests.
export function reviewFile(stage: Stage, answers: Answers) {
  const rows = rowsFor(stage);
  const missing: DocumentKey[] = [];
  const internal: Item[] = [];
  const confirmed: Item[] = [];
  const unchecked: Item[] = [];
  const excluded: Item[] = [];

  for (const key of rows) {
    const status = stage === "sent" ? "missing" : answers[key];
    if (!status || !optionsFor(stage, key).includes(status)) unchecked.push(key);
    else if (status === "missing" && isDocument(key)) missing.push(key);
    else if (status === "review") internal.push(key);
    else if (status === "confirmed") confirmed.push(key);
    else excluded.push(key);
  }

  const open = missing.length + internal.length;
  const irrelevant = rows.length === excluded.length;
  const needsFinalCheck = stage === "waiting" && !unchecked.length && !open;
  const complete = unchecked.length === 0 && !irrelevant && !needsFinalCheck;
  return {
    stage, rows, missing, internal, confirmed, unchecked, excluded, open,
    irrelevant, needsFinalCheck, complete, clean: complete && open === 0,
  };
}

export type FileReview = ReturnType<typeof reviewFile>;
