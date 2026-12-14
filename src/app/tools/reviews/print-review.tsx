"use client";

import { useEffect } from "react";

export function PrintReview() {
  useEffect(() => {
    let closed: HTMLDetailsElement[] = [];
    function expandNotes() {
      closed = Array.from(document.querySelectorAll<HTMLDetailsElement>(".monthly-report details:not([open])"));
      for (const note of closed) note.open = true;
    }
    function restoreNotes() {
      for (const note of closed) note.open = false;
      closed = [];
    }
    window.addEventListener("beforeprint", expandNotes);
    window.addEventListener("afterprint", restoreNotes);
    return () => {
      window.removeEventListener("beforeprint", expandNotes);
      window.removeEventListener("afterprint", restoreNotes);
    };
  }, []);

  return (
    <button
      type="button"
      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-chrome)] px-3 py-2 text-sm font-medium hover:bg-[var(--surface-soft)]"
      onClick={() => window.print()}
    >
      Print / save PDF
    </button>
  );
}
