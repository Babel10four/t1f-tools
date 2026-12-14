import { SALES_EVENT_TYPES } from "./constants";
import {
  FOLLOW_UP_TYPES, isFollowUpType, isSalesConcern, SALES_CONCERNS,
  type FollowUpType, type SalesConcern,
} from "./sales-engagement";

type Group = {
  eventType: string;
  count: number;
  concern?: string | null;
  objective?: string | null;
  firstForQuote?: boolean | null;
};

/** Aggregate clicks, not distinct deals, rep identities or borrower claims. */
export function summarizeSales(rows: Group[]) {
  const totals = {
    compared: 0, selected: 0, exported: 0, concerns: 0, actions: 0,
    quoted: 0, followUps: 0, firstCopies: 0, competitor: 0, crm: 0,
  };
  const byObjective = new Map<FollowUpType, number>();
  const topics = new Map<SalesConcern, { label: string; selections: number; actions: number }>();
  for (const { eventType, concern, count, objective, firstForQuote } of rows) {
    if (eventType === SALES_EVENT_TYPES.compared) totals.compared += count;
    if (eventType === SALES_EVENT_TYPES.selected) totals.selected += count;
    if (eventType === SALES_EVENT_TYPES.exported) totals.exported += count;
    if (eventType === SALES_EVENT_TYPES.quoted) totals.quoted += count;
    if (eventType === SALES_EVENT_TYPES.competitor) totals.competitor += count;
    if (eventType === SALES_EVENT_TYPES.crm) totals.crm += count;
    if (eventType === SALES_EVENT_TYPES.followUp && isFollowUpType(objective) && typeof firstForQuote === "boolean") {
      totals.followUps += count;
      if (firstForQuote) totals.firstCopies += count;
      byObjective.set(objective, (byObjective.get(objective) ?? 0) + count);
    }
    if (!isSalesConcern(concern)) continue;
    const topic = topics.get(concern) ?? { label: SALES_CONCERNS[concern], selections: 0, actions: 0 };
    if (eventType === SALES_EVENT_TYPES.concern) {
      topic.selections += count;
      totals.concerns += count;
    } else if (eventType === SALES_EVENT_TYPES.action) {
      topic.actions += count;
      totals.actions += count;
    } else continue;
    topics.set(concern, topic);
  }
  const ranked = Array.from(topics.values()).sort(
    (a, b) => b.selections - a.selections || a.label.localeCompare(b.label),
  );
  // A selection and its action may straddle the window, or an event may be lost.
  const rate = totals.concerns && ranked.every((t) => t.actions <= t.selections)
    ? Math.round(100 * totals.actions / totals.concerns)
    : null;
  const followUpRate = totals.quoted && totals.firstCopies <= totals.quoted
    ? Math.round(100 * totals.firstCopies / totals.quoted)
    : null;
  const objectives = Array.from(byObjective, ([type, copies]) => ({ label: FOLLOW_UP_TYPES[type], copies }))
    .sort((a, b) => b.copies - a.copies || a.label.localeCompare(b.label));
  return { ...totals, rate, topics: ranked, followUpRate, objectives };
}
