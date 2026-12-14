import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { FundingTimingPanel } from "./funding-timing-panel";
import { PricingComparisonPanel } from "./pricing-comparison-panel";
import type { StandardQuote } from "./standard-quote";

export type OfferNavigation = { show: (view: "cost" | "timing") => void };

export function OfferComparisonViews({ allowTiming, dealKey, activeQuote, ref }: {
  activeQuote?: StandardQuote;
  allowTiming: boolean;
  dealKey: string;
  ref?: Ref<OfferNavigation>;
}) {
  const [opened, setOpened] = useState<{ key: string; showing: boolean } | null>(null);
  const costControl = useRef<HTMLInputElement>(null);
  const timingControl = useRef<HTMLInputElement>(null);
  const costPanel = useRef<HTMLDivElement>(null);
  const showingTiming = allowTiming && opened?.showing === true;
  const changedDeal = opened !== null && opened.key !== dealKey;

  useImperativeHandle(ref, () => ({
    show(view) {
      const timing = allowTiming && view === "timing";
      const target = timing ? timingControl.current : costControl.current ?? costPanel.current;
      const details = target?.closest("details");
      if (details) details.open = true;
      setOpened({ key: dealKey, showing: timing });
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ block: "center" });
    },
  }), [allowTiming, dealKey]);

  function showCosts() {
    setOpened({ key: dealKey, showing: false });
    costControl.current?.focus();
  }

  return (
    <>
      {allowTiming && (
        <fieldset className="mb-4 print:hidden">
          <legend className="sr-only">Comparison view</legend>
          <div className="flex flex-wrap gap-2">
            {(["Estimated loan cost", "Funding timing"] as const).map((label) => {
              const timing = label === "Funding timing";
              return (
                <label key={label} className={"flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium focus-within:outline-2 focus-within:outline-[var(--brand)] " +
                  (showingTiming === timing ? "border-[var(--brand)] bg-[var(--surface-soft)]" : "border-[var(--border-subtle)]")}>
                  <input type="radio" name="comparison-view" ref={timing ? timingControl : costControl}
                    checked={showingTiming === timing} onChange={() => setOpened({ key: dealKey, showing: timing })} />
                  {label}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      <div ref={costPanel} tabIndex={-1} hidden={showingTiming}><PricingComparisonPanel activeQuote={activeQuote} /></div>
      {allowTiming && opened !== null && (
        <div hidden={!showingTiming} className="print:hidden">
          {changedDeal && <p className="mb-2 text-sm" role="status">Previous timing entries were cleared because the deal’s purchase price or property changed.</p>}
          <FundingTimingPanel key={dealKey} onShowCosts={showCosts} />
        </div>
      )}
    </>
  );
}
