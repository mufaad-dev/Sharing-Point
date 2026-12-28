const CX = 200;
const CY = 196;
const START = 150; // degrees, lower left
const SWEEP = 240;

const point = (radius: number, degrees: number) => {
  const r = (degrees * Math.PI) / 180;
  // Rounded so the server and the browser print the same numbers.
  return [(CX + radius * Math.cos(r)).toFixed(2), (CY + radius * Math.sin(r)).toFixed(2)] as const;
};

function Tick({ at, from, to, width, lit, delay }: { at: number; from: number; to: number; width: number; lit: boolean; delay?: number }) {
  const [x1, y1] = point(from, at);
  const [x2, y2] = point(to, at);
  return (
    <line
      {...{ x1, y1, x2, y2 }}
      strokeWidth={width}
      stroke={lit ? "var(--tick)" : "var(--spent)"}
      className={lit && delay !== undefined ? "dial-tick" : undefined}
      style={delay !== undefined ? { animationDelay: `${delay}ms` } : undefined}
    />
  );
}

/** A meter with a tick per minute, 60 at most: outer ring for the room, inner ring for a file. */
export function Dial({
  minutes,
  fileMinutes,
  value,
  animate = false,
}: {
  minutes: number;
  fileMinutes: number;
  value: number;
  animate?: boolean;
}) {
  const total = Math.max(1, Math.round(minutes));
  const ticks = Math.min(60, total);
  const perTick = total / ticks;
  const inner = Math.max(1, Math.round(Math.min(total, fileMinutes) / perTick));
  const angle = (minute: number) => START + (minute / total) * SWEEP;
  const step = [1, 2, 5, 10, 15, 20, 30, 60, 120, 240].find((s) => total / s <= 7) ?? 240;
  const labels = Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step);
  const delay = (i: number) => (animate ? Math.round((i / ticks) * 850) : undefined);
  const needle = angle(Math.min(value, total));

  return (
    <svg viewBox="0 0 400 304" className="block w-full" role="img" aria-label={`A meter reading ${Math.round(value)} of ${total} minutes`}>
      {Array.from({ length: ticks }, (_, i) => (
        <Tick key={i} at={angle((i + 0.5) * perTick)} from={150} to={186} width={ticks > 40 ? 6 : 10} lit={i * perTick < value} delay={delay(i)} />
      ))}
      {Array.from({ length: inner }, (_, i) => (
        <Tick key={i} at={angle((i + 0.5) * perTick)} from={84} to={100} width={ticks > 40 ? 3 : 5.5} lit={i * perTick < value} delay={delay(i)} />
      ))}
      {labels.map((minute) => {
        const [x, y] = point(126, angle(minute));
        return (
          <text key={minute} x={x} y={y} dy="0.32em" textAnchor="middle" fontSize="19" fontWeight="600" fill="var(--text)">
            {minute}
          </text>
        );
      })}
      <g
        className={animate ? "dial-needle" : undefined}
        style={{ transform: `rotate(${needle}deg)`, transformOrigin: `${CX}px ${CY}px`, ["--from" as string]: `${START}deg` }}
      >
        <path d={`M${CX - 20} ${CY - 6} L${CX + 104} ${CY - 1.5} V${CY + 1.5} L${CX - 20} ${CY + 6} Z`} fill="var(--text)" />
      </g>
      <circle cx={CX} cy={CY} r="13" fill="var(--text)" />
      <circle cx={CX} cy={CY} r="4.5" fill="var(--ground)" />
    </svg>
  );
}
