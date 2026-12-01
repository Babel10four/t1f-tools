import { useId, useState } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import {
  computeFundingTiming, createEmptyFundingTimingInputs, FUNDING_TIMING_UTC_OFFSETS,
  type FundingTimingInputs, type FundingTimingOfferInput, type FundingTimingIssue,
} from "@/lib/tools/funding-timing";
import { FundingTimingResults } from "./funding-timing-results";

const sides = ["t1f", "other"] as const;
type Side = typeof sides[number];
type Cutoff = FundingTimingInputs["cutoff"];
const names = { t1f: "T1F", other: "Other offer" };
const inputClass = "block min-h-10 w-full min-w-0 max-w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface-chrome)] px-2 py-1.5 text-base text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--brand)] disabled:opacity-60 sm:text-sm";
const noteClass = "text-xs leading-relaxed text-[var(--text-muted)]";
const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

const clearRehab = { earlyRehabChoice: "not_confirmed", earlyRehabAmount: "" } as const;
const clearConfirmations = { ...clearRehab, closesByCutoff: false };

function hasRehabStatus(offer: FundingTimingOfferInput) {
  return offer.earlyRehabChoice !== "not_confirmed" || offer.earlyRehabAmount !== "";
}
function hasConfirmation(offer: FundingTimingOfferInput) {
  return offer.closesByCutoff || hasRehabStatus(offer);
}

type IssueProps = { issues: FundingTimingIssue[]; path: string; prefix: string };
function errors({ issues, path, prefix }: IssueProps) {
  const matching = issues.filter((issue) => issue.path === path);
  return {
    props: {
      "aria-invalid": matching.length > 0 || undefined,
      "aria-describedby": matching.length ? `${prefix}-${path}-issue` : undefined,
    },
    note: matching.length ? <span id={`${prefix}-${path}-issue`} className="mt-1 block text-xs text-amber-800 dark:text-amber-300">
      {matching.map((issue) => issue.message).join(" ")}
    </span> : null,
  };
}

function Input({ label, name = label, offerColumn = false, onValue, issues, path, prefix, ...rest }: {
  label: string; name?: string; offerColumn?: boolean; onValue: (val: string) => void;
} & IssueProps & Pick<InputHTMLAttributes<HTMLInputElement>, "type" | "inputMode" | "value" | "placeholder">) {
  const issue = errors({ issues, path, prefix });
  return (
    <label className="block min-w-0">
      <span className={`mb-1 block text-xs font-medium ${offerColumn ? "sm:sr-only" : ""}`}>{label}</span>
      <input type="text" inputMode="decimal" {...rest} aria-label={name} {...issue.props} autoComplete="off"
        className={inputClass} onChange={(e) => onValue(e.currentTarget.value)} />
      {issue.note}
    </label>
  );
}

