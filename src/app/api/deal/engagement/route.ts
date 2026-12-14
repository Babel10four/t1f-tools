import { SALES_EVENT_TYPES } from "@/lib/analytics/constants";
import { ANALYZE_TOOL_KEYS } from "@/lib/analytics/kpi-semantics";
import { logPlatformEvent } from "@/lib/analytics/log-event";
import { isSalesInteraction } from "@/lib/analytics/sales-engagement";
import { getSessionPayloadFromRequest } from "@/lib/auth/session-server";

export async function POST(req: Request) {
  const session = await getSessionPayloadFromRequest(req).catch(() => null);
  if (!session) return new Response(null, { status: 401 });
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return new Response(null, { status: 415 });
  }
  if (Number(req.headers.get("content-length")) > 256) {
    return new Response(null, { status: 413 });
  }
  const payload: unknown = await req.json().catch(() => null);
  if (!isSalesInteraction(payload)) return new Response(null, { status: 400 });

  // Exclude admin testing. The client does not await this request, but keep the
  // handler alive until the existing best-effort database write has settled.
  if (session.role === "user") {
    await logPlatformEvent({
      req,
      eventType: SALES_EVENT_TYPES[payload.event],
      toolKey: ANALYZE_TOOL_KEYS.termSheetPreview,
      route: "/api/deal/engagement",
      status: "success",
      metadata: payload.event === "followUp"
        ? { objective: payload.objective, firstForQuote: payload.firstForQuote }
        : "concern" in payload ? { concern: payload.concern } : {},
    });
  }
  return new Response(null, { status: 204 });
}
