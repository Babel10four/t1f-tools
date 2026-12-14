/** Stable choices shared by the call guide and aggregate reporting. */
export const TOPICS = {
  noDeal: "I don’t have a deal right now.",
  later: "I’m waiting until next year.",
  lender: "I already have a lender.",
  info: "Just send me some information.",
  hesitant: "I’m not ready to apply.",
  proof: "I need proof of funds.",
} as const;

export const OUTCOMES = {
  ready: "Ready to apply",
  noDeal: "No active deal",
  pending: "Application outstanding",
  later: "Interested, but not ready",
  approved: "Already approved",
  proof: "Needs proof of funds",
} as const;

export type Topic = keyof typeof TOPICS;
export type Outcome = keyof typeof OUTCOMES;
