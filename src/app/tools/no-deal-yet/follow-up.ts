import { OUTCOMES, TOPICS, type Outcome, type Topic } from "@/lib/tools/no-deal";
import { formatLocalYmdLong } from "../shared/closing-date";

const PLANS = {
  ready: {
    subject: "Getting your borrower application started",
    message: "Let’s get your borrower application started. We can review it before you have a specific property in mind. Is this the best email for your application link?",
    task: "Confirm the application reached the borrower and offer to walk through any questions.",
  },
  noDeal: {
    subject: "Getting ready for your next offer",
    message: "You don’t need to pick a property to start the borrower review. We can talk through your experience and plans now, then look at the numbers for a specific property when you find one. Would you like me to send the application?",
    task: "Check in on the property search and ask whether the borrower wants to start the application.",
  },
  pending: {
    subject: "A quick check on your application",
    message: "Were you able to open the borrower application? If anything is holding you up, I can help with the next step. Let me know if you need the link again.",
    task: "Check application status before calling. If still open, ask what’s getting in the way.",
  },
  later: {
    subject: "A good time to reconnect",
    message: "There’s no rush to apply. When you’re ready, we can talk through what you’d like to have in place before your next offer.",
    task: "Reconnect about timing and ask whether the borrower would like to revisit the application.",
  },
  approved: {
    subject: "What are you looking at next?",
    message: "When something catches your eye, send the property address, purchase price and rough rehab budget. We can check what’s current on your file and go over the property together.",
    task: "Review the borrower’s current file and ask about upcoming offers or project changes.",
  },
  proof: {
    subject: "Your proof of funds request",
    message: "I can ask our loan expert to review your request. Could you confirm the property, the amount requested and the offer deadline? I’ll check what’s possible and get back to you.",
    task: "Check with the loan expert on the proof of funds request and update the borrower.",
  },
} satisfies Record<Outcome, { subject: string; message: string; task: string }>;

const CHECK_INS: Partial<Record<Topic, string>> = {
  later: "We can work around your timeline. When you’re ready to start looking, we can talk through what to have in place before you make an offer.",
  lender: "If you’d ever like a second option alongside your current lender, I can walk you through how we’d review your next project.",
  info: "Here’s the short version: we can start with your plans and experience, then review the purchase price and rehab budget once you find a property.",
  hesitant: "There’s no need to decide today. What questions would you like me to answer before you consider applying?",
};

// Keep internal context out of borrower copy. No approvals, letters or outbound actions.
export function buildFollowUp(topic: Topic | undefined, outcome: Outcome, date: string) {
  const plan = PLANS[outcome];
  const due = formatLocalYmdLong(date);
  const message = outcome === "later" && topic ? CHECK_INS[topic] ?? plan.message : plan.message;
  const reconnect = outcome === "later" ? "\n\nWould " + due + " work for a quick call?" : "";
  const note = [
    ...(topic ? ["Conversation topic: " + TOPICS[topic]] : []),
    "Call outcome: " + OUTCOMES[outcome],
    "Follow up: " + due,
    "Next step: " + plan.task,
  ].join("\n");

  return {
    subject: plan.subject,
    email: "Hi,\n\nThanks for taking my call. " + message + reconnect + "\n\nThanks,\nTier One Funding",
    note,
    task: "Due: " + due + "\n" + plan.task,
    request: outcome === "proof"
      ? "Loan expert review requested: proof of funds\nPlease review the borrower’s file and confirm whether a letter can be provided, what else is needed and any limits on amount or timing.\nPlanned borrower follow-up: " + due
      : "",
  };
}

export type Drafts = ReturnType<typeof buildFollowUp>;
