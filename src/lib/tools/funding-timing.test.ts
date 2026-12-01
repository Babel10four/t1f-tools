import { describe, expect, it } from "vitest";
import {
  computeFundingTiming, createEmptyFundingTimingInputs, parseFundingMoney,
  type FundingTimingInputs,
} from "./funding-timing";

function example(): FundingTimingInputs {
  const input = createEmptyFundingTimingInputs();
  input.purchasePrice = "200000";
  input.rehabBudget = "50000";
  input.cutoff = { date: "2026-12-04", time: "15:00", utcOffset: "-06:00" };
  input.t1f = { acquisition: "180000", financedHoldback: "50000", closesByCutoff: true, earlyRehabChoice: "confirmed_amount", earlyRehabAmount: "15000" };
  input.other = { acquisition: "184000", financedHoldback: "50000", closesByCutoff: true, earlyRehabChoice: "confirmed_none", earlyRehabAmount: "" };
  return input;
}

describe("purchase funding and timing comparison", () => {
  it("keeps independently entered acquisition, holdback, commitment and cutoff amounts separate", () => {
    const result = computeFundingTiming(example());
    expect(result.issues).toEqual([]);
    expect(result.cutoff).toEqual({ status: "known", iso: "2026-12-04T15:00:00-06:00" });
    expect(result.t1f.acquisition).toEqual({ status: "known", cents: 18_000_000 });
    expect(result.other.acquisition).toEqual({ status: "known", cents: 18_400_000 });
    expect(result.t1f.earlyRehab).toEqual({ status: "known", cents: 1_500_000 });
    expect(result.other.earlyRehab).toEqual({ status: "known", cents: 0 });
    expect(result.t1f.byCutoff.cents).toBe(19_500_000);
    expect(result.other.byCutoff.cents).toBe(18_400_000);
    expect(result.t1f.remainingHoldback.cents).toBe(3_500_000);
    expect(result.other.remainingHoldback.cents).toBe(5_000_000);
    expect(result.t1f.totalCommitment.cents).toBe(23_000_000);
    expect(result.other.totalCommitment.cents).toBe(23_400_000);
    expect(result.t1f.purchaseGap.cents).toBe(2_000_000);
    expect(result.other.purchaseGap.cents).toBe(1_600_000);
    expect(result.t1f.acquisitionPercent).toBe(90);
    expect(result.t1f.byCutoffPercent).toBe(97.5);
    expect(result.deltas.acquisition.cents).toBe(400_000);
    expect(result.deltas.byCutoff.cents).toBe(-1_100_000);
  });

  it("reports an exact timing tie without changing the different acquisition amounts", () => {
    const input = example();
    input.other.earlyRehabChoice = "confirmed_amount";
    input.other.earlyRehabAmount = "11000";
    const result = computeFundingTiming(input);
    expect(result.deltas.byCutoff).toEqual({ status: "known", cents: 0 });
    expect(result.deltas.acquisition.cents).toBe(400_000);
  });

  it("keeps unknown early rehab separate from confirmed none", () => {
    const input = example();
    input.other.earlyRehabChoice = "not_confirmed";
    const result = computeFundingTiming(input);
    expect(result.other.earlyRehab.status).toBe("unknown");
    expect(result.other.byCutoff.status).toBe("unknown");
    expect(result.other.remainingHoldback.status).toBe("unknown");
    expect(result.deltas.byCutoff.status).toBe("unknown");
    expect(result.other.totalCommitment.cents).toBe(23_400_000);
    expect(result.deltas.acquisition.cents).toBe(400_000);
  });

  it("accepts an optional shared budget and unequal independently entered holdbacks", () => {
    const input = example();
    input.rehabBudget = "";
    input.other.financedHoldback = "40000";
    const result = computeFundingTiming(input);
    expect(result.issues).toEqual([]);
    expect(result.rehabBudget.status).toBe("unknown");
    expect(result.other.totalCommitment.cents).toBe(22_400_000);
    expect(result.t1f.totalCommitment.cents).toBe(23_000_000);
  });

  it("does not assume a closing confirmation or cutoff from another offer", () => {
    const input = example();
    input.other.closesByCutoff = false;
    const result = computeFundingTiming(input);
    expect(result.t1f.byCutoff.cents).toBe(19_500_000);
    expect(result.other.byCutoff.status).toBe("unknown");
    expect(result.deltas.byCutoff.status).toBe("unknown");
    expect(result.deltas.acquisition.cents).toBe(400_000);
  });

  it("does not show positive rehab as available before this offer's closing is attested", () => {
    const input = example();
    input.t1f.closesByCutoff = false;
    const result = computeFundingTiming(input);
    expect(result.t1f.earlyRehab.status).toBe("unknown");
    expect(result.t1f.earlyRehab.cents).toBeNull();
    expect(result.t1f.earlyRehabStatus).toBe("not_confirmed");
    expect(result.t1f.byCutoff.status).toBe("unknown");
    expect(result.t1f.remainingHoldback.status).toBe("unknown");
    expect(result.t1f.totalCommitment.cents).toBe(23_000_000);
    expect(result.other.earlyRehab.cents).toBe(0);
  });

  it.each(["date", "time", "utcOffset"] as const)("requires the explicit shared cutoff %s", (key) => {
    const input = example();
    input.cutoff[key] = "";
    const result = computeFundingTiming(input);
    expect(result.cutoff.status).toBe("unknown");
    expect(result.t1f.earlyRehab.status).toBe("unknown");
    expect(result.t1f.earlyRehab.cents).toBeNull();
    expect(result.t1f.earlyRehabStatus).toBe("not_confirmed");
    expect(result.t1f.byCutoff.status).toBe("unknown");
    expect(result.other.byCutoff.status).toBe("unknown");
    expect(result.other.earlyRehab).toEqual({ status: "known", cents: 0 });
  });

  it.each([
    { date: "2026-02-29", time: "15:00", utcOffset: "-06:00", path: "cutoff.date" },
    { date: "2026-12-04", time: "24:00", utcOffset: "-06:00", path: "cutoff.time" },
    { date: "2026-12-04", time: "15:00", utcOffset: "America/Chicago", path: "cutoff.utcOffset" },
  ])("rejects invalid cutoff data without a local timezone fallback: %j", ({ path, ...cutoff }) => {
    const input = example();
    input.cutoff = cutoff;
    const result = computeFundingTiming(input);
    expect(result.cutoff.status).toBe("invalid");
    expect(result.t1f.earlyRehab.status).toBe("invalid");
    expect(result.t1f.earlyRehab.cents).toBeNull();
    expect(result.t1f.byCutoff.status).toBe("invalid");
    expect(result.issues.some((issue) => issue.path === path)).toBe(true);
  });

  it("validates leap days using the entered fixed offset without the machine clock", () => {
    const input = example();
    input.cutoff = { date: "2028-02-29", time: "00:01", utcOffset: "+05:45" };
    expect(computeFundingTiming(input).cutoff).toEqual({ status: "known", iso: "2028-02-29T00:01:00+05:45" });
  });

  it("allows explicit no early rehab when holdback is unknown without inventing a commitment", () => {
    const input = example();
    input.other.financedHoldback = "";
    const result = computeFundingTiming(input);
    expect(result.other.earlyRehab).toEqual({ status: "known", cents: 0 });
    expect(result.other.byCutoff.cents).toBe(18_400_000);
    expect(result.other.totalCommitment.status).toBe("unknown");
    expect(result.other.remainingHoldback.status).toBe("unknown");
  });

  it("labels a known zero holdback explicitly, without inferring a positive early amount", () => {
    const input = example();
    input.other.financedHoldback = "0";
    input.other.earlyRehabChoice = "not_confirmed";
    const result = computeFundingTiming(input);
    expect(result.other.earlyRehab).toEqual({ status: "known", cents: 0 });
    expect(result.other.earlyRehabStatus).toBe("zero_holdback");
    expect(result.other.byCutoff.cents).toBe(18_400_000);
  });

  it.each([
    { holdback: "0", amount: "1" },
    { holdback: "50000", amount: "50000.01" },
    { holdback: "", amount: "15000" },
    { holdback: "50000", amount: "0" },
    { holdback: "50000", amount: "" },
  ])("blocks contradictory or unsupported confirmed early rehab: %j", ({ holdback, amount }) => {
    const input = example();
    input.t1f.financedHoldback = holdback;
    input.t1f.earlyRehabAmount = amount;
    const result = computeFundingTiming(input);
    expect(result.t1f.earlyRehab.status).toBe("invalid");
    expect(result.t1f.byCutoff.status).toBe("invalid");
    expect(result.deltas.byCutoff.status).toBe("invalid");
  });

  it("blocks an entered positive amount that contradicts confirmed none", () => {
    const input = example();
    input.other.earlyRehabAmount = "100";
    const result = computeFundingTiming(input);
    expect(result.other.earlyRehab.status).toBe("invalid");
    expect(result.other.byCutoff.status).toBe("invalid");
  });

  it("does not silently clamp acquisition above purchase price or holdback above the shared budget", () => {
    const input = example();
    input.t1f.acquisition = "200000.01";
    input.other.financedHoldback = "50000.01";
    const result = computeFundingTiming(input);
    expect(result.t1f.acquisition.status).toBe("invalid");
    expect(result.t1f.purchaseGap.status).toBe("invalid");
    expect(result.other.financedHoldback.status).toBe("invalid");
    expect(result.other.byCutoff.status).toBe("invalid");
    expect(result.deltas.acquisition.status).toBe("invalid");
  });

  it("never defaults an unknown price or offer to zero, and rejects a zero purchase price", () => {
    const empty = computeFundingTiming(createEmptyFundingTimingInputs());
    expect(empty.purchasePrice.status).toBe("unknown");
    expect(empty.t1f.acquisition.status).toBe("unknown");
    expect(empty.t1f.totalCommitment.status).toBe("unknown");
    expect(empty.deltas.acquisition.status).toBe("unknown");
    const input = example();
    input.purchasePrice = "0";
    expect(computeFundingTiming(input).purchasePrice.status).toBe("invalid");
  });

  it("uses exact cents throughout additions, subtraction and comparison", () => {
    const input = example();
    input.purchasePrice = "0.30";
    input.rehabBudget = "0.30";
    input.t1f = { ...input.t1f, acquisition: "0.10", financedHoldback: "0.20", earlyRehabAmount: "0.20" };
    input.other = { ...input.other, acquisition: "0.20", financedHoldback: "0.10" };
    const result = computeFundingTiming(input);
    expect(result.t1f.totalCommitment.cents).toBe(30);
    expect(result.other.totalCommitment.cents).toBe(30);
    expect(result.t1f.byCutoff.cents).toBe(30);
    expect(result.t1f.purchaseGap.cents).toBe(20);
    expect(result.t1f.remainingHoldback.cents).toBe(0);
    expect(result.deltas.byCutoff.cents).toBe(-10);
  });

  it("rejects unsafe combined cent totals rather than rounding or overflowing", () => {
    const input = example();
    input.purchasePrice = "90071992547409.91";
    input.rehabBudget = "";
    input.t1f.acquisition = "90071992547409.91";
    input.t1f.financedHoldback = "0.01";
    input.t1f.earlyRehabAmount = "0.01";
    const result = computeFundingTiming(input);
    expect(result.t1f.totalCommitment.status).toBe("invalid");
    expect(result.t1f.byCutoff.status).toBe("invalid");
  });
});

