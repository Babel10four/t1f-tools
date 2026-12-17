import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { signSessionToken, authCookieName } from "@/lib/auth/session-token";

const { readMarket } = vi.hoisted(() => ({ readMarket: vi.fn() }));
vi.mock("@/lib/loan-calculator/market-snapshot", () => ({
  readMarketSnapshotForState: readMarket,
}));

async function request(state: string, authorized = true) {
  const token = authorized ? await signSessionToken("user", "fictional-test-session") : null;
  return new NextRequest("http://localhost/api/market/months-of-supply?state=" + state, {
    headers: token ? { Cookie: authCookieName() + "=" + token } : undefined,
  });
}

afterEach(() => vi.unstubAllEnvs());

describe("GET /api/market/months-of-supply", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-only-secret-at-least-thirty-two-characters");
    readMarket.mockReset();
  });

  it("returns the private state-scoped snapshot only for an authorized session", async () => {
    const data = {
      snapshot: { lastUpdated: "2026-12-03", dataThrough: "2026-11-30", sourceVersion: "v12.09.26" },
      cities: [{city: "Example Ridge, CO", monthsOfSupply: 5.2}],
    };
    readMarket.mockResolvedValue(data);
    const response = await GET(await request("co"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private, no-store");
    expect(await response.json()).toEqual(data);
    expect(readMarket).toHaveBeenCalledWith("CO");
  });

  it("rejects unauthenticated requests before reading private storage", async () => {
    expect((await GET(await request("CO", false))).status).toBe(401);
    expect(readMarket).not.toHaveBeenCalled();
  });

  it("rejects unsupported states before reading private storage", async () => {
    expect((await GET(await request("NY"))).status).toBe(400);
    expect(readMarket).not.toHaveBeenCalled();
  });

  it("does not serve a stale snapshot or reveal database details if storage fails", async () => {
    readMarket.mockRejectedValue(new Error("private storage details"));
    const response = await GET(await request("CO"));
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toContain("private, no-store");
    expect(JSON.stringify(await response.json())).not.toContain("private storage details");
  });
});
