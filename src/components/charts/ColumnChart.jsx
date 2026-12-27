import { useState } from 'react';
import { useWidth } from './useWidth';
import { CHART } from './theme';
import Tooltip from './Tooltip';

const H = 180;
const PAD = { top: 18, right: 8, bottom: 24, left: 34 };

// Columns from a 0-100% baseline: ≤24px wide, 4px rounded tops, value on the cap of
// highlighted columns only, per-column hover tooltip.
// data: [{ key, label, value (0-100 or null), detail, highlight }]
export default function ColumnChart({ data, ariaLabel }) {
  const [ref, width] = useWidth(320);
  const [hover, setHover] = useState(null);
  const plotW = Math.max(10, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / Math.max(1, data.length);
  const barW = Math.min(24, Math.max(4, band - 2));
  const y = (v) => PAD.top + plotH - (v / 100) * plotH;

  const column = (cx, v) => {
    const top = y(v);
    const bottom = y(0);
    const h = bottom - top;
    const r = Math.min(4, h, barW / 2);
    const l = cx - barW / 2;
    const rr = l + barW;
    if (h <= 0) return '';
    return `M${l},${bottom} L${l},${top + r} Q${l},${top} ${l + r},${top} L${rr - r},${top} Q${rr},${top} ${rr},${top + r} L${rr},${bottom} Z`;
  };
  const h = hover !== null ? data[hover] : null;

  return (
    <div ref={ref} className="relative w-full">
      <svg width={width} height={H} role="img" aria-label={ariaLabel} className="block">
        {[0, 50, 100].map(v => (
          <g key={v}>
            <line x1={PAD.left} x2={PAD.left + plotW} y1={y(v)} y2={y(v)} stroke={CHART.grid} strokeWidth="1" />
            <text x={PAD.left - 6} y={y(v) + 3.5} textAnchor="end" fontSize={CHART.font} fill={CHART.textMuted}>{v}%</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = PAD.left + band * i + band / 2;
          const empty = d.value === null || d.value === undefined;
          return (
            <g key={d.key}>
              {!empty && (
                <path
                  d={column(cx, Math.max(d.value, 0.5))}
                  fill={CHART.ink}
                  opacity={hover === null || hover === i ? 1 : 0.35}
                />
              )}
              {!empty && d.highlight && (
                <text x={cx} y={y(d.value) - 5} textAnchor="middle" fontSize={10} fontWeight="600" fill={CHART.textPrimary}>
                  {Math.round(d.value)}%
                </text>
              )}
              <text x={cx} y={H - 6} textAnchor="middle" fontSize={10} fill={empty ? '#DDDDDD' : CHART.textMuted}>{d.label}</text>
              {/* hit target larger than the mark */}
              <rect
                x={PAD.left + band * i} y={PAD.top} width={band} height={plotH}
                fill="transparent" tabIndex={0}
                aria-label={`${d.label}: ${empty ? 'no data' : `${d.value}%`}`}
                onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)} onBlur={() => setHover(null)}
              />
            </g>
          );
        })}
      </svg>
      {h && (
        <Tooltip x={PAD.left + band * hover + band / 2} y={y(h.value ?? 0)} width={width}>
          <p className="font-semibold text-[#111111] text-xs tabular-nums">{h.value === null || h.value === undefined ? 'No data' : `${h.value}%`}</p>
          <p className="text-[#888888]">{h.detail || h.label}</p>
        </Tooltip>
      )}
    </div>
  );
}
