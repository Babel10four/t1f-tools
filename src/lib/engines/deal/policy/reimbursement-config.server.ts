import { env } from "node:process";

type Progress = "ongoing" | "complete";
type Lender = "t1f" | "other";
type ReimbursementTier = {
  ltcPct: number; arvPct: number; minInitial: number; maxTotal: number;
  maxRehabPct: number; minFico: number; fundingShares: number[];
};
type ReimbursementConfig = {
  version: 1; windowDays: number; termMonths: number; minReserve: number;
  eligibleProgress: Progress[]; eligibleLenders: Lender[];
  tiers: Record<string, ReimbursementTier>;
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const exact = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const integer = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const money = (v: unknown): v is number =>
  typeof v === "number" && v > 0 && Number.isSafeInteger(Math.round(v * 100)) && Math.round(v * 100) / 100 === v;
function list<T>(v: unknown, check: (item: unknown) => item is T): v is T[] {
  return Array.isArray(v) && v.length > 0 && v.length <= 101 && v.every(check) && new Set(v).size === v.length;
}
function isTier(value: unknown): value is ReimbursementTier {
  return isRecord(value) &&
    exact(value, ["ltcPct","arvPct","minInitial","maxTotal","maxRehabPct","minFico","fundingShares"]) &&
    integer(value.ltcPct, 1, 100) && integer(value.arvPct, 1, 100) &&
    money(value.minInitial) && money(value.maxTotal) && value.minInitial <= value.maxTotal &&
    integer(value.maxRehabPct, 1, 10_000) && integer(value.minFico, 300, 850) &&
    list(value.fundingShares, (n): n is number => integer(n, 0, 100));
}
function isConfig(value: unknown): value is ReimbursementConfig {
  if (!isRecord(value) || !exact(value, [
    "version","windowDays","termMonths","minReserve","eligibleProgress","eligibleLenders","tiers",
  ]) || value.version !== 1 || !integer(value.windowDays, 0, 36_525) ||
    !integer(value.termMonths, 1, 600) || !money(value.minReserve) ||
    !list(value.eligibleProgress, (v): v is Progress => v === "ongoing" || v === "complete") ||
    !list(value.eligibleLenders, (v): v is Lender => v === "t1f" || v === "other") ||
    !isRecord(value.tiers)) return false;
  const entries = Object.entries(value.tiers);
  return entries.length > 0 && entries.length <= 100 &&
    entries.every(([k, v]) => /^\d{1,2}$/.test(k) && isTier(v) &&
      (!v.fundingShares.some(s => s > 0) || v.maxTotal - v.minInitial >= (value.minReserve as number)));
}

// Called inside authenticated server analysis, not in client code or at build time.
// Missing, invalid, and unsupported configurations all fail identically. Never log the payload.
export function readReimbursementConfig(): ReimbursementConfig | undefined {
  const raw = env.T1F_REIMBURSEMENT_POLICY_V1;
  if (!raw || raw.length > 32_768) return;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isConfig(parsed) ? parsed : undefined;
  } catch { return undefined; }
}
