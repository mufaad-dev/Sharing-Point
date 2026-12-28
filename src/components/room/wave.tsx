/** Loudness as ticks. Yellow up to `played` (0 to 1), dim after it. */
export function Wave({ levels, played, className = "" }: { levels: number[]; played: number; className?: string }) {
  return (
    <span className={`flex items-center justify-between ${className}`} aria-hidden="true">
      {levels.map((level, i) => (
        <span
          key={i}
          className={`max-w-1 min-w-0.5 flex-1 rounded-full ${i < played * levels.length ? "bg-tick" : "bg-muted opacity-60"}`}
          style={{ height: `${Math.round(12 + level * 88)}%` }}
        />
      ))}
    </span>
  );
}
