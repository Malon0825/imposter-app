export function TimerRing({ remaining, total }: { remaining: number; total: number }) {
  const fraction = Math.max(0, Math.min(1, remaining / Math.max(1, total)));
  return (
    <span className="v2-clock" role="timer" aria-label={Math.ceil(remaining / 1000) + " seconds left"}>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth="3"
          pathLength="1" strokeDasharray={fraction + " 1"} transform="rotate(-90 20 20)" />
      </svg>
      {Math.ceil(remaining / 1000)}
    </span>
  );
}