describe("strict funding currency parser", () => {
  it.each(["1,23", "1.001", "-1", "NaN", "Infinity", "1e3", "+1", "90071992547409.92"])("rejects %s without coercing or rounding", (text) => {
    expect(parseFundingMoney(text).status).toBe("invalid");
  });

  it.each([
    ["$1,234.56", 123456], ["0", 0], [".50", 50], [" 12.3 ", 1230],
    ["90071992547409.91", Number.MAX_SAFE_INTEGER],
  ] as const)("parses %s exactly", (text, cents) => {
    expect(parseFundingMoney(text)).toEqual({ status: "known", cents });
  });

  it("retains unknowns and gives fresh independent inputs on reset", () => {
    expect(parseFundingMoney(" ")).toEqual({ status: "unknown", cents: null });
    const first = createEmptyFundingTimingInputs();
    first.t1f.acquisition = "1";
    expect(first.other.acquisition).toBe("");
    expect(createEmptyFundingTimingInputs().t1f.acquisition).toBe("");
  });

  it("rejects huge pasted integers before BigInt parsing, while allowing harmless leading zeros", () => {
    expect(parseFundingMoney("9".repeat(100_000)).status).toBe("invalid");
    expect(parseFundingMoney("0".repeat(100_000) + "1.01")).toEqual({ status: "known", cents: 101 });
  });
});
