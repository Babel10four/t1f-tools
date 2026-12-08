import type { DealAnalyzeRequestV1 } from "@/lib/engines/deal/schemas/canonical-request";
import type { DealAnalyzeResponseV1 } from "@/lib/engines/deal/schemas/canonical-response";
import { TERM_SHEET_DISCLAIMER_DETAILS } from "@/lib/tools/disclaimer-copy";
import { formatNoteRatePercentDisplay } from "../pricing-calculator/pricing-display";
import type { TermSheetLocalMetadata } from "./term-sheet-types";

export type DelayedPurchasePreviewProps = {
  request: DealAnalyzeRequestV1;
  response: DealAnalyzeResponseV1;
  metadata: TermSheetLocalMetadata;
};

type Row = { label: string; value: string };
export type DelayedPurchaseDocument = {
  title: string;
  sections: { heading: string; rows: Row[]; note?: string }[];
  disclosures: readonly string[];
};

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const known = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
const money = (n: number) => dollars.format(n);
const cents = (n: number) => Math.round(n * 100);
const row = (label: string, value: string): Row => ({ label, value });

// Format the engine's result, not another estimate. No rate, points, or proceeds fallback.
export function buildDelayedPurchaseDocument({
  request, response, metadata,
}: DelayedPurchasePreviewProps): DelayedPurchaseDocument | null {
  const { loan, pricing } = response;
  const { amount, acquisitionLoanAmount: initial, rehabLoanAmount: rehab, delayedPurchaseCostBasis: basis } = loan;
  const payoff = request.deal.payoffAmount;
  const arv = request.property?.arv;
  if (request.programContext?.scenario !== "delayed_purchase_rehab" ||
      request.deal.purpose !== "refinance" || loan.purpose !== "refinance" ||
      (pricing.status !== "indicative" && pricing.status !== "complete") ||
      !known(amount) || amount <= 0 || !known(initial) || !known(rehab) ||
      !known(basis) || basis <= 0 || !known(arv) || arv <= 0 || !known(payoff) ||
      cents(initial) + cents(rehab) !== cents(amount)) return null;

  const netCents = cents(initial) - cents(payoff);
  const metadataRows = [
    row("Property", metadata.propertyLabel.trim()),
    row("Borrower", metadata.counterpartyLabel.trim()),
    row("Deal label", metadata.internalDealLabel.trim()),
    row("Prepared by", metadata.preparedBy.trim()),
    row("Prepared date", metadata.preparedDate.trim()),
  ].filter((item) => item.value !== "");

  return {
    title: "Indicative delayed-purchase term sheet",
    sections: [
      ...(metadataRows.length ? [{ heading: "Deal details", rows: metadataRows }] : []),
      { heading: "Funding breakdown", rows: [
        row("Initial loan funds at closing", money(initial)),
        row("Existing loan payoff", money(payoff)),
        row(netCents < 0 ? "Cash needed toward payoff, before fees" : "Proceeds after payoff, before fees", money(Math.abs(netCents) / 100)),
        row("Future rehab reserve", money(rehab)),
        row("Total loan amount", money(amount)),
      ], note: "Only the initial funds are available toward payoff at closing. The rehab reserve is for future draws. Figures above exclude fees, interest and third-party charges." },
      { heading: "Sizing basis", rows: [
        row("Documented cost basis", money(basis)),
        row("After-repair value (ARV)", money(arv)),
        ...(known(loan.initialLtcPercent) ? [row("Initial funds / cost basis", formatNoteRatePercentDisplay(loan.initialLtcPercent))] : []),
        ...(known(loan.arvLtv) ? [row("Total loan / ARV", formatNoteRatePercentDisplay(loan.arvLtv))] : []),
      ] },
      { heading: "Indicative terms", rows: [
        row("Loan duration", loan.termMonths !== null ? `${loan.termMonths} months` : "Not quoted"),
        row("Note rate", known(pricing.noteRatePercent) ? formatNoteRatePercentDisplay(pricing.noteRatePercent) : "Not quoted"),
        ...(known(pricing.noteRatePercent) ? [row("Est. monthly interest on initial funds", money(initial * pricing.noteRatePercent / 100 / 12))] : []),
        row("Origination points", known(loan.originationPointsPercent) ? formatNoteRatePercentDisplay(loan.originationPointsPercent) : "Not quoted"),
        row("Flat lender fee", known(loan.originationFlatFee) ? money(loan.originationFlatFee) : "Not quoted"),
        ...(known(pricing.discountPoints) ? [row("Discount points", String(pricing.discountPoints))] : []),
      ] },
    ],
    disclosures: [
      ...TERM_SHEET_DISCLAIMER_DETAILS,
      "Not a rate lock. Final terms also depend on borrower exposure, portfolio limits and review of the rehab scope and feasibility.",
    ],
  };
}

export function delayedPurchaseDocumentText(doc: DelayedPurchaseDocument): string {
  return [
    "Tier One Funding", doc.title,
    ...doc.sections.flatMap(({ heading, rows, note }) => [
      "", heading, ...rows.map((r) => `${r.label}: ${r.value}`), ...(note ? [note] : []),
    ]),
    "", ...doc.disclosures,
  ].join("\n");
}
