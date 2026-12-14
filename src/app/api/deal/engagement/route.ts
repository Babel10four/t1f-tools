import { isConversionEvent } from "@/lib/analytics/borrower-conversion";
import {
  CONVERSION_EVENT_TYPES,
  CONVERSION_TOOL_KEY,
  SALES_EVENT_TYPES,
  SUBMISSION_EVENT_TYPES,
  SUBMISSION_TOOL_KEY,
} from "@/lib/analytics/constants";
import { ANALYZE_TOOL_KEYS } from "@/lib/analytics/kpi-semantics";
import { logPlatformEvent } from "@/lib/analytics/log-event";
import { isSalesInteraction } from "@/lib/analytics/sales-engagement";
import { isSubmissionEvent } from "@/lib/analytics/submission";
import { getSessionPayloadFromRequest } from "@/lib/auth/session-server";

function engagement(payload: unknown) {
  if (isSubmissionEvent(payload)) {
    return {
      eventType: SUBMISSION_EVENT_TYPES[payload.event],
      toolKey: SUBMISSION_TOOL_KEY,
      metadata: payload.event === "submissionCheck"
        ? { missing: [...payload.missing].sort(), review: payload.review }
        : {},
    };
  }
  if (isConversionEvent(payload)) {
    return {
      eventType: CONVERSION_EVENT_TYPES[payload.event],
      toolKey: CONVERSION_TOOL_KEY,
      metadata: payload.event === "topic"
        ? { topic: payload.topic, first: payload.first }
        : { outcome: payload.outcome },
    };
  }
  if (isSalesInteraction(payload)) {
    return {
      eventType: SALES_EVENT_TYPES[payload.event],
      toolKey: ANALYZE_TOOL_KEYS.termSheetPreview,
      metadata: payload.event === "followUp"
        ? { objective: payload.objective, firstForQuote: payload.firstForQuote }
        : "concern" in payload ? { concern: payload.concern } : {},
    };
  }
}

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
  const action = engagement(await req.json().catch(() => null));
  if (!action) return new Response(null, { status: 400 });

  // Exclude admin testing. The client does not await this request, but keep the
  // handler alive until the existing best-effort database write has settled.
  if (session.role === "user") {
    await logPlatformEvent({
      req,
      ...action,
      route: "/api/deal/engagement",
      status: "success",
    });
  }
  return new Response(null, { status: 204 });
}
