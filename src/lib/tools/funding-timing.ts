/** Manual purchase-offer comparison. No policy, pricing, clocks, or persisted state. */
export type FundingMoneyValue =
  | { status: "known"; cents: number }
  | { status: "unknown" | "invalid"; cents: null; message?: string };

export type EarlyRehabChoice = "not_confirmed" | "confirmed_none" | "confirmed_amount";

export type FundingTimingOfferInput = {
  acquisition: string;
  financedHoldback: string;
  closesByCutoff: boolean;
  earlyRehabChoice: EarlyRehabChoice;
  earlyRehabAmount: string;
};

export type FundingTimingInputs = {
  purchasePrice: string;
  rehabBudget: string;
  cutoff: { date: string; time: string; utcOffset: string };
  t1f: FundingTimingOfferInput;
  other: FundingTimingOfferInput;
};

export type FundingTimingIssue = { path: string; message: string };

export type FundingTimingOfferResult = {
  acquisition: FundingMoneyValue;
  financedHoldback: FundingMoneyValue;
  earlyRehab: FundingMoneyValue;
  byCutoff: FundingMoneyValue;
  totalCommitment: FundingMoneyValue;
  purchaseGap: FundingMoneyValue;
  remainingHoldback: FundingMoneyValue;
  acquisitionPercent: number | null;
  byCutoffPercent: number | null;
  earlyRehabStatus: EarlyRehabChoice | "zero_holdback" | "invalid";
  closesByCutoff: boolean;
};

export type FundingTimingResult = {
  purchasePrice: FundingMoneyValue;
  rehabBudget: FundingMoneyValue;
  cutoff: { status: "known" | "unknown" | "invalid"; iso: string | null };
  t1f: FundingTimingOfferResult;
  other: FundingTimingOfferResult;
  /** Signed Other minus T1F dollar differences; zero means a tie, never a savings claim. */
  deltas: { acquisition: FundingMoneyValue; byCutoff: FundingMoneyValue };
  issues: FundingTimingIssue[];
};

/** Fixed offsets only. The caller must choose the offset applicable to the entered date. */
export const FUNDING_TIMING_UTC_OFFSETS = [
  "-12:00", "-11:00", "-10:00", "-09:30", "-09:00", "-08:00", "-07:00",
  "-06:00", "-05:00", "-04:00", "-03:30", "-03:00", "-02:00", "-01:00",
  "+00:00", "+01:00", "+02:00", "+03:00", "+03:30", "+04:00", "+04:30",
  "+05:00", "+05:30", "+05:45", "+06:00", "+06:30", "+07:00", "+08:00",
  "+08:45", "+09:00", "+09:30", "+10:00", "+10:30", "+11:00", "+12:00",
  "+12:45", "+13:00", "+13:45", "+14:00",
] as const;

export function createEmptyFundingTimingInputs(): FundingTimingInputs {
  const offer = (): FundingTimingOfferInput => ({
    acquisition: "", financedHoldback: "", closesByCutoff: false,
    earlyRehabChoice: "not_confirmed", earlyRehabAmount: "",
  });
  return {
    purchasePrice: "", rehabBudget: "", cutoff: { date: "", time: "", utcOffset: "" },
    t1f: offer(), other: offer(),
  };
}

const MAX_CENTS = BigInt(Number.MAX_SAFE_INTEGER);
const known = (cents: number): FundingMoneyValue => ({ status: "known", cents });
const unknown = (message?: string): FundingMoneyValue => ({ status: "unknown", cents: null, ...(message ? { message } : {}) });
const invalid = (message: string): { status: "invalid"; cents: null; message: string } => ({ status: "invalid", cents: null, message });

