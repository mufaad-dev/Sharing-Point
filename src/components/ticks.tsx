/**
 * Time left as ticks, one per minute. The current minute's tick drains from the top.
 * Turns coral when little is left.
 */
export function Ticks({ totalMs, leftMs, low, className = "" }: { totalMs: number; leftMs: number; low: boolean; className?: string }) {
  const minutes = totalMs / 60_000;
  const count = Math.min(60, Math.max(1, Math.round(minutes)));
  const lit = (Math.max(0, leftMs) / totalMs) * count;
  return (
    <div className={`flex items-stretch justify-between ${className}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const fill = Math.min(1, Math.max(0, lit - i));
        return (
          <span key={i} className="relative max-w-3 flex-1 overflow-hidden rounded-[2px] bg-spent">
            <span className={`absolute inset-x-0 bottom-0 ${low ? "bg-flag" : "bg-tick"}`} style={{ height: `${fill * 100}%` }} />
          </span>
        );
      })}
    </div>
  );
}
