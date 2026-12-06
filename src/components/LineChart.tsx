import { fmtNum } from '../lib/format';

/** Minimal dependency-free SVG line chart (chronological points). */
export function LineChart({ points, unit, label }: { points: { x: number; y: number }[]; unit: string; label: string }) {
  if (points.length < 2) return null;
  const W = 320;
  const H = 140;
  const P = { l: 8, r: 8, t: 14, b: 18 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  if (minY === maxY) {
    minY -= 1;
    maxY += 1;
  }
  const sx = (x: number) => P.l + ((x - minX) / (maxX - minX || 1)) * (W - P.l - P.r);
  const sy = (y: number) => P.t + (1 - (y - minY) / (maxY - minY)) * (H - P.t - P.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  return (
    <figure className="chart" aria-label={label}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img">
        <line x1={P.l} x2={W - P.r} y1={sy(maxY)} y2={sy(maxY)} className="chart-grid" />
        <line x1={P.l} x2={W - P.r} y1={sy(minY)} y2={sy(minY)} className="chart-grid" />
        <text x={P.l} y={sy(maxY) - 4} className="chart-label">
          {fmtNum(maxY)} {unit}
        </text>
        <text x={P.l} y={sy(minY) - 4} className="chart-label">
          {fmtNum(minY)} {unit}
        </text>
        <path d={d} className="chart-line" />
        <circle cx={sx(last.x)} cy={sy(last.y)} r={3.5} className="chart-dot" />
        <text x={P.l} y={H - 3} className="chart-label">
          {fmtDate(minX)}
        </text>
        <text x={W - P.r} y={H - 3} className="chart-label" textAnchor="end">
          {fmtDate(maxX)}
        </text>
      </svg>
      <figcaption className="chart-caption">{label}</figcaption>
    </figure>
  );
}