/** Parse dollars without binary floating-point multiplication or rounding. */
export function parseFundingMoney(raw: string): FundingMoneyValue {
  if (typeof raw !== "string") return invalid("Enter a dollar amount with no more than two decimal places.");
  const text = raw.trim();
  if (!text) return unknown();
  const match = /^\$?(?:(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?|\.(\d{1,2}))$/.exec(text);
  if (!match) return invalid("Enter a non-negative dollar amount with no more than two decimal places.");
  const whole = (match[1] ?? "0").replaceAll(",", "").replace(/^0+/, "") || "0";
  const fraction = (match[2] ?? match[3] ?? "").padEnd(2, "0");
  // Reject oversized pasted integers before asking BigInt to parse them. Leading
  // zeros carry no value and do not make a valid small amount overflow this guard.
  if (whole.length > 14) return invalid("This dollar amount is too large to compare exactly.");
  const cents = BigInt(whole) * BigInt(100) + BigInt(fraction);
  if (cents > MAX_CENTS) return invalid("This dollar amount is too large to compare exactly.");
  return known(Number(cents));
}

function arithmetic(a: FundingMoneyValue, b: FundingMoneyValue, subtract = false): FundingMoneyValue {
  if (a.status === "invalid") return invalid(a.message ?? "Correct the related amount.");
  if (b.status === "invalid") return invalid(b.message ?? "Correct the related amount.");
  if (a.status !== "known" || b.status !== "known") return unknown();
  const cents = BigInt(a.cents) + (subtract ? -BigInt(b.cents) : BigInt(b.cents));
  if (cents > MAX_CENTS || cents < -MAX_CENTS) return invalid("The combined amount is too large to compare exactly.");
  return known(Number(cents));
}

function percentage(amount: FundingMoneyValue, price: FundingMoneyValue): number | null {
  if (amount.status !== "known" || price.status !== "known" || price.cents <= 0) return null;
  const numerator = BigInt(amount.cents) * BigInt(10_000);
  const denominator = BigInt(price.cents);
  return Number((numerator + denominator / BigInt(2)) / denominator) / 100;
}

function parseCutoff(input: FundingTimingInputs["cutoff"], issues: FundingTimingIssue[]): FundingTimingResult["cutoff"] {
  let hasInvalid = false;
  const problem = (path: string, message: string) => {
    issues.push({ path, message });
    hasInvalid = true;
  };
  if (input.date) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.date);
    if (!match) problem("cutoff.date", "Enter a valid cutoff date.");
    else {
      const [year, month, day] = match.slice(1).map(Number);
      const date = new Date(0);
      date.setUTCFullYear(year, month - 1, day);
      if (year < 1 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
        problem("cutoff.date", "Enter a valid cutoff date.");
      }
    }
  }
  if (input.time && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input.time)) {
    problem("cutoff.time", "Enter a cutoff time in 24-hour HH:mm format.");
  }
  if (input.utcOffset && !(FUNDING_TIMING_UTC_OFFSETS as readonly string[]).includes(input.utcOffset)) {
    problem("cutoff.utcOffset", "Choose an explicit fixed UTC offset for the cutoff.");
  }
  if (hasInvalid) return { status: "invalid", iso: null };
  if (!input.date || !input.time || !input.utcOffset) return { status: "unknown", iso: null };
  return { status: "known", iso: `${input.date}T${input.time}:00${input.utcOffset}` };
}

