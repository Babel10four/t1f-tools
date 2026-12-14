import { SALES_EVENT_TYPES } from "./constants";
import { isSalesConcern, SALES_CONCERNS, type SalesConcern } from "./sales-engagement";

type Group = { eventType: string; concern: string | null; count: number };

/** Aggregate clicks, not distinct deals, rep identities or borrower claims. */
export function summarizeSales(rows: Group[]) {
  const totals = { compared: 0, selected: 0, exported: 0, concerns: 0, actions: 0 };
  const topics = new Map<SalesConcern, { label: string; selections: number; actions: number }>();
  for (const { eventType, concern, count } of rows) {
    if (eventType === SALES_EVENT_TYPES.compared) totals.compared += count;
    if (eventType === SALES_EVENT_TYPES.selected) totals.selected += count;
    if (eventType === SALES_EVENT_TYPES.exported) totals.exported += count;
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
  return { ...totals, rate, topics: ranked };
}
