import { SALES_ALTERNATIVE_TOOL_KEY } from "@/lib/analytics/sales-engagement";
import type { DealAnalyzeRequestV1 } from "@/lib/engines/deal/schemas/canonical-request";
import type { DealAnalyzeResponseV1 } from "@/lib/engines/deal/schemas/canonical-response";
import {
  buildDealAnalyzeRequest, type LoanAssistantFields, type LoanAssistantFlow,
} from "../loan-structuring-assistant/build-deal-analyze-request";
import { normalizedRefinanceFields, validateRefinanceFields } from "./refinance-entry";
import { technicalProblem, type QuoteProblem } from "./quote-problem";
import { apiProblem, buildProblem, hasQuoteEnvelope, singleFieldProblem, unsizedProblem } from "./standard-quote-problem";

/** The fields, canonical request and generated figures always travel together. */
export type StandardQuote = {
  fields: LoanAssistantFields;
  request: DealAnalyzeRequestV1;
  response: DealAnalyzeResponseV1;
};

export async function requestStandardQuote(
  flow: LoanAssistantFlow,
  fields: LoanAssistantFields,
  alternative?: { signal: AbortSignal },
): Promise<{ quote: StandardQuote } | { problem: QuoteProblem }> {
  if (flow === "refinance") {
    const issue = validateRefinanceFields(fields);
    if (issue) return { problem: singleFieldProblem(issue.key, issue.message) };
  }
  const inputs = flow === "refinance" ? normalizedRefinanceFields(fields) : fields;
  // The address is analytics-only. Do not log the property a second time for an alternative.
  const built = buildDealAnalyzeRequest(flow, alternative ? { ...inputs, collateralPropertyAddress: "" } : inputs);
  if (!built.ok) return { problem: buildProblem(built, fields) };
  try {
    const res = await fetch("/api/deal/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-T1F-Tool-Key": alternative ? SALES_ALTERNATIVE_TOOL_KEY : "term_sheet",
      },
      body: JSON.stringify(built.request),
      ...(alternative && { signal: alternative.signal }),
    });
    const parsed: unknown = await res.json().catch(() => undefined);
    if (res.status === 200 && hasQuoteEnvelope(parsed)) {
      const problem = unsizedProblem(parsed, flow, fields);
      if (problem) return { problem };
      if (alternative && parsed.loan.purpose !== flow) return { problem: technicalProblem };
      return { quote: { response: parsed, request: built.request, fields } };
    }
    return { problem: apiProblem(res.status, parsed, flow, fields) };
  } catch {
    return { problem: technicalProblem };
  }
}