export function computeFundingTiming(input: FundingTimingInputs): FundingTimingResult {
  const issues: FundingTimingIssue[] = [];
  const checkedMoney = (raw: string, path: string) => {
    const value = parseFundingMoney(raw);
    if (value.status === "invalid") issues.push({ path, message: value.message! });
    return value;
  };
  let purchasePrice = checkedMoney(input.purchasePrice, "purchasePrice");
  if (purchasePrice.status === "known" && purchasePrice.cents === 0) {
    purchasePrice = invalid("Purchase price must be greater than zero.");
    issues.push({ path: "purchasePrice", message: purchasePrice.message! });
  }
  const rehabBudget = checkedMoney(input.rehabBudget, "rehabBudget");
  const cutoff = parseCutoff(input.cutoff, issues);

  function offer(raw: FundingTimingOfferInput, side: "t1f" | "other"): FundingTimingOfferResult {
    let acquisition = checkedMoney(raw.acquisition, `${side}.acquisition`);
    let financedHoldback = checkedMoney(raw.financedHoldback, `${side}.financedHoldback`);
    const reject = (path: string, message: string) => {
      issues.push({ path: `${side}.${path}`, message });
      return invalid(message);
    };
    if (acquisition.status === "known" && purchasePrice.status === "known" && acquisition.cents > purchasePrice.cents) {
      acquisition = reject("acquisition", "Acquisition funds cannot exceed the purchase price. Check the acquisition/rehab split.");
    }
    if (financedHoldback.status === "known" && rehabBudget.status === "known" && financedHoldback.cents > rehabBudget.cents) {
      financedHoldback = reject("financedHoldback", "Financed holdback cannot exceed the entered shared rehab budget.");
    } else if (rehabBudget.status === "invalid" && financedHoldback.status !== "invalid") {
      financedHoldback = invalid("Correct the shared rehab budget before comparing rehab funding.");
    }

    let earlyRehab: FundingMoneyValue;
    let earlyRehabStatus: FundingTimingOfferResult["earlyRehabStatus"] = raw.earlyRehabChoice;
    if (raw.earlyRehabChoice === "confirmed_amount") {
      earlyRehab = checkedMoney(raw.earlyRehabAmount, `${side}.earlyRehabAmount`);
      if (earlyRehab.status !== "invalid") {
        if (earlyRehab.status !== "known" || earlyRehab.cents <= 0) {
          earlyRehab = reject("earlyRehabAmount", "Enter a positive confirmed rehab amount, or choose confirmed none.");
        } else if (financedHoldback.status !== "known") {
          earlyRehab = reject("financedHoldback", "Enter a valid financed holdback before confirming rehab available by the cutoff.");
        } else if (earlyRehab.cents > financedHoldback.cents) {
          earlyRehab = reject("earlyRehabAmount", "Confirmed rehab available by the cutoff cannot exceed the financed holdback.");
        }
      }
    } else if (raw.earlyRehabChoice === "confirmed_none") {
      const amount = parseFundingMoney(raw.earlyRehabAmount);
      earlyRehab = amount.status === "invalid" || (amount.status === "known" && amount.cents !== 0)
        ? reject("earlyRehabAmount", "Confirmed none conflicts with the entered rehab amount. Clear the amount or confirm it explicitly.")
        : known(0);
    } else if (raw.earlyRehabChoice === "not_confirmed") {
      if (financedHoldback.status === "known" && financedHoldback.cents === 0) {
        earlyRehab = known(0);
        earlyRehabStatus = "zero_holdback";
      } else earlyRehab = unknown("Rehab available by the cutoff has not been confirmed.");
    } else {
      earlyRehab = reject("earlyRehabAmount", "Choose whether rehab availability by the cutoff is confirmed.");
    }
    if (earlyRehab.status === "known" && earlyRehab.cents > 0) {
      if (cutoff.status === "invalid") {
        earlyRehab = invalid("Correct the shared cutoff before confirming rehab availability.");
      } else if (cutoff.status !== "known" || raw.closesByCutoff !== true) {
        earlyRehab = unknown("A complete cutoff and this offer's closing-by-cutoff confirmation are required for positive rehab availability.");
        earlyRehabStatus = "not_confirmed";
      }
    }
    if (earlyRehab.status === "invalid") earlyRehabStatus = "invalid";

    let byCutoff = arithmetic(acquisition, earlyRehab);
    if (financedHoldback.status === "invalid") byCutoff = invalid(financedHoldback.message!);
    if (purchasePrice.status === "invalid") byCutoff = invalid("Correct the purchase price before comparing available funds.");
    if (cutoff.status === "invalid") byCutoff = invalid("Correct the shared cutoff date, time, and UTC offset.");
    if (byCutoff.status !== "invalid" && (purchasePrice.status !== "known" || cutoff.status !== "known" || raw.closesByCutoff !== true)) {
      byCutoff = unknown("A complete cutoff and this offer's closing-by-cutoff confirmation are required.");
    }
    const totalCommitment = arithmetic(acquisition, financedHoldback);
    const purchaseGap = arithmetic(purchasePrice, acquisition, true);
    const remainingHoldback = arithmetic(financedHoldback, earlyRehab, true);
    for (const [key, value] of Object.entries({ totalCommitment, byCutoff, remainingHoldback })) {
      if (value.status === "invalid" && value.message === "The combined amount is too large to compare exactly.") {
        issues.push({ path: `${side}.${key}`, message: value.message });
      }
    }
    return {
      acquisition, financedHoldback, earlyRehab, byCutoff, totalCommitment, purchaseGap, remainingHoldback,
      acquisitionPercent: percentage(acquisition, purchasePrice), byCutoffPercent: percentage(byCutoff, purchasePrice),
      earlyRehabStatus, closesByCutoff: raw.closesByCutoff === true,
    };
  }

  const t1f = offer(input.t1f, "t1f");
  const other = offer(input.other, "other");
  const acquisitionDelta = purchasePrice.status === "known"
    ? arithmetic(other.acquisition, t1f.acquisition, true)
    : purchasePrice.status === "invalid" ? invalid("Correct the purchase price before comparing acquisition funds.") : unknown();
  return {
    purchasePrice, rehabBudget, cutoff, t1f, other,
    deltas: { acquisition: acquisitionDelta, byCutoff: arithmetic(other.byCutoff, t1f.byCutoff, true) }, issues,
  };
}
