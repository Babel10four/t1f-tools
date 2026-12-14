import { describe, expect, it } from "vitest";
import { SALES_ALTERNATIVE_TOOL_KEY, SALES_EVENT_TYPES as types } from "./constants";
import { resolveAnalyzeAnalyticsContext } from "./resolve-analyze-context";
import { isTermSheetPreviewKpiEvent } from "./kpi-semantics";
import { summarizeSales } from "./sales-summary";

describe("sales reporting", () => {
  it("does not count engagement or alternative calculations as ordinary preview runs", () => {
    expect(isTermSheetPreviewKpiEvent(resolveAnalyzeAnalyticsContext(SALES_ALTERNATIVE_TOOL_KEY))).toBe(false);
    for (const eventType of Object.values(types)) {
      expect(isTermSheetPreviewKpiEvent({ eventType, toolKey: "term_sheet" })).toBe(false);
    }
  });

  it("counts comparisons, selections, exports and ranked topics independently", () => {
    expect(summarizeSales([
      { eventType: types.compared, concern: null, count: 5 },
      { eventType: types.selected, concern: null, count: 3 },
      { eventType: types.exported, concern: null, count: 4 },
      { eventType: types.concern, concern: "short", count: 2 },
      { eventType: types.concern, concern: "rate", count: 4 },
      { eventType: types.action, concern: "rate", count: 1 },
      { eventType: types.concern, concern: "unknown", count: 33 },
      { eventType: "deal_analyze_run", concern: null, count: 40 },
    ])).toEqual({
      compared: 5, selected: 3, exported: 4, concerns: 6, actions: 1, rate: 17,
      quoted: 0, firstCopies: 0, followUps: 0, followUpRate: null, objectives: [], competitor: 0, crm: 0,
      topics: [
        { label: "Lower rate elsewhere", selections: 4, actions: 1 },
        { label: "Requested vs. quoted", selections: 2, actions: 0 },
      ],
    });
  });

  it("counts each copied message by objective but only first copies toward quote follow-through", () => {
    const copy = { eventType: types.followUp, objective: "ready", firstForQuote: true, count: 1 };
    expect(summarizeSales([
      { eventType: types.quoted, count: 3 },
      { eventType: types.competitor, count: 2 },
      { eventType: types.crm, count: 4 },
      copy, { ...copy, firstForQuote: false, count: 2 },
      { ...copy, objective: "shopping" },
      { ...copy, objective: "invalid", count: 99 },
      { ...copy, firstForQuote: null, count: 99 },
      { eventType: types.selected, count: 1 },
    ])).toMatchObject({
      quoted: 3, firstCopies: 2, followUps: 4, followUpRate: 67, competitor: 2, crm: 4,
      compared: 0, selected: 1, exported: 0, concerns: 0, actions: 0, topics: [],
      objectives: [
        { label: "Ready to move forward", copies: 3 },
        { label: "Shopping another lender", copies: 1 },
      ],
    });
  });

  it("does not claim an activity rate when there are no quotes or more first copies than quotes", () => {
    const copy = { eventType: types.followUp, objective: "initial", firstForQuote: true, count: 2 };
    const quote = { eventType: types.quoted, count: 1 };
    expect(summarizeSales([quote]).followUpRate).toBe(0);
    expect(summarizeSales([copy]).followUpRate).toBeNull();
    expect(summarizeSales([copy, quote]).followUpRate).toBeNull();
  });

  it("distinguishes zero follow-through from missing or inconsistent counts", () => {
    const selection = { eventType: types.concern, concern: "cash", count: 1 };
    expect(summarizeSales([]).rate).toBeNull();
    expect(summarizeSales([selection]).rate).toBe(0);
    expect(summarizeSales([selection, { eventType: types.action, concern: "draw", count: 1 }]).rate).toBeNull();
  });
});
