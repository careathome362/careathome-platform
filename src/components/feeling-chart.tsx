/**
 * Two weeks of check-ins as a soft line with dots on a 1–5 scale. Missing days break the line. The
 * chart is described in one sentence for screen readers.
 */
export function FeelingChart({
  series,
  label,
  dayLabel,
}: {
  series: { day: string; score: number | null }[];
  label: string;
  dayLabel: (day: string) => string;
}) {
  const w = 560,
    h = 160,
    padX = 18,
    padTop = 14,
    padBottom = 28;
  const step = series.length > 1 ? (w - padX * 2) / (series.length - 1) : 0;
  const y = (score: number) =>
    padTop + ((5 - score) / 4) * (h - padTop - padBottom);
  const segments: string[] = [];
  let current: string[] = [];
  series.forEach((p, i) => {
    if (p.score === null) {
      if (current.length > 1) segments.push(current.join(" "));
      current = [];
      return;
    }
    current.push(`${padX + i * step},${y(p.score)}`);
  });
  if (current.length > 1) segments.push(current.join(" "));
  return (
    <svg
      className="feeling-chart"
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      {[1, 2, 3, 4, 5].map((s) => (
        <line
          key={s}
          x1={padX}
          x2={w - padX}
          y1={y(s)}
          y2={y(s)}
          className="feeling-grid"
        />
      ))}
      {segments.map((points) => (
        <polyline key={points} points={points} className="feeling-line" />
      ))}
      {series.map((p, i) =>
        p.score === null ? null : (
          <circle
            key={p.day}
            cx={padX + i * step}
            cy={y(p.score)}
            r={5}
            className={"feeling-dot tone-" + p.score}
          />
        ),
      )}
      {series.map((p, i) =>
        i % 2 === series.length % 2 ? null : (
          <text
            key={"l" + p.day}
            x={padX + i * step}
            y={h - 8}
            textAnchor="middle"
            className="feeling-axis"
          >
            {dayLabel(p.day)}
          </text>
        ),
      )}
    </svg>
  );
}
