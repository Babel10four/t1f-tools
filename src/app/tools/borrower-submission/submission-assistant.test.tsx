import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { formatLocalYmdLong } from "../shared/closing-date";
import { ITEMS, STAGES, type Answers } from "./checklist";
import { SubmissionAssistant } from "./submission-assistant";

const api = vi.fn<typeof fetch>();
const actions = () => api.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
const date = "2099-01-06";
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const value = (name: string) => screen.getByRole<HTMLTextAreaElement>("textbox", { name }).value;
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const sample: Answers = { application: "confirmed", formation: "confirmed", agreement: "missing", names: "review", bank: "confirmed", experience: "confirmed" };

function start(answers: Answers = sample) {
  click(STAGES.preparing);
  for (const [key, status] of Object.entries(answers)) change(ITEMS[key as keyof Answers], status);
  change("Follow-up date", date);
  click("Prepare next steps");
}

beforeEach(() => {
  vi.stubGlobal("fetch", api.mockReset().mockResolvedValue(new Response(null, { status: 204 })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("separates a missing operating agreement from a name discrepancy and regenerates a clean handoff", async () => {
  const user = userEvent.setup();
  const copy = vi.spyOn(navigator.clipboard, "writeText");
  const confirm = vi.spyOn(window, "confirm");
  const saved = vi.spyOn(Storage.prototype, "setItem");
  render(<SubmissionAssistant />);
  start();
  expect(screen.getByRole("heading", { name: "2 items need attention" })).toBeVisible();
  const edited = value("Email message").replace("Hi,", "Hi Alex,");
  expect(edited).toContain("operating agreement");
  expect(edited).not.toMatch(/entity|formation|bank|internal|underwriting/i);
  change("Email message", edited);
  await user.click(button("Copy subject"));
  expect(copy).toHaveBeenLastCalledWith(value("Email subject"));
  await user.click(button("Copy message"));
  expect(copy).toHaveBeenLastCalledWith(edited);
  click("Phone script");
  expect(value("Phone script")).toContain("operating agreement");
  expect(value("Phone script")).not.toMatch(/entity|Alex|discrepancy/i);
  click("HubSpot note");
  expect(value("HubSpot note")).toContain("Internal review: Entity name consistency");
  await user.click(button("Copy note"));
  expect(copy).toHaveBeenLastCalledWith(value("HubSpot note"));
  click("Follow-up task");
  expect(value("Follow-up task")).toContain(formatLocalYmdLong(date));
  expect(value("Follow-up task")).toMatch(/AE:.*Loan expert:/);
  click("Loan expert handoff");
  expect(value("Loan expert handoff")).toContain("reconcile the entity names");
  expect(value("Loan expert handoff")).not.toContain("Alex");
  confirm.mockReturnValueOnce(false);
  click("Edit checklist");
  click("Borrower email");
  expect(value("Email message")).toBe(edited);
  confirm.mockReturnValueOnce(true);
  click("Edit checklist");
  expect(screen.queryByText("Copy message")).toBeNull();
  expect(screen.getByLabelText(ITEMS.agreement)).toHaveValue("missing");
  change(ITEMS.agreement, "confirmed");
  change(ITEMS.names, "confirmed");
  click("Prepare next steps");
  expect(screen.getByText("No open items on this checklist")).toBeVisible();
  expect(screen.queryByText("Borrower email")).toBeNull();
  expect(screen.queryByText("Phone script")).toBeNull();
  expect(value("Loan expert handoff")).toContain("Outstanding from borrower: None");
  expect(value("Loan expert handoff")).not.toMatch(/Alex|reconcile|resolve/i);
  await user.click(button("Copy handoff"));
  expect(copy).toHaveBeenLastCalledWith(value("Loan expert handoff"));
  expect(saved).not.toHaveBeenCalled();
  for (const [url, init] of api.mock.calls) {
    expect(url).toBe("/api/deal/engagement");
    expect(init?.method).toBe("POST");
  }
  expect(actions()).toEqual([
    { event: "submissionCheck", missing: ["agreement"], review: true },
    { event: "submissionEmail" },
    { event: "submissionCheck", missing: [], review: false },
    { event: "submissionHandoff" },
  ]);
});

it("keeps questions internal, invalidates drafts on change, and avoids recounting a date-only revision", () => {
  render(<SubmissionAssistant />);
  start({ ...sample, agreement: "confirmed" });
  expect(screen.queryByText("Borrower email")).not.toBeInTheDocument();
  expect(screen.queryByText("Copy message")).not.toBeInTheDocument();
  click("Edit checklist");
  expect(screen.queryByText("Copy handoff")).not.toBeInTheDocument();
  change("Follow-up date", "2099-01-07");
  click("Prepare next steps");
  expect(value("Loan expert handoff")).toContain(formatLocalYmdLong("2099-01-07"));
  expect(actions()).toEqual([{ event: "submissionCheck", missing: [], review: true }]);
});

it("blocks unreviewed items and stale dates and distinguishes waiting from final review", () => {
  render(<SubmissionAssistant />);
  click(STAGES.waiting);
  change("Follow-up date", date);
  expect(button("Prepare next steps")).toBeDisabled();
  expect(screen.queryByLabelText("Email message")).not.toBeInTheDocument();
  for (const key of Object.keys(sample)) change(ITEMS[key as keyof Answers], "confirmed");
  expect(screen.queryByText("Prepare next steps")).not.toBeInTheDocument();
  click("Continue to pre-submission review");
  change("Follow-up date", "2001-01-01");
  expect(screen.getByRole("alert")).toHaveTextContent("today or a future");
  expect(button("Prepare next steps")).toBeDisabled();
  expect(api).not.toHaveBeenCalled();
  change("Follow-up date", date);
  click("Prepare next steps");
  expect(value("Loan expert handoff")).toContain(STAGES.preparing);
});

it("clears the previous application when the rep changes stage or starts another borrower", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  render(<SubmissionAssistant />);
  start();
  click("Edit checklist");
  click("Change stage");
  click(STAGES.underwriting);
  expect(screen.getByLabelText(ITEMS.agreement)).toHaveValue("");
  expect(screen.getByLabelText("Follow-up date")).toHaveValue(date);
  expect(screen.getByLabelText(ITEMS.other)).toBeVisible();
  click("New borrower");
  await waitFor(() => expect(screen.getByRole("heading", { name: "Where is the application?" })).toHaveFocus());
  click(STAGES.sent);
  expect(button("Prepare next steps")).toBeDisabled();
  expect(screen.getByLabelText("Follow-up date")).toHaveValue("");
  change("Follow-up date", date);
  click("Prepare next steps");
  expect(value("Email message")).not.toMatch(/operating agreement/i);
  change("Email message", "Synthetic borrower");
  click("New borrower");
  expect(screen.queryByDisplayValue("Synthetic borrower")).toBeNull();
  expect(button("New borrower")).toBeDisabled();
});

it("selects text for manual copy without recording a failed copy", async () => {
  const user = userEvent.setup();
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Denied"));
  render(<SubmissionAssistant />);
  start();
  await user.click(button("Copy message"));
  expect(await screen.findByText(/Clipboard unavailable/)).toBeVisible();
  expect(screen.getByLabelText("Email message")).toHaveFocus();
  change("Email message", " ");
  expect(button("Copy message")).toBeDisabled();
  expect(actions()).toHaveLength(1);
});
