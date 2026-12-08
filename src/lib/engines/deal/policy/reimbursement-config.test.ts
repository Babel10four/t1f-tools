import { afterEach, describe, expect, it, vi } from "vitest";
import { exampleReimbursementPolicy } from "../../../../../tests/fixtures/reimbursement-test-policy";
import { readReimbursementConfig } from "./reimbursement-config.server";

const key = "T1F_REIMBURSEMENT_POLICY_V1";
afterEach(() => vi.unstubAllEnvs());

describe("private reimbursement configuration", () => {
  const example = exampleReimbursementPolicy;
  const alteredTier = (changes: Record<string, unknown>) => ({
    ...example, tiers: { ...example.tiers, "1": { ...example.tiers["1"], ...changes } },
  });
  it("only accepts supported and self-consistent configurations", () => {
    vi.stubEnv(key, JSON.stringify(example));
    expect(readReimbursementConfig()).toEqual(example);
    for (const broken of [
      { ...example, version: 999 },
      { ...example, unknown: true },
      { ...example, eligibleProgress: ["unknown"] },
      { ...example, eligibleLenders: [] },
      { ...example, termMonths: -1 },
      { ...example, tiers: {} },
      { ...example, tiers: { constructor: example.tiers["1"] } },
      alteredTier({ extra: {} }),
      alteredTier({ ltcPct: 101 }),
      alteredTier({ fundingShares: [-1] }),
      alteredTier({ fundingShares: [100, 100] }),
      alteredTier({ minInitial: NaN }),
      alteredTier({ maxTotal: Number.MAX_SAFE_INTEGER }),
      alteredTier({ maxTotal: 1 }),
    ]) {
      vi.stubEnv(key, JSON.stringify(broken));
      expect(readReimbursementConfig()).toBeUndefined();
    }
  });
});
