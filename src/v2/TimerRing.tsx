/** A countdown ring; `label` names what happens when it runs out. */
export function TimerRing({ remaining, total, label }: { remaining: number; total: number; label?: string }) {
  const fraction = Math.max(0, Math.min(1, remaining / Math.max(1, total)));
  return (
    <span className="v2-clock" role="timer" aria-label={(label ? label + " in " : "") + Math.ceil(remaining / 1000) + " seconds"}>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth="3"
          pathLength="1" strokeDasharray={fraction + " 1"} transform="rotate(-90 20 20)" />
      </svg>
      {Math.ceil(remaining / 1000)}
      {label && <span className="v2-clock-label" aria-hidden="true">{label}</span>}
    </span>
  );
}
