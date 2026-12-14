import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { trackSalesEvent } from "@/lib/analytics/sales-engagement";
import { BorrowerConcerns } from "./borrower-concerns";
import { CrmNote } from "./crm-note";
import { ScenarioEditor } from "./scenario-editor";
import type { StandardQuote } from "./standard-quote";
import { TermSheetPreview } from "./term-sheet-preview";
import type { TermSheetLocalMetadata } from "./term-sheet-types";

type Panel = "options" | "concern";

/** Only mounted for the lifetime of one current, generated standard quote. */
export function QuoteWorkspace({ active, metadata, onSelect, onShowOffer, onFocusField }: {
  active: StandardQuote;
  metadata: TermSheetLocalMetadata;
  onSelect: (quote: StandardQuote) => void;
  onShowOffer: (where: "cost" | "timing") => void;
  onFocusField: (key: string) => void;
}) {
  const [original] = useState(active);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [compared, setCompared] = useState(false);
  const emailEdited = useRef<boolean>(null);
  const crmEdited = useRef<boolean>(null);
  const option = active === original ? "original" : "alternative";

  function select(quote: StandardQuote) {
    const edited = [emailEdited.current && "borrower email", crmEdited.current && "CRM note"].filter(Boolean).join(" and ");
    if (edited && !window.confirm(`Switching options will replace your edited ${edited}. Switch and discard your edits?`)) return;
    onSelect(quote);
    if (quote !== original) trackSalesEvent("selected");
  }

  function next(where: "options" | "cost" | "timing") {
    if (where !== "options") return onShowOffer(where);
    setPanel("options");
    document.getElementById("ts-options-toggle")?.focus();
  }

  return (
    <TermSheetPreview
      metadata={metadata} request={active.request} response={active.response}
      closingDate={active.fields.closingDate} option={option} emailEdited={emailEdited}
      crmNote={<CrmNote key={option} quote={active} editRef={crmEdited} />}
      onExport={compared ? () => trackSalesEvent("exported") : undefined}
    >
      <div className="min-w-0 space-y-3 pb-2 print:hidden">
        <div className="flex flex-wrap gap-2">
          {(["options", "concern"] as const).map(name => (
            <Button key={name} id={"ts-" + name + "-toggle"} variant="secondary" aria-expanded={panel === name}
              aria-controls={"ts-" + name} className="min-h-11 aria-expanded:border-[var(--brand)] aria-expanded:bg-[var(--surface-soft)]"
              onClick={() => setPanel(panel === name ? null : name)}>
              {name === "options" ? "Compare T1F options" : "Help me respond"}
            </Button>
          ))}
        </div>
        <div id="ts-options" hidden={panel !== "options"}>
          <ScenarioEditor original={original} selected={option === "alternative"} onSelect={select}
            onCompared={() => { setCompared(true); trackSalesEvent("compared"); }} onFocusField={onFocusField} />
        </div>
        <div id="ts-concern" hidden={panel !== "concern"}>
          {panel === "concern" && <BorrowerConcerns key={option} quote={active} onNext={next} />}
        </div>
        {compared && <p role="status" className="text-sm font-medium text-[var(--brand)]">
          {option === "original" ? "Original" : "Option B"} selected for the term sheet, PDF, copied terms and email.
        </p>}
      </div>
    </TermSheetPreview>
  );
}
