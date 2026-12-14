import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authCookieName, signSessionToken } from "@/lib/auth/session-token";
import { trackConversion, type ConversionEvent } from "@/lib/analytics/borrower-conversion";
import { trackFollowUp, trackSalesEvent } from "@/lib/analytics/sales-engagement";
import { trackSubmission, type SubmissionEvent } from "@/lib/analytics/submission";
import { POST } from "./route";

const save = vi.hoisted(() => vi.fn());
vi.mock("@/db/client", () => ({
  getDb: () => ({ insert: () => ({ values: save }) }),
}));

let cookie: string;
beforeEach(async () => {
  vi.stubEnv("AUTH_SECRET", "synthetic-session-for-engagement-tests");
  cookie = authCookieName() + "=" + await signSessionToken("user", "sample-session");
});
afterEach(() => {
  save.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function post(payload: unknown, headers?: Record<string, string>) {
  return POST(new Request("https://example.test/api/deal/engagement", {
    method: "POST",
    headers: { cookie, "content-type": "application/json", ...headers },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  }));
}

describe("Borrower Submission Assistant engagement", () => {
  it("saves one grouped document list and flag per check, and no details for copies", async () => {
    const transport = vi.fn().mockResolvedValue(new Response());
    vi.stubGlobal("fetch", transport);
    const events: SubmissionEvent[] = [
      { event: "submissionCheck", missing: ["formation", "agreement"], review: true },
      { event: "submissionCheck", missing: [], review: false },
      { event: "submissionEmail" },
      { event: "submissionHandoff" },
    ];
    for (const data of events) trackSubmission(data);
    expect(transport).toHaveBeenCalledTimes(events.length);
    for (const [url, init] of transport.mock.calls) {
      expect(url).toBe("/api/deal/engagement");
      expect(init).toMatchObject({ method: "POST", keepalive: true });
      expect((await post(init.body)).status).toBe(204);
    }
    expect(save.mock.calls.map(([row]) => [row.eventType, row.metadata])).toEqual([
      ["submission_check_completed", { missing: ["agreement", "formation"], review: true }],
      ["submission_check_completed", { missing: [], review: false }],
      ["submission_email_copied", {}],
      ["submission_handoff_copied", {}],
    ]);
    for (const [row] of save.mock.calls) {
      expect(row).toMatchObject({ toolKey: "borrower_submission", role: "user", status: "success" });
    }
  });

  it("rejects extra fields, text, internal checks, repeats and malformed flags before posting and on receipt", async () => {
    const transport = vi.fn();
    vi.stubGlobal("fetch", transport);
    const check = { event: "submissionCheck", missing: ["agreement"], review: true };
    for (const invalid of [
      { ...check, name: "Alex" }, { ...check, date: "2099-01-06" }, { ...check, review: "true" },
      { ...check, missing: "agreement" }, { ...check, missing: ["agreement", "agreement"] },
      { ...check, missing: ["bank", "entityNameMismatch"] }, { ...check, missing: ["constructor"] },
      { ...check, missing: [{ id: "agreement" }] }, { ...check, missing: [null] },
      { event: "submissionCheck", missing: [] }, { event: "submissionCheck", review: false },
      { event: "submissionEmail", text: "Private email" }, { event: "submissionHandoff", role: "user" },
    ]) {
      trackSubmission(invalid as SubmissionEvent);
      expect((await post(invalid)).status).toBe(400);
    }
    expect(transport).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it("excludes admin activity and anonymous checks, without breaking the tool when analytics fails", async () => {
    const sample = { event: "submissionCheck", missing: [], review: true } satisfies SubmissionEvent;
    expect((await post(sample, { cookie: "" })).status).toBe(401);
    const admin = authCookieName() + "=" + await signSessionToken("admin", "admin-test");
    expect((await post(sample, { cookie: admin })).status).toBe(204);
    expect((await post({ event: "submissionEmail" }, { cookie: admin })).status).toBe(204);
    expect((await post({ event: "submissionHandoff" }, { cookie: admin })).status).toBe(204);
    expect(save).not.toHaveBeenCalled();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(trackSubmission(sample)).toBeUndefined();
    save.mockRejectedValue(new Error("offline"));
    expect((await post(sample)).status).toBe(204);
  });
});

describe("No Deal Yet engagement", () => {
  it("sends only choices and a first-topic flag, using a separate key from term sheets", async () => {
    const transport = vi.fn().mockResolvedValue(new Response());
    vi.stubGlobal("fetch", transport);
    const events: ConversionEvent[] = [
      { event: "topic", topic: "noDeal", first: true },
      { event: "topic", topic: "later", first: false },
      { event: "prepared", outcome: "pending" },
      { event: "email", outcome: "ready" },
      { event: "note", outcome: "approved" },
      { event: "task", outcome: "later" },
      { event: "request", outcome: "proof" },
    ];
    for (const event of events) trackConversion(event);
    expect(transport).toHaveBeenCalledTimes(events.length);
    for (const [url, init] of transport.mock.calls) {
      expect(url).toBe("/api/deal/engagement");
      expect((await post(init.body)).status).toBe(204);
    }
    expect(save.mock.calls.map(([row]) => [row.eventType, row.metadata])).toEqual([
      ["no_deal_topic_selected", { topic: "noDeal", first: true }],
      ["no_deal_topic_selected", { topic: "later", first: false }],
      ["no_deal_follow_up_prepared", { outcome: "pending" }],
      ["no_deal_email_copied", { outcome: "ready" }],
      ["no_deal_crm_note_copied", { outcome: "approved" }],
      ["no_deal_task_copied", { outcome: "later" }],
      ["no_deal_internal_request_copied", { outcome: "proof" }],
    ]);
    for (const [row] of save.mock.calls) {
      expect(row).toMatchObject({ toolKey: "no_deal", role: "user", sessionId: "sample-session", status: "success" });
    }
  });

  it("rejects borrower details, extra fields and invalid combinations before sending and on receipt", async () => {
    const transport = vi.fn();
    vi.stubGlobal("fetch", transport);
    for (const invalid of [
      { event: "topic", topic: "noDeal" }, { event: "topic", topic: "proof", first: "true" },
      { event: "topic", topic: "constructor", first: true }, { event: "email", outcome: "toString" },
      { event: "topic", topic: "info", first: false, name: "Sample" },
      { event: "prepared", outcome: "later", date: "2027-01-15" },
      { event: "email", outcome: "ready", text: "Sample" }, { event: "request", outcome: "pending" },
      { event: "task", outcome: "noDeal", role: "admin" }, { event: "note", outcome: "other" },
    ]) {
      trackConversion(invalid as ConversionEvent);
      expect((await post(invalid)).status).toBe(400);
    }
    expect(transport).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it("excludes admins and unauthenticated requests and does not block reps if tracking fails", async () => {
    const sample = { event: "prepared", outcome: "ready" } as const;
    expect((await post(sample, { cookie: "" })).status).toBe(401);
    expect((await post(sample, { "content-length": "257" })).status).toBe(413);
    const admin = authCookieName() + "=" + await signSessionToken("admin", "admin-test");
    expect((await post(sample, { cookie: admin })).status).toBe(204);
    expect(save).not.toHaveBeenCalled();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(trackConversion(sample)).toBeUndefined();
    save.mockRejectedValue(new Error("offline"));
    expect((await post(sample)).status).toBe(204);
  });
});

describe("Term Sheet engagement", () => {
  it("accepts only valid rep sessions; admin activity is ignored", async () => {
    const payload = { event: "compared" };
    expect((await post(payload, { cookie: "" })).status).toBe(401);
    expect((await post(payload, { cookie: authCookieName() + "=invalid" })).status).toBe(401);
    expect((await post(payload, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await post(payload, { "content-type": "text/plain" })).status).toBe(415);
    cookie = authCookieName() + "=" + await signSessionToken("admin", "admin-test");
    expect((await post(payload)).status).toBe(204);
    expect((await post({ event: "followUp", objective: "initial", firstForQuote: true })).status).toBe(204);
    for (const event of ["quoted", "crm", "competitor"]) expect((await post({ event })).status).toBe(204);
    expect(save).not.toHaveBeenCalled();
  });

  it("rejects malformed payloads, extra fields and unrecognized or mismatched codes", async () => {
    for (const invalid of [
      "{", [], null, { event: "session_login" }, { event: "constructor" },
      { event: "action" }, { event: "concern", concern: "toString" },
      { event: "concern", concern: "borrower text" }, { event: "selected", concern: "rate" },
      { event: "compared", role: "user" }, { event: "action", concern: "draw", address: "example" },
      { event: "crm", text: "Waiting for contract" }, { event: "quoted", id: "x" },
      { event: "competitor", amount: 200000 }, { event: "competitor", concern: "rate" },
      { event: "followUp" }, { event: "followUp", objective: "cash" },
      { event: "followUp", objective: "toString", firstForQuote: true },
      { event: "followUp", objective: "cash", firstForQuote: "true" },
      { event: "followUp", objective: "ready", firstForQuote: false, message: "private" },
      { event: "followUp", objective: "rate", firstForQuote: true },
      { event: "followUp", objective: "ready", firstForQuote: true, items: ["Contract"] },
    ]) {
      expect((await post(invalid)).status).toBe(400);
    }
    expect(save).not.toHaveBeenCalled();
  });

  it("sends only allowlisted actions and topics, with role and session determined by the server", async () => {
    const transport = vi.fn().mockResolvedValue(new Response());
    vi.stubGlobal("fetch", transport);
    trackSalesEvent("compared");
    trackSalesEvent("selected");
    trackSalesEvent("exported");
    trackSalesEvent("concern", "short");
    trackSalesEvent("action", "short");
    expect(transport).toHaveBeenCalledTimes(5);
    for (const [url, init] of transport.mock.calls) {
      expect(url).toBe("/api/deal/engagement");
      expect(init).toMatchObject({ method: "POST", keepalive: true });
      expect((await post(init.body)).status).toBe(204);
    }
    expect(save.mock.calls.map(([row]) => [row.eventType, row.metadata])).toEqual([
      ["term_sheet_options_compared", {}],
      ["term_sheet_alternative_selected", {}],
      ["term_sheet_exported_after_comparison", {}],
      ["term_sheet_concern_selected", { concern: "short" }],
      ["term_sheet_concern_action", { concern: "short" }],
    ]);
    expect(save.mock.calls[0][0]).toMatchObject({
      role: "user", sessionId: "sample-session", toolKey: "term_sheet", status: "success",
    });
  });

  it("accepts only event codes, follow-up type and first-copy flag for post-quote actions", async () => {
    const transport = vi.fn().mockResolvedValue(new Response());
    vi.stubGlobal("fetch", transport);
    trackSalesEvent("quoted");
    trackSalesEvent("competitor");
    trackSalesEvent("crm");
    const objectives = ["initial", "ready", "shopping", "cash", "reminder"] as const;
    for (const objective of objectives) trackFollowUp(objective, objective === "initial");
    expect(transport).toHaveBeenCalledTimes(8);
    for (const [, init] of transport.mock.calls) {
      expect((await post(init.body)).status).toBe(204);
    }
    expect(save.mock.calls.map(([row]) => [row.eventType, row.metadata])).toEqual([
      ["term_sheet_quote_ready", {}],
      ["term_sheet_competitor_compared", {}],
      ["term_sheet_crm_note_copied", {}],
      ...objectives.map(objective => ["term_sheet_follow_up_copied", { objective, firstForQuote: objective === "initial" }]),
    ]);
  });

  it("does not propagate network or database failures into the quote workflow", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(trackSalesEvent("compared")).toBeUndefined();
    expect(trackFollowUp("reminder", false)).toBeUndefined();
    save.mockRejectedValue(new Error("offline"));
    expect((await post({ event: "selected" })).status).toBe(204);
  });
});
