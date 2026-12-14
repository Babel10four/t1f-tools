import { TOPICS, type Topic } from "@/lib/tools/no-deal";
import { isOutcome, isTopic } from "./borrower-conversion";
import { CONVERSION_EVENT_TYPES as events } from "./constants";

type Group = {
  eventType: string;
  count: number;
  topic?: string | null;
  first?: boolean | null;
  outcome?: string | null;
};

export function summarizeConversion(rows: Group[]) {
  const totals = { uses: 0, prepared: 0, invitations: 0, emails: 0, notes: 0, tasks: 0, requests: 0 };
  const byTopic = new Map<Topic, number>();
  for (const { eventType, topic, first, outcome, count } of rows) {
    if (eventType === events.topic && isTopic(topic) && typeof first === "boolean") {
      if (first) totals.uses += count;
      byTopic.set(topic, (byTopic.get(topic) ?? 0) + count);
    }
    if (!isOutcome(outcome)) continue;
    if (eventType === events.prepared) totals.prepared += count;
    if (eventType === events.email) {
      totals.emails += count;
      if (outcome === "ready") totals.invitations += count;
    }
    if (eventType === events.note) totals.notes += count;
    if (eventType === events.task) totals.tasks += count;
    if (eventType === events.request && outcome === "proof") totals.requests += count;
  }
  const topics = Array.from(byTopic, ([key, selections]) => ({ label: TOPICS[key], selections }))
    .sort((a, b) => b.selections - a.selections || a.label.localeCompare(b.label));
  return { ...totals, topics };
}
