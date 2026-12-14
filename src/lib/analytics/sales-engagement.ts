import { SALES_EVENT_TYPES } from "./constants";

export { SALES_ALTERNATIVE_TOOL_KEY } from "./constants";

export const SALES_CONCERNS = {
  short: "Requested vs. quoted",
  cash: "Cash at closing",
  rate: "Lower rate elsewhere",
  points: "Lender points",
  leverage: "Competing leverage",
  draw: "Rehab funds upfront",
} as const;

export const FOLLOW_UP_TYPES = {
  initial: "Send initial terms",
  ready: "Ready to move forward",
  shopping: "Shopping another lender",
  cash: "Concerned about cash to close",
  reminder: "Follow up after no response",
} as const;

export type FollowUpType = keyof typeof FOLLOW_UP_TYPES;
export type SalesConcern = keyof typeof SALES_CONCERNS;
type SalesEvent = Exclude<keyof typeof SALES_EVENT_TYPES, "followUp">;
type Interaction =
  | { event: "followUp"; objective: FollowUpType; firstForQuote: boolean }
  | { event: "concern" | "action"; concern: SalesConcern }
  | { event: Exclude<SalesEvent, "concern" | "action"> };

export function isSalesConcern(value: unknown): value is SalesConcern {
  return typeof value === "string" && Object.hasOwn(SALES_CONCERNS, value);
}

export function isFollowUpType(value: unknown): value is FollowUpType {
  return typeof value === "string" && Object.hasOwn(FOLLOW_UP_TYPES, value);
}

/** No URLs, dollar values, deal details or free text in this payload. */
export function isSalesInteraction(input: unknown): input is Interaction {
  if (!input || typeof input !== "object" || !("event" in input)) return false;
  const { event } = input;
  if (typeof event !== "string" || !Object.hasOwn(SALES_EVENT_TYPES, event)) return false;
  if (event === "concern" || event === "action") {
    return Object.keys(input).length === 2 && "concern" in input && isSalesConcern(input.concern);
  }
  if (event === "followUp") {
    return Object.keys(input).length === 3 &&
      "objective" in input && isFollowUpType(input.objective) &&
      "firstForQuote" in input && typeof input.firstForQuote === "boolean";
  }
  return Object.keys(input).length === 1;
}

export function trackSalesEvent(event: SalesEvent, concern?: SalesConcern): void {
  send(concern === undefined ? { event } : { event, concern });
}

export function trackFollowUp(objective: FollowUpType, firstForQuote: boolean): void {
  send({ event: "followUp", objective, firstForQuote });
}

function send(data: unknown): void {
  if (!isSalesInteraction(data)) return;
  try {
    void fetch("/api/deal/engagement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Best effort: navigation, quoting, and exports never wait on telemetry.
  }
}
