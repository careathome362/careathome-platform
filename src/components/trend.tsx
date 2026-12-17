import { TrendingDown, TrendingUp, Minus } from "lucide-react";

/** A small trend line for a run of values, oldest first. Decorative: the figures sit beside it. */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2 || values.every((v) => v === 0)) return null;
  const w = 120,
    h = 32,
    max = Math.max(...values),
    min = Math.min(0, ...values),
    span = max - min || 1;
  const points = values.map(
    (v, i) =>
      [
        (i / (values.length - 1)) * w,
        h - 3 - ((v - min) / span) * (h - 6),
      ] as const,
  );
  const line = points
    .map(([x, y]) => x.toFixed(1) + "," + y.toFixed(1))
    .join(" ");
  const [lx, ly] = points[points.length - 1];
  return (
    <svg
      className="sparkline"
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      aria-hidden
    >
      <polyline className="spark-area" points={`0,${h} ${line} ${w},${h}`} />
      <polyline className="spark-line" points={line} />
      <circle className="spark-dot" cx={lx} cy={ly} r="3" />
    </svg>
  );
}

/** A figure with its change from the period before ("+12% vs last week") and an optional trend line. */
export function TrendTile({
  label,
  value,
  change,
  compared,
  series,
}: {
  label: string;
  value: React.ReactNode;
  change?: number | null;
  compared?: string;
  series?: number[];
}) {
  const tone =
    change == null || change === 0 ? "flat" : change > 0 ? "up" : "down";
  const Icon =
    tone === "up" ? TrendingUp : tone === "down" ? TrendingDown : Minus;
  return (
    <div className="metric-card trend-tile">
      <div className="metric-top">{label}</div>
      <strong>{value}</strong>
      {compared && change != null && (
        <span className={"trend-chip " + tone}>
          <Icon size={14} aria-hidden />
          {(change > 0 ? "+" : "") + change + "% " + compared}
        </span>
      )}
      {series && <Sparkline values={series} />}
    </div>
  );
}

/** Side-by-side bars per month (for example booked and completed), drawn from the same rows as the table below. */
export function MonthBars({
  months,
  series,
  label,
}: {
  months: string[];
  series: { name: string; values: number[]; className: string }[];
  label: string;
}) {
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const h = 140,
    group = 64,
    bar = Math.min(18, (group - 16) / series.length),
    w = group * Math.max(months.length, 6);
  return (
    <figure className="month-bars">
      <svg
        viewBox={`0 0 ${w} ${h + 24}`}
        role="img"
        aria-label={label}
        preserveAspectRatio="xMinYMid meet"
      >
        <line className="axis" x1="0" x2={w} y1={h} y2={h} />
        {months.map((m, i) =>
          series.map((s, j) => {
            const v = s.values[i] ?? 0;
            const bh = Math.max(v ? 3 : 0, (v / max) * (h - 18));
            const x = i * group + 8 + j * (bar + 4);
            return (
              <g key={m + s.name}>
                <rect
                  className={s.className}
                  x={x}
                  y={h - bh}
                  width={bar}
                  height={bh}
                  rx="4"
                />
                {v > 0 && (
                  <text className="bar-value" x={x + bar / 2} y={h - bh - 5}>
                    {v}
                  </text>
                )}
              </g>
            );
          }),
        )}
        {months.map((m, i) => (
          <text
            key={m}
            className="bar-label"
            x={i * group + 8 + (series.length * (bar + 4) - 4) / 2}
            y={h + 18}
          >
            {m}
          </text>
        ))}
      </svg>
      <figcaption className="chart-legend">
        {series.map((s) => (
          <span key={s.name}>
            <i className={s.className} /> {s.name}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
