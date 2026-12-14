import { describe, expect, it } from "vitest";
import { DOCUMENTS } from "@/lib/tools/submission";
import { formatLocalYmdLong, todayLocalYmd } from "../shared/closing-date";
import { reviewFile, type Answers } from "./checklist";
import { buildDrafts, validFollowUp } from "./drafts";

const file: Answers = {
  application: "confirmed", agreement: "confirmed", formation: "confirmed",
  names: "confirmed", bank: "confirmed", experience: "confirmed",
};
const date = "2099-01-06";

describe("Submission checks", () => {
  it("requests only the application until it has been returned", () => {
    const check = reviewFile("sent", { ...file, agreement: "missing", bank: "review" });
    expect(check.missing).toEqual(["application"]);
    expect(check.internal).toEqual([]);
    const draft = buildDrafts(check, date)!;
    expect(draft.borrower?.email).toContain("application");
    expect(draft.borrower?.phone).not.toMatch(/agreement|statement|underwriting/i);
    expect(draft.task).toContain(formatLocalYmdLong(date));
  });

  it("does not mistake an unanswered, contradicted or all-skipped review for a clean one", () => {
    for (const check of [
      reviewFile("preparing", { ...file, bank: undefined }),
      reviewFile("preparing", { ...file, names: "missing" }),
      reviewFile("preparing", { ...file, application: "na" }),
      reviewFile("waiting", { ...file, application: "missing" }),
      reviewFile("waiting", file),
      reviewFile("underwriting", { ...Object.fromEntries(Object.keys(file).map(k => [k, "na"])), other: "na" }),
    ]) {
      expect(check.clean).toBe(false);
      expect(buildDrafts(check, date)).toBeNull();
    }
  });

  it("requires an actual, non-past follow-up date", () => {
    expect(validFollowUp(todayLocalYmd())).toBe(true);
    for (const invalid of ["", "2001-01-01", "2099-13-01", "2099-02-29", "2099-04-31", "01/01/2099"]) {
      expect(buildDrafts(reviewFile("preparing", file), invalid)).toBeNull();
    }
  });

  it("keeps ownership discrepancies internal unless the document itself is marked missing", () => {
    const partial = reviewFile("waiting", { ...file, bank: "review", names: "review", agreement: "missing" });
    const first = buildDrafts(partial, date)!;
    expect(partial.open).toBe(3);
    expect(partial.missing).toEqual(["agreement"]);
    expect(first.handoff).toContain("statement owner");
    expect(first.handoff).toContain("entity names");
    expect(first.borrower?.email).toContain("operating agreement");
    expect(first.borrower?.email).toContain("who can sign");
    expect(JSON.stringify(first.borrower)).not.toMatch(/statement|bank|entity|internal|EIN|Decipher/i);
    const second = buildDrafts(reviewFile("waiting", { ...file, bank: "missing" }), date)!;
    expect(second.borrower?.email).toContain("bank statements");
    expect(second.borrower?.phone).not.toMatch(/operating agreement|EIN/i);
  });

  it("handles an incomplete application, missing agreement and name discrepancy on the same file", () => {
    const application = { ...file, application: "missing", agreement: "missing", names: "review" } as const;
    const review = reviewFile("preparing", application);
    expect(review.open).toBe(3);
    const draft = buildDrafts(review, date)!;
    expect(draft.borrower?.email).toContain("Complete the borrower application");
    expect(draft.borrower?.email).toContain("Provide the operating agreement");
    expect(JSON.stringify(draft.borrower)).not.toMatch(/entity name|reconcile|link again/i);
    expect(draft.handoff).toContain("reconcile the entity names");
    const oneLeft = reviewFile("preparing", { ...file, application: "missing" });
    expect(buildDrafts(oneLeft, date)?.borrower?.email).not.toMatch(/agreement|link again/i);
    expect(buildDrafts(reviewFile("preparing", file), date)?.borrower).toBeNull();
  });

  it("lists each missing item but does not invent an underwriting request", () => {
    const check = reviewFile("underwriting", { ...file, other: "review", experience: "na", agreement: "missing", formation: "missing" });
    const draft = buildDrafts(check, date)!;
    expect(draft.borrower?.email).toContain(DOCUMENTS.formation.toLowerCase());
    expect(draft.borrower?.email).toContain(DOCUMENTS.agreement.toLowerCase());
    expect(JSON.stringify(draft.borrower)).not.toMatch(/experience|condition|underwriting/i);
    expect(draft.handoff).toContain("remaining Decipher condition");
    expect(draft.task).not.toContain("Entity/Guarantor Review");
    expect(buildDrafts(reviewFile("underwriting", { ...file, other: "confirmed" }), date)?.borrower).toBeNull();
  });

  it("gives internal-only guidance for flagged files and no stale prompts after resolution", () => {
    const flag = buildDrafts(reviewFile("preparing", { ...file, names: "review" }), date)!;
    expect(flag.borrower).toBeNull();
    expect(flag.handoff).toContain("Loan expert: Resolve");
    const clean = buildDrafts(reviewFile("preparing", file), date)!;
    expect(clean.borrower).toBeNull();
    expect(clean.handoff).toContain("Outstanding from borrower: None");
    expect(clean.handoff).toContain("Internal review: None");
    expect(clean.task).toContain("AE: Verify");
    expect(JSON.stringify(clean)).not.toMatch(/reconcile|approved|resolve|request and follow up/i);
  });
});
