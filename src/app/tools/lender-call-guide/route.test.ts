import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { session } = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("@/lib/auth/session-server", () => ({ getSessionPayload: session }));

const guide = "https://t1f-lender-call-guide.example-team.chatgpt.site/";

afterEach(() => {
  vi.unstubAllEnvs();
  session.mockReset();
});

describe("lender call guide shortcut", () => {
  it("requires sign-in even when the destination is configured", async () => {
    vi.stubEnv("T1F_LENDER_CALL_GUIDE_URL", guide);
    session.mockResolvedValue(null);
    const response = await GET();
    expect(response.headers.get("location")).toBe("/login?next=%2Ftools%2Flender-call-guide");
  });

  it.each(["user", "admin"])("opens only the configured guide for %s", async role => {
    session.mockResolvedValue({ role });
    vi.stubEnv("T1F_LENDER_CALL_GUIDE_URL", guide);
    const response = await GET();
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(guide);
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it.each([
    undefined, "", "http://t1f-lender-call-guide.example.chatgpt.site",
    "https://other.example.chatgpt.site", "https://t1f-lender-call-guide.example.chatgpt.site.invalid",
    guide + "editor", guide + "?key=test", guide + "#private",
  ])("rejects a missing or unsafe destination: %s", async value => {
    session.mockResolvedValue({ role: "user" });
    vi.stubEnv("T1F_LENDER_CALL_GUIDE_URL", value);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("location")).toBeNull();
  });
});
