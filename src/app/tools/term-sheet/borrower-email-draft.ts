import type { DealAnalyzeResponseV1 } from "@/lib/engines/deal/schemas/canonical-response";
import { formatMoneyWholeDollars } from "../loan-structuring-assistant/display-helpers";
import { formatNoteRatePercentDisplay } from "../pricing-calculator/pricing-display";
import type { DelayedPurchaseDocument } from "./delayed-purchase-document";
import type { TermSheetLocalMetadata } from "./term-sheet-types";
import type { FollowUpType } from "@/lib/analytics/sales-engagement";

export type BorrowerEmailDraft = { subject: string; body: string };
export type FollowUp = { objective: FollowUpType; items: string[] };

export function followUpItems(purpose: "purchase" | "refinance" | "delayed", rehab: boolean) {
  return [
    ...(purpose === "purchase" ? ["Purchase contract"] : ["Current payoff, if applicable"]),
    ...(rehab ? ["Rehab scope and budget"] : []),
    "Title or escrow contact",
    "Insurance contact",
    "Target closing date",
  ];
}

function nextStep({ objective, items }: FollowUp) {
  const asks: Record<FollowUpType, string> = {
    initial: "Do these terms fit your plans? If so, let’s talk through the next steps.",
    ready: items.length
      ? "To move forward, could you share the following for review?"
      : "If these terms work for you, when can we connect to get started?",
    shopping: "Could you share the other offer’s funding breakdown, interest method, points and fees? That will help us compare the two over the time you expect to hold the loan.",
    cash: "How much were you planning to bring to closing, including fees? Let’s walk through the estimate together.",
    reminder: "Are you still planning to move forward with this property? If your numbers or timeline have changed, I can revisit the terms with you.",
  };
  const lines = [asks[objective]];
  if (items.length && objective !== "ready") lines.push("Could you also share the following for review?");
  return [...lines, ...items.map(item => "• " + item)].join("\n");
}

// Only borrower-facing values belong here. Never copy the entire preview or its internal notes.
function compose(
  metadata: TermSheetLocalMetadata,
  purpose: "purchase" | "refinance" | "delayed-purchase refinance",
  lines: string[],
  followUp: FollowUp = { objective: "initial", items: [] },
): BorrowerEmailDraft {
  const property = metadata.propertyLabel.trim().replace(/\s+/g, " ");
  const prefix = { initial: "Indicative", ready: "Next steps for your", shopping: "Comparing your", cash: "Cash to close and", reminder: "Following up on your" };
  return {
    subject: `${prefix[followUp.objective]} ${purpose} terms${property ? ` for ${property}` : ""} | Tier One Funding`,
    body: [
      "Hi,",
      nextStep(followUp),
      `Here are the indicative terms for your ${purpose}${property ? ` at ${property}` : ""}:`,
      lines.join("\n"),
      "These terms are non-binding and subject to underwriting and final approval. They are not a commitment to lend or a rate lock.",
      `Thanks,\n${metadata.preparedBy.trim() || "Tier One Funding"}`,
    ].join("\n\n"),
  };
}

const known = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

export function buildStandardBorrowerEmail(
  metadata: TermSheetLocalMetadata,
  { loan, pricing }: DealAnalyzeResponseV1,
  followUp?: FollowUp,
): BorrowerEmailDraft | null {
  // Use the sized result, never requestedLoanAmount, rehabBudget, or pre-quote inputs.
  if (!known(loan.amount) || loan.amount === 0) return null;
  const lines = [`Indicative total loan: ${formatMoneyWholeDollars(loan.amount)}`];
  if (known(loan.acquisitionLoanAmount)) {
    const label = loan.purpose === "purchase"
      ? "Toward the purchase at closing" : "Initial funds at closing (before payoff and fees)";
    lines.push(`${label}: ${formatMoneyWholeDollars(loan.acquisitionLoanAmount)}`);
  }
  if (known(loan.rehabLoanAmount)) lines.push(`Reserved for future rehab draws: ${formatMoneyWholeDollars(loan.rehabLoanAmount)}`);
  if (known(loan.termMonths)) lines.push(`Loan term: ${loan.termMonths} months`);
  if (known(pricing.noteRatePercent)) lines.push(`Note rate: ${formatNoteRatePercentDisplay(pricing.noteRatePercent)}`);
  if (known(loan.originationPointsPercent)) lines.push(`Origination points: ${formatNoteRatePercentDisplay(loan.originationPointsPercent)}`);
  if (known(loan.originationFlatFee)) lines.push(`Lender fee: ${formatMoneyWholeDollars(loan.originationFlatFee)}`);
  return compose(metadata, loan.purpose, lines, followUp);
}

export function buildDelayedBorrowerEmail(
  metadata: TermSheetLocalMetadata,
  doc: DelayedPurchaseDocument | null,
  followUp?: FollowUp,
): BorrowerEmailDraft | null {
  // The delayed-purchase document already checks the allocation and quote status.
  // Reuse its formatted dollars (including cents), without exposing the sizing basis.
  const funding = doc?.sections.find(s => s.heading === "Funding breakdown")?.rows;
  const amount = funding?.find(r => r.label === "Total loan amount")?.value;
  const initial = funding?.find(r => r.label === "Initial loan funds at closing")?.value;
  const rehab = funding?.find(r => r.label === "Future rehab reserve")?.value;
  if (!doc || !amount || !initial || !rehab) return null;
  const lines = [
    `Indicative total loan: ${amount}`,
    `Initial funds at closing (before payoff and fees): ${initial}`,
    `Reserved for future rehab draws: ${rehab}`,
  ];
  const allowed = ["Loan duration", "Note rate", "Origination points", "Flat lender fee", "Discount points"];
  for (const { label, value } of doc.sections.find(s => s.heading === "Indicative terms")?.rows ?? []) {
    if (allowed.includes(label) && value !== "Not quoted") lines.push(`${label}: ${value}`);
  }
  return compose(metadata, "delayed-purchase refinance", lines, followUp);
}
