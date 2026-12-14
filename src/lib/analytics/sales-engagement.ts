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

export type SalesConcern = keyof typeof SALES_CONCERNS;
type SalesEvent = keyof typeof SALES_EVENT_TYPES;
type Interaction = { event: SalesEvent; concern?: SalesConcern };

export function isSalesConcern(value: unknown): value is SalesConcern {
  return typeof value === "string" && Object.hasOwn(SALES_CONCERNS, value);
}

/** No URLs, dollar values, deal details or free text in this payload. */
export function isSalesInteraction(input: unknown): input is Interaction {
  if (!input || typeof input !== "object" || !("event" in input)) return false;
  const { event } = input;
  if (typeof event !== "string" || !Object.hasOwn(SALES_EVENT_TYPES, event)) return false;
  if (event === "concern" || event === "action") {
    return Object.keys(input).length === 2 && "concern" in input && isSalesConcern(input.concern);
  }
  return Object.keys(input).length === 1;
}

export function trackSalesEvent(event: SalesEvent, concern?: SalesConcern): void {
  const data = concern === undefined ? { event } : { event, concern };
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
