export function Progress({ label, value }: { label: string; value: number }) {
  return (
    <div className="mt-3">
      <div
        role="progressbar"
        aria-valuenow={Math.round(value * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        className="h-1.5 overflow-hidden rounded-full bg-spent"
      >
        <div className="h-full bg-tick" style={{ width: `${value * 100}%` }} />
      </div>
      <p className="mt-2 text-sm tabular-nums">{label}</p>
    </div>
  );
}
