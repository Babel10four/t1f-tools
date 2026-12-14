import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OUTCOMES, TOPICS, type Outcome } from "@/lib/tools/no-deal";
import { formatLocalYmdLong, todayLocalYmd } from "../shared/closing-date";
import { buildFollowUp } from "./follow-up";
import { GUIDES } from "./call-guides";
import { NoDealAssistant } from "./no-deal-assistant";

const day = "2099-01-06";
const due = formatLocalYmdLong(day);
const button = (name: string) => screen.getByRole("button", { name });
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(button(name));
const post = vi.fn<typeof fetch>();
const events = () => post.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));

function prepare(outcome: Outcome) {
  change("Call outcome", outcome);
  change("Follow-up date", day);
  click("Prepare follow-up");
}

beforeEach(() => {
  vi.stubGlobal("fetch", post.mockReset().mockResolvedValue(new Response(null, { status: 204 })));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("turns a timing objection into an application invitation, note and dated task, tracking only choices and copies", async () => {
  const user = userEvent.setup();
  const copy = vi.spyOn(navigator.clipboard, "writeText");
  render(<NoDealAssistant />);
  await user.click(button(TOPICS.later));
  expect(screen.getByRole("heading", { name: "Pre-approval call guide" })).toHaveFocus();
  for (const prompt of Object.values(GUIDES.later)) expect(screen.getByText(prompt)).toBeVisible();
  click("Edit talking points");
  change("What to ask", "Private call prompt");
  click("Done editing");
  expect(screen.getByText("Private call prompt")).toBeVisible();
  prepare("ready");
  expect(screen.getByRole("heading", { name: "Smart Next Steps" })).toHaveFocus();
  const initial = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Email message" }).value;
  expect(initial).toContain("application link");
  expect(initial).not.toMatch(/Private|next year|HubSpot/);
  const edited = initial.replace("Hi,", "Hi Alex,");
  change("Email message", edited);
  await user.click(button("Copy subject"));
  expect(await screen.findByText("Subject copied.")).toBeVisible();
  await user.click(button("Copy message"));
  expect(copy).toHaveBeenLastCalledWith(edited);
  click("HubSpot note");
  const note = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "HubSpot note" }).value;
  expect(note).toContain(TOPICS.later);
  expect(note).toContain(OUTCOMES.ready);
  expect(note).toContain(due);
  expect(note).not.toMatch(/Alex|Private/);
  change("HubSpot note", note + " Internal edit");
  await user.click(button("Copy note"));
  expect(copy).toHaveBeenLastCalledWith(note + " Internal edit");
  click("Follow-up task");
  await user.click(button("Copy task"));
  expect(copy).toHaveBeenLastCalledWith(expect.stringContaining("Due: " + due));
  click("Borrower email");
  expect(screen.getByLabelText("Email message")).toHaveValue(edited);
  for (const [url, init] of post.mock.calls) {
    expect(url).toBe("/api/deal/engagement");
    expect(init?.method).toBe("POST");
  }
  expect(events()).toEqual([
    { event: "topic", topic: "later", first: true },
    { event: "prepared", outcome: "ready" },
    { event: "email", outcome: "ready" },
    { event: "note", outcome: "ready" },
    { event: "task", outcome: "ready" },
  ]);
});

it("supports direct post-call use but requires an outcome and a real non-past date", () => {
  render(<NoDealAssistant />);
  expect(button("Prepare follow-up")).toBeDisabled();
  change("Call outcome", "later");
  for (const value of ["", "2099-02-31", "2020-01-02"]) {
    change("Follow-up date", value);
    expect(button("Prepare follow-up")).toBeDisabled();
  }
  expect(screen.getByRole("alert")).toHaveTextContent("today or a future date");
  expect(post).not.toHaveBeenCalled();
  change("Follow-up date", todayLocalYmd());
  click("Prepare follow-up");
  expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Email message" }).value).toContain(formatLocalYmdLong(todayLocalYmd()));
  click("HubSpot note");
  expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "HubSpot note" }).value).not.toContain("Conversation topic");
  expect(events()).toEqual([{ event: "prepared", outcome: "later" }]);
});

