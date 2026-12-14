import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authCookieName, signSessionToken } from "@/lib/auth/session-token";
import { trackSalesEvent } from "@/lib/analytics/sales-engagement";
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

describe("Term Sheet engagement", () => {
  it("accepts only valid rep sessions; admin activity is ignored", async () => {
    const payload = { event: "compared" };
    expect((await post(payload, { cookie: "" })).status).toBe(401);
    expect((await post(payload, { cookie: authCookieName() + "=invalid" })).status).toBe(401);
    expect((await post(payload, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await post(payload, { "content-type": "text/plain" })).status).toBe(415);
    cookie = authCookieName() + "=" + await signSessionToken("admin", "admin-test");
    expect((await post(payload)).status).toBe(204);
    expect(save).not.toHaveBeenCalled();
  });

  it("rejects malformed payloads, extra fields and unrecognized or mismatched codes", async () => {
    for (const invalid of [
      "{", [], null, { event: "session_login" }, { event: "constructor" },
      { event: "action" }, { event: "concern", concern: "toString" },
      { event: "concern", concern: "borrower text" }, { event: "selected", concern: "rate" },
      { event: "compared", role: "user" }, { event: "action", concern: "draw", address: "example" },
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

  it("does not propagate network or database failures into the quote workflow", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(trackSalesEvent("compared")).toBeUndefined();
    save.mockRejectedValue(new Error("offline"));
    expect((await post({ event: "selected" })).status).toBe(204);
  });
});
