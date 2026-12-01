import { useRef, useState } from "react";
import { FundingTimingPanel } from "./funding-timing-panel";
import { PricingComparisonPanel } from "./pricing-comparison-panel";

export function OfferComparisonViews({ allowTiming, dealKey }: {
  allowTiming: boolean;
  dealKey: string;
}) {
  const [opened, setOpened] = useState<{ key: string; showing: boolean } | null>(null);
  const costControl = useRef<HTMLInputElement>(null);
  const showingTiming = allowTiming && opened?.showing === true;
  const changedDeal = opened !== null && opened.key !== dealKey;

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
                  <input type="radio" name="comparison-view" ref={timing ? undefined : costControl}
                    checked={showingTiming === timing} onChange={() => setOpened({ key: dealKey, showing: timing })} />
                  {label}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      <div hidden={showingTiming}><PricingComparisonPanel /></div>
      {allowTiming && opened !== null && (
        <div hidden={!showingTiming} className="print:hidden">
          {changedDeal && <p className="mb-2 text-sm" role="status">Previous timing entries were cleared because the deal’s purchase price or property changed.</p>}
          <FundingTimingPanel key={dealKey} onShowCosts={showCosts} />
        </div>
      )}
    </>
  );
}