function Pair({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <div className="grid min-w-0 grid-cols-2 items-start gap-x-3 gap-y-1 border-t border-[var(--border-subtle)] py-2.5 sm:grid-cols-[minmax(0,1.45fr)_repeat(2,minmax(0,1fr))]">
      <div className="col-span-2 self-center sm:col-span-1">
        <p className="text-sm font-medium">{title}</p>
        {hint ? <p className={noteClass}>{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function FundingTimingPanel({ onShowCosts }: { onShowCosts: () => void }) {
  const [inputs, setInputs] = useState(createEmptyFundingTimingInputs);
  const [notice, setNotice] = useState("");
  const prefix = useId();
  const result = computeFundingTiming(inputs);
  const issues = result.issues;
  const cutoffKnown = result.cutoff.status === "known";
  const hasOfferFigures = sides.some((s) => inputs[s].acquisition.trim() || inputs[s].financedHoldback.trim() || hasRehabStatus(inputs[s]));
  // Format the entered civil date without converting it into the browser's time zone.
  const cutoffLabel = cutoffKnown
    ? `${dateFormat.format(new Date(`${inputs.cutoff.date}T12:00:00Z`))} at ${inputs.cutoff.time} UTC${inputs.cutoff.utcOffset}` : null;

  function setPrice(value: string) {
    if (value === inputs.purchasePrice) return;
    const hasOtherEntries = Object.values(inputs.cutoff).some(Boolean) || inputs.rehabBudget ||
      sides.some((s) => inputs[s].acquisition || inputs[s].financedHoldback || hasConfirmation(inputs[s]));
    const next = createEmptyFundingTimingInputs();
    setInputs({ ...next, purchasePrice: value });
    if (hasOtherEntries) setNotice("Purchase price changed. The rest of this funding comparison was cleared; enter the shared setup and both offers again.");
  }
  function setCutoff(key: keyof Cutoff, value: string) {
    if (value === inputs.cutoff[key]) return;
    if (sides.some((s) => hasConfirmation(inputs[s]))) {
      setNotice("Cutoff changed. Confirm both offers’ closing dates and rehab availability again for the new cutoff.");
    }
    setInputs({ ...inputs, cutoff: { ...inputs.cutoff, [key]: value },
      t1f: { ...inputs.t1f, ...clearConfirmations }, other: { ...inputs.other, ...clearConfirmations } });
  }
  function setBudget(value: string) {
    if (value === inputs.rehabBudget) return;
    if (sides.some((s) => hasRehabStatus(inputs[s]))) setNotice("Shared rehab budget changed. Confirm rehab availability again for both offers.");
    setInputs({ ...inputs, rehabBudget: value, t1f: { ...inputs.t1f, ...clearRehab }, other: { ...inputs.other, ...clearRehab } });
  }
  function setOffer<K extends keyof FundingTimingOfferInput>(side: Side, key: K, value: FundingTimingOfferInput[K]) {
    if (value === inputs[side][key]) return;
    const offer = { ...inputs[side], [key]: value };
    if (key === "acquisition" || key === "financedHoldback") {
      if (hasConfirmation(inputs[side])) setNotice(`${names[side]} amounts changed. Confirm this offer’s closing date and rehab availability again.`);
      Object.assign(offer, clearConfirmations);
    }
    if (key === "earlyRehabChoice") offer.earlyRehabAmount = "";
    if (key === "closesByCutoff" && value === false && hasRehabStatus(inputs[side])) {
      Object.assign(offer, clearRehab);
      setNotice(`${names[side]} closing is no longer confirmed by the cutoff. Its rehab confirmation was cleared.`);
    }
    setInputs({ ...inputs, [side]: offer });
  }
  return (
    <section aria-labelledby={`${prefix}-title`} data-testid="funding-timing" className="min-w-0 space-y-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-chrome)] p-3.5 text-[var(--text-primary)] shadow-sm sm:p-5 print:hidden">
      <header>
        <h2 id={`${prefix}-title`} className="text-lg font-semibold tracking-tight">Funding timing</h2>
        <p className="text-sm text-[var(--text-muted)]">For purchases with financed rehab. Compare two actual offers for the same property and rehab scope. Internal only; timing entries are not saved or exported.</p>
      </header>

      <fieldset className="min-w-0">
        <legend className="text-sm font-semibold">Shared setup · By day one of rehab</legend>
        <p className="mb-2.5 mt-1 text-sm text-[var(--text-muted)]">
          Use the planned start of rehab and the same cutoff for both offers. Enter only available funds confirmed for that time.
        </p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <div className="md:col-span-3"><Input label="Purchase price" value={inputs.purchasePrice} onValue={setPrice} path="purchasePrice" {...{ issues, prefix }} /></div>
          <div className="md:col-span-3"><Input label="Shared rehab budget (optional)" value={inputs.rehabBudget} onValue={setBudget} path="rehabBudget" {...{ issues, prefix }} /></div>
          <div className="md:col-span-2"><Input label="Cutoff date" type="date" inputMode={undefined} value={inputs.cutoff.date} onValue={(v) => setCutoff("date", v)} path="cutoff.date" {...{ issues, prefix }} /></div>
          <div className="md:col-span-2"><Input label="Cutoff time" type="time" inputMode={undefined} value={inputs.cutoff.time} onValue={(v) => setCutoff("time", v)} path="cutoff.time" {...{ issues, prefix }} /></div>
          <label className="col-span-2 min-w-0">
            <span className="mb-1 block text-xs font-medium">UTC offset</span>
            <select aria-label="UTC offset" {...errors({ path: "cutoff.utcOffset", issues, prefix }).props} className={inputClass} value={inputs.cutoff.utcOffset} onChange={(e) => setCutoff("utcOffset", e.currentTarget.value)}>
              <option value="">Choose offset</option>
              {FUNDING_TIMING_UTC_OFFSETS.map((offset) => <option key={offset} value={offset}>UTC{offset}</option>)}
            </select>
            {errors({ path: "cutoff.utcOffset", issues, prefix }).note}
          </label>
        </div>
        {errors({ path: "cutoff", issues, prefix }).note}
        <p className={`mt-2 ${noteClass}`}>Use the offset on the cutoff date: U.S. Central is UTC−06:00 in standard time and UTC−05:00 in daylight time. Nothing is imported. Changing the purchase price clears this comparison.</p>
      </fieldset>

      {hasOfferFigures ? <FundingTimingResults result={result} cutoffLabel={cutoffLabel} /> : (
        <p className="rounded-lg bg-[var(--surface-soft)] px-3 py-2.5 text-sm">
          <strong>Can’t compare yet.</strong> Enter each offer below to see what funds are available at closing and by the shared cutoff.
        </p>
      )}

      <fieldset className="min-w-0">
        <legend className="text-sm font-semibold">Offer details</legend>
        <p className="mb-2 mt-1 text-sm text-[var(--text-muted)]">Enter acquisition and rehab separately, even if rehab is released at closing. If an offer combines them, ask for the split.</p>
        <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1.45fr)_repeat(2,minmax(0,1fr))] gap-x-3 pb-1.5 text-xs font-semibold text-[var(--text-muted)] sm:grid"><span /><span>T1F</span><span>Other offer</span></div>
        {([
          ["acquisition", "Acquisition proceeds at closing"],
          ["financedHoldback", "Financed rehab holdback"],
        ] as const).map(([key, title]) => (
          <Pair key={key} title={title}>
            {sides.map((s) => <Input key={s} offerColumn label={names[s]} name={`${names[s]} ${title.toLowerCase()}`} value={inputs[s][key]} onValue={(v) => setOffer(s, key, v)} path={`${s}.${key}`} {...{ issues, prefix }} />)}
          </Pair>
        ))}
        <Pair title="Closing on or before cutoff" hint={cutoffKnown ? "Check only when the closing date is confirmed." : "Enter the date, time and UTC offset first."}>
          {sides.map((s) => (
            <label key={s} className="flex min-h-10 items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 shrink-0 accent-[var(--brand)]" aria-label={`${names[s]} closing on or before cutoff`}
                disabled={!cutoffKnown} checked={inputs[s].closesByCutoff} onChange={(e) => setOffer(s, "closesByCutoff", e.currentTarget.checked)} />
              <span className="sm:hidden">{names[s]}</span><span className="hidden sm:inline">Confirmed</span>
            </label>
          ))}
        </Pair>
        <p id={`${prefix}-terms`} className={`border-t border-[var(--border-subtle)] pb-1 pt-2.5 ${noteClass}`}>
          Confirm rehab availability from written terms or an authorized confirmation. Don’t count promises, estimates or funds with unresolved conditions.
        </p>
        <Pair title="Rehab availability by cutoff" hint="To confirm an amount, enter its holdback and confirm closing by the cutoff.">
          {sides.map((s) => {
            const issue = errors({ path: `${s}.earlyRehabChoice`, issues, prefix });
            return <label key={s} className="min-w-0 text-xs font-medium"><span className="sm:sr-only">{names[s]}</span>
              <select className={`mt-1 ${inputClass}`} value={inputs[s].earlyRehabChoice} aria-label={`${names[s]} rehab availability by cutoff`}
                {...issue.props} aria-describedby={[`${prefix}-terms`, issue.props["aria-describedby"]].filter(Boolean).join(" ")}
                disabled={!cutoffKnown} onChange={(e) => setOffer(s, "earlyRehabChoice", e.currentTarget.value as FundingTimingOfferInput["earlyRehabChoice"])}>
                <option value="not_confirmed">Not confirmed</option>
                <option value="confirmed_none">Confirmed none</option>
                <option value="confirmed_amount" disabled={!inputs[s].closesByCutoff || result[s].financedHoldback.status !== "known" || result[s].financedHoldback.cents === 0}>Confirmed amount</option>
              </select>
              {issue.note}
            </label>;
          })}
        </Pair>
        {sides.some((s) => inputs[s].earlyRehabChoice === "confirmed_amount") ? (
          <Pair title="Confirmed rehab amount" hint="Enter only the portion available by this cutoff.">
            {sides.map((s) => inputs[s].earlyRehabChoice === "confirmed_amount"
              ? <Input key={s} offerColumn label={names[s]} name={`${names[s]} confirmed rehab amount`} value={inputs[s].earlyRehabAmount} onValue={(v) => setOffer(s, "earlyRehabAmount", v)} path={`${s}.earlyRehabAmount`} {...{ issues, prefix }} />
              : <span key={s} aria-hidden="true" />)}
          </Pair>
        ) : null}
        <p role="status" className={notice ? "mt-2 rounded-md bg-[var(--surface-soft)] px-3 py-2 text-sm" : "sr-only"}>{notice}</p>
      </fieldset>

      <div className="border-t border-[var(--border-subtle)] pt-3">
        <p className={noteClass}>Before fees, interest and third-party charges. This is not a commitment or final cash to close. Rehab funds are restricted to the project.</p>
        <button type="button" className="mt-1 rounded text-sm font-semibold text-[var(--brand)] underline decoration-1 underline-offset-4 focus-visible:outline-2" onClick={onShowCosts}>See estimated loan cost</button>
      </div>
    </section>
  );
}
