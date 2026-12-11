import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BorrowerEmailComposer } from "./borrower-email-composer";

const draft = { subject: "Indicative purchase terms", body: "Initial advance: $180,000\nFuture rehab: $50,000" };
const openButton = () => screen.getByRole("button", { name: "Draft borrower email" });
const subjectField = () => screen.getByRole("textbox", { name: "Email subject" });
const messageField = () => screen.getByRole("textbox", { name: "Email message" });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Borrower email composer", () => {
  it("opens from the keyboard without copying, saving, or sending; copies only the text the rep reviewed", async () => {
    const user = userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const save = vi.spyOn(Storage.prototype, "setItem");
    render(<BorrowerEmailComposer draft={draft} />);

    expect(openButton()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await user.tab();
    expect(openButton()).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Hide email draft" })).toHaveAttribute("aria-expanded", "true");
    expect(subjectField()).toHaveValue(draft.subject);
    expect(messageField()).toHaveValue(draft.body);
    await user.clear(subjectField());
    expect(screen.getByRole("button", { name: "Copy subject" })).toBeDisabled();
    await user.type(subjectField(), "Updated subject");
    await user.clear(messageField());
    await user.type(messageField(), "Reviewed message for this borrower.");
    expect(copy).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Copy subject" }));
    expect(screen.getByRole("status")).toHaveTextContent("Subject copied.");
    await user.click(screen.getByRole("button", { name: "Copy message" }));
    expect(screen.getByRole("status")).toHaveTextContent("Message copied.");
    expect(copy.mock.calls).toEqual([["Updated subject"], ["Reviewed message for this borrower."]]);
    expect(fetch).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it("retains edits when collapsed on the same sheet but drops them on a new sheet", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<BorrowerEmailComposer key="first" draft={draft} />);
    await user.click(openButton());
    await user.clear(messageField());
    await user.type(messageField(), "Local note");
    await user.click(screen.getByRole("button", { name: "Hide email draft" }));
    await user.click(openButton());
    expect(messageField()).toHaveValue("Local note");
    rerender(<BorrowerEmailComposer key="second" draft={{ subject: "New sheet", body: "New terms" }} />);
    expect(openButton()).toHaveAttribute("aria-expanded", "false");
    await user.click(openButton());
    expect(messageField()).toHaveValue("New terms");
  });

  it("selects the correct field for manual copy if clipboard permission is denied", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Denied"));
    render(<BorrowerEmailComposer draft={draft} />);
    await user.click(openButton());
    for (const [label, field] of [["Copy message", messageField()], ["Copy subject", subjectField()]] as const) {
      await user.click(screen.getByRole("button", { name: label }));
      expect(screen.getByRole("status")).toHaveTextContent("Clipboard unavailable.");
      expect(field).toHaveFocus();
      expect(field).toHaveProperty("selectionStart", 0);
      expect(field).toHaveProperty("selectionEnd", (field as HTMLInputElement).value.length);
    }
  });
});
