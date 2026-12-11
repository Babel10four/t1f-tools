export type QuoteProblem = {
  kind: "fields" | "pricing" | "technical" | "session" | "access";
  message: string;
  fields?: { key: string; label: string; hint: string }[];
};

// Losing a session or failing to reach the builder is not a Pricing referral.
export const technicalProblem: QuoteProblem = {
  kind: "technical", message: "The builder couldn’t return a usable term sheet. Keep your entries and try again. If this continues, contact tool support.",
};

export function serviceProblem(status: number): QuoteProblem {
  if (status === 401) return { kind: "session", message: "Your sign-in has expired. Sign in again, then generate the sheet from your draft." };
  if (status === 403) return { kind: "access", message: "This workspace doesn’t have access to generate the sheet. Check with your workspace administrator." };
  return technicalProblem;
}
