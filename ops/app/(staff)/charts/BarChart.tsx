"use client";

import { useState } from "react";

type Series = { name: string; values: number[]; display: string[]; color: string };

// Grouped column chart, drawn as inline SVG — no chart library. Marks follow the house data-viz
// rules: thin bars with 4px rounded ends anchored to the baseline, a 2px gap between adjacent bars,
// a recessive grid, one y-axis. Hovering anywhere in a month's column (a hit target much larger
// than the bars) shows every series' value; a legend appears for 2+ series and the numbers are
// always available as a table underneath.
export default function BarChart({
  labels,
  series,
  yTicks,
  height = 240,
  width = 960,
  tableLabel,
}: {
  labels: string[];
  series: Series[];
  yTicks: { value: number; label: string }[];
  height?: number;
  // viewBox width: match roughly the rendered width so axis text stays ~10–12px on screen.
  width?: number;
  tableLabel: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = width;
  const H = height;
  const pad = { l: 46, r: 8, t: 12, b: 26 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const max = Math.max(1, ...yTicks.map((t) => t.value), ...series.flatMap((s) => s.values));
  const y = (v: number) => pad.t + plotH - (v / max) * plotH;
  const band = plotW / labels.length;
  const gap = 2;
  const groupW = Math.min(band * 0.62, 44);
  const barW = (groupW - gap * (series.length - 1)) / series.length;

  const bar = (x: number, v: number) => {
    const top = y(v);
    const h = pad.t + plotH - top;
    if (h <= 0) return "";
    const r = Math.min(4, barW / 2, h);
    const b = pad.t + plotH;
    return `M${x},${b} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${b} Z`;
  };

  return (
    <div className="chart-wrap">
      {series.length > 1 && (
        <div className="legend" style={{ marginBottom: 8 }}>
          {series.map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
      <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => s.name).join(", ")} onMouseLeave={() => setHover(null)}>
        {yTicks.map((t) => (
          <g key={t.value}>
            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={y(t.value)} y2={y(t.value)} />
            <text className="axis-label" x={pad.l - 8} y={y(t.value) + 3} textAnchor="end">
              {t.label}
            </text>
          </g>
        ))}
        {labels.map((label, i) => {
          const gx = pad.l + band * i + (band - groupW) / 2;
          return (
            <g key={label + i}>
              {hover === i && <rect x={pad.l + band * i} y={pad.t} width={band} height={plotH} fill="var(--overlay-hover)" />}
              {series.map((s, si) => (
                <path key={s.name} d={bar(gx + si * (barW + gap), s.values[i] ?? 0)} fill={s.color} />
              ))}
              <text className="axis-label" x={pad.l + band * i + band / 2} y={H - 8} textAnchor="middle">
                {label}
              </text>
              <rect
                x={pad.l + band * i}
                y={pad.t}
                width={band}
                height={plotH + pad.b}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                tabIndex={0}
                aria-label={`${label}: ${series.map((s) => `${s.name} ${s.display[i]}`).join(", ")}`}
              />
            </g>
          );
        })}
      </svg>
      {hover != null && (
        <div
          className="chart-tip"
          style={{
            left: `${((pad.l + band * hover + band / 2) / W) * 100}%`,
            top: `${(Math.max(pad.t + 30, y(Math.max(...series.map((s) => s.values[hover] ?? 0)))) / H) * 100}%`,
          }}
        >
          <div className="tt-title">{labels[hover]}</div>
          {series.map((s) => (
            <div className="tt-row" key={s.name}>
              <span>
                <i style={{ background: s.color }} />
                {s.name}
              </span>
              <strong>{s.display[hover]}</strong>
            </div>
          ))}
        </div>
      )}
      <details className="chart-data">
        <summary>{tableLabel}</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th></th>
                {series.map((s) => (
                  <th key={s.name} className="num">{s.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.map((l, i) => (
                <tr key={l + i}>
                  <td>{l}</td>
                  {series.map((s) => (
                    <td key={s.name} className="num">{s.display[i]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