it("personalizes a dated check-in without letting an earlier objection override a new call outcome", () => {
  const followUp = buildFollowUp("lender", "later", day);
  expect(followUp.email).toContain("second option alongside your current lender");
  expect(followUp.email).toContain(due);
  expect(buildFollowUp("lender", "ready", day).email).not.toContain("current lender");
});

it("keeps proof of funds internal and separate from the borrower response", async () => {
  const user = userEvent.setup();
  const copy = vi.spyOn(navigator.clipboard, "writeText");
  render(<NoDealAssistant />);
  click(TOPICS.proof);
  prepare("proof");
  expect(screen.getByText(/not a proof of funds letter/)).toBeVisible();
  change("Loan expert request", "Internal review only");
  await user.click(button("Copy request"));
  expect(copy).toHaveBeenCalledWith("Internal review only");
  expect(events().at(-1)).toEqual({ event: "request", outcome: "proof" });
  click("Borrower email");
  const email = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Email message" }).value;
  expect(email).toContain("review your request");
  expect(email).not.toMatch(/Internal|approved|guarantee|letter/i);
});

it("never counts a blocked or empty copy", async () => {
  const user = userEvent.setup();
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("blocked"));
  render(<NoDealAssistant />);
  prepare("pending");
  await user.click(button("Copy message"));
  expect(await screen.findByText(/Clipboard unavailable/)).toBeVisible();
  expect(screen.getByLabelText("Email message")).toHaveFocus();
  change("Email message", " ");
  expect(button("Copy message")).toBeDisabled();
  expect(events()).toEqual([{ event: "prepared", outcome: "pending" }]);
});

it("counts a first topic once, protects edits, and clears the previous conversation before restarting", async () => {
  const confirm = vi.spyOn(window, "confirm");
  render(<NoDealAssistant />);
  click(TOPICS.info);
  click("Edit talking points");
  change("What to ask", "Ask about email");
  click("Change topic");
  confirm.mockReturnValueOnce(false);
  click(TOPICS.lender);
  click("Back to guide");
  expect(screen.getByText("Ask about email")).toBeVisible();
  click("Change topic");
  confirm.mockReturnValueOnce(true);
  click(TOPICS.lender);
  expect(screen.queryByText("Ask about email")).not.toBeInTheDocument();
  prepare("approved");
  change("Email subject", "Edited subject");
  confirm.mockReturnValueOnce(false);
  click("Change details");
  expect(screen.getByLabelText("Email subject")).toHaveValue("Edited subject");
  confirm.mockReturnValueOnce(true);
  click("Change details");
  expect(screen.getByLabelText("Call outcome")).toHaveValue("approved");
  prepare("noDeal");
  expect(screen.getByLabelText("Email subject")).not.toHaveValue("Edited subject");
  confirm.mockReturnValueOnce(true);
  click("New conversation");
  await waitFor(() => expect(screen.getByRole("heading", { name: "What did the borrower say?" })).toHaveFocus());
  expect(screen.getByLabelText("Call outcome")).toHaveValue("");
  expect(screen.getByLabelText("Follow-up date")).toHaveValue("");
  expect(screen.queryByText("Copy message")).not.toBeInTheDocument();
  click(TOPICS.noDeal);
  expect(events().filter(e => e.event === "topic")).toEqual([
    { event: "topic", topic: "info", first: true },
    { event: "topic", topic: "lender", first: false },
    { event: "topic", topic: "noDeal", first: true },
  ]);
});

it.each(Object.keys(OUTCOMES) as Outcome[])("builds a distinct, dated %s plan with no invented approval", outcome => {
  const { subject, email, task, note, request } = buildFollowUp("hesitant", outcome, day);
  expect(subject).toBeTruthy();
  expect(email).not.toMatch(/pre-approved|you’re approved|guarantee|HubSpot|not ready to apply/i);
  expect(note).toContain(OUTCOMES[outcome]);
  expect(note).toContain(due);
  expect(task).toContain(due);
  expect(Boolean(request)).toBe(outcome === "proof");
  expect(email.includes(due)).toBe(outcome === "later");
});
