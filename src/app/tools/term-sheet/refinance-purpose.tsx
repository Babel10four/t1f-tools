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
    </>
  );
}
