export function RefinancePurpose({ review, onChange }: {
  review: boolean;
  onChange: (review: boolean) => void;
}) {
  return (
    <>
      <fieldset>
        <legend className="text-sm font-semibold">What are the funds for?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {([
            [false, "Standard refinance"],
            [true, "Reimbursing a recent purchase"],
          ] as const).map(([value, label]) => (
            <label key={label} className={"flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium focus-within:outline-2 focus-within:outline-[var(--brand)] " +
              (review === value ? "border-[var(--brand)] bg-[var(--surface-soft)]" : "border-[var(--border-subtle)]")}>
              <input type="radio" name="refinancePurpose" checked={review === value} onChange={() => onChange(value)} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {review && (
        <section aria-labelledby="pricing-review-heading" className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-soft)] p-4">
          <h2 id="pricing-review-heading" className="font-semibold">Confirm with the Pricing team</h2>
          <p className="text-sm">For a delayed purchase, gather these facts for Pricing review. This path does not generate a standard refinance term sheet.</p>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>Original purchase date and purchase price</li>
            <li>Documented rehab costs already paid, if applicable</li>
            <li>Existing loan payoff, if any</li>
            <li>Requested proceeds, with any future rehab funds listed separately</li>
          </ul>
          <p className="text-sm text-[var(--text-muted)]">Nothing is sent to Pricing from this page.</p>
        </section>
      )}
    </>
  );
}
