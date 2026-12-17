import type { NextRequest } from "next/server";
import { authCookieName, verifySessionToken } from "@/lib/auth/session-token";
import { readMarketSnapshotForState } from "@/lib/loan-calculator/market-snapshot";
import { SUPPORTED_STATES } from "@/lib/loan-calculator/rules";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(request: NextRequest) {
  const session = await verifySessionToken(request.cookies.get(authCookieName())?.value);
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers });
  }

  const state = new URL(request.url).searchParams.get("state")?.toUpperCase() ?? "";
  if (!SUPPORTED_STATES.includes(state as (typeof SUPPORTED_STATES)[number])) {
    return Response.json({ error: "Choose a supported state." }, { status: 400, headers });
  }

  try {
    const data = await readMarketSnapshotForState(state);
    if (data) return Response.json(data, { headers });
  } catch {
    // Never substitute a prior version or return details from private storage.
  }
  return Response.json(
    { error: "Current market data is unavailable. Confirm with the current workbook." },
    { status: 503, headers },
  );
}
