import type { LoanStructure } from "@/lib/tools/pricing-comparison";

// The cost panel, clipboard formats, and comparison PDF use the same method names.
export const loanDurationLabel = "Loan duration (months)";
export const interestMethodLabel = "Interest method";
export const interestMethods = {
  non_dutch: {
    label: "Draw (non-Dutch)",
    help: "Interest applies to the acquisition advance and rehab dollars actually drawn.",
  },
  dutch: {
    label: "Dutch (modeled estimate)",
    help: "This comparison estimates interest on the full commitment plus estimated rehab draws. Check the actual interest basis against the offer.",
  },
} satisfies Record<LoanStructure, { label: string; help: string }>;
