import { OUTCOMES, TOPICS, type Outcome, type Topic } from "@/lib/tools/no-deal";
import { CONVERSION_EVENT_TYPES } from "./constants";
import { postEngagement } from "./post-engagement";

export type ConversionEvent =
  | { event: "topic"; topic: Topic; first: boolean }
  | { event: Exclude<keyof typeof CONVERSION_EVENT_TYPES, "topic">; outcome: Outcome };

export function isTopic(value: unknown): value is Topic {
  return typeof value === "string" && Object.hasOwn(TOPICS, value);
}

export function isOutcome(value: unknown): value is Outcome {
  return typeof value === "string" && Object.hasOwn(OUTCOMES, value);
}

// Check both before transmission and at the API. Never include a draft, name or date.
export function isConversionEvent(input: unknown): input is ConversionEvent {
  if (!input || typeof input !== "object" || !("event" in input)) return false;
  const { event } = input;
  if (typeof event !== "string" || !Object.hasOwn(CONVERSION_EVENT_TYPES, event)) return false;
  if (event === "topic") {
    return Object.keys(input).length === 3 && "topic" in input && isTopic(input.topic) &&
      "first" in input && typeof input.first === "boolean";
  }
  return Object.keys(input).length === 2 && "outcome" in input && isOutcome(input.outcome) &&
    (event !== "request" || input.outcome === "proof");
}

export function trackConversion(data: ConversionEvent): void {
  if (isConversionEvent(data)) postEngagement(data);
}
