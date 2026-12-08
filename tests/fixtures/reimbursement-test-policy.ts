// Invented test data, not an example of any lender's underwriting policy.
// Never imported by application code.
export const exampleReimbursementPolicy = {
  version: 1, windowDays: 97, termMonths: 14, minReserve: 2400,
  eligibleProgress: ["ongoing", "complete"], eligibleLenders: ["other"],
  tiers: {
    "1": { ltcPct: 61, arvPct: 58, minInitial: 40000, maxTotal: 960000,
      maxRehabPct: 140, minFico: 615, fundingShares: [0, 100] },
    "2": { ltcPct: 42, arvPct: 49, minInitial: 30000, maxTotal: 700000,
      maxRehabPct: 80, minFico: 631, fundingShares: [100] },
  },
};
