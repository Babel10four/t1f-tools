import type { DocumentKey } from "@/lib/tools/submission";
import { formatLocalYmdLong, parseLocalYmd, todayLocalYmd } from "../shared/closing-date";
import { ITEMS, QUESTIONS, STAGES, type FileReview, type Item } from "./checklist";

const REQUESTS: Record<DocumentKey, { ask: string; why: string }> = {
  application: {
    ask: "Complete the borrower application",
    why: "This gives us the information to start reviewing your file.",
  },
  formation: {
    ask: "Provide the entity formation documents",
    why: "These show how the business was established and confirm its legal name.",
  },
  agreement: {
    ask: "Provide the operating agreement",
    why: "This helps us confirm ownership and who can sign for the business.",
  },
  bank: {
    ask: "Provide the requested bank statements",
    why: "These help us verify the account and the funds documented for your application.",
  },
  experience: {
    ask: "Provide supporting documents for your past projects",
    why: "These help us verify the experience listed on your application.",
  },
};

export function validFollowUp(date: string) {
  return Boolean(parseLocalYmd(date)) && date >= todayLocalYmd();
}

function borrowerCopy(missing: DocumentKey[], reminder: boolean) {
  if (missing.length === 0) return null;
  const requests = missing.map(key => REQUESTS[key]);
  const list = requests.map(({ ask, why }) => "• " + ask + ". " + why).join("\n");
  const subject = reminder ? "A quick check on your application" : "Next steps for your borrower file";
  const message = reminder
    ? "Were you able to open the borrower application? Completing it lets us start reviewing your file. If you need the link again or have a question, I’m happy to help."
    : "Could you help with the following so we can continue reviewing your file?\n\n" + list +
      "\n\nPlease use the secure document-sharing method we’ve arranged. If you need instructions, let me know. Please don’t email sensitive documents.";
  const phone = reminder
    ? "Hi, I’m following up on the borrower application. Did the link come through? Is there anything I can help with so you can finish it?"
    : "Hi, I’m calling about the next steps for your application. Could you " +
      requests.map(({ ask }) => ask.toLowerCase()).join(" and ") +
      "? When would work for you? I can walk you through sharing the documents securely.";
  return { subject, email: "Hi,\n\n" + message + "\n\nThanks,\nTier One Funding", phone };
}

function describe(items: Item[]) {
  return items.map(item => ITEMS[item]).join("; ") || "None";
}

export function nextStep(review: FileReview) {
  if (review.stage === "sent") return "AE: Confirm the application arrived, offer help and check for completion.";
  if (review.clean) {
    return review.stage === "underwriting"
      ? "AE: Check the latest conditions in Decipher and confirm the response with Underwriting."
      : "AE: Verify the complete file in Decipher before moving it to Entity/Guarantor Review.";
  }
  return [
    review.missing.length ? "AE: Request and follow up on " + describe(review.missing) + "." : "",
    review.internal.length ? "Loan expert: Resolve the flagged items with the AE before asking the borrower about them." : "",
    review.stage === "underwriting" ? "AE: Confirm the response with Underwriting in Decipher." : "",
  ].filter(Boolean).join(" ");
}

export function buildDrafts(review: FileReview, date: string) {
  if (!review.complete || !validFollowUp(date)) return null;
  const due = formatLocalYmdLong(date);
  const action = nextStep(review);
  const status = "Application status: " + STAGES[review.stage];
  const missing = "Outstanding from borrower: " + describe(review.missing);
  const flags = "Internal review: " + describe(review.internal);
  const summary = review.clean ? "No open items on this checklist. Verify in Decipher." : "Open items remain.";
  const questions = review.internal.map(key => "• " + QUESTIONS[key]).join("\n");
  return {
    borrower: borrowerCopy(review.missing, review.stage === "sent"),
    note: [status, summary, missing, flags, action, "Follow up: " + due].join("\n"),
    task: "Due: " + due + "\n" + action,
    handoff: [
      "Loan expert handoff · Internal only", status, summary,
      "Confirmed: " + describe(review.confirmed),
      review.excluded.length ? "Not applicable: " + describe(review.excluded) : "",
      missing, flags,
      questions ? "Questions for the loan expert:\n" + questions : "Questions for the loan expert: None noted.",
      "Next step and owner: " + action, "Follow up: " + due,
    ].filter(Boolean).join("\n"),
  };
}

export type Drafts = NonNullable<ReturnType<typeof buildDrafts>>;
