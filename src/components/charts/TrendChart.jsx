import { useState } from 'react';
import { useWidth } from './useWidth';
import { CHART } from './theme';
import Tooltip from './Tooltip';

const H = 200;
const PAD = { top: 16, right: 44, bottom: 24, left: 34 };

// Daily completion % as a 2px line over a 10% wash, with a dashed average line,
// an end label and a crosshair tooltip. Points: [{ day, date, completion_percent, in_progress }]
export default function TrendChart({ points, label = 'Completion' }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const finished = points.filter(p => !p.in_progress);
  const series = finished.length ? finished : points;
  if (!series.length) {
    return <div ref={ref} className="h-[200px] flex items-center justify-center text-xs text-[#AAAAAA]">No finished days yet</div>;
  }

  const plotW = Math.max(10, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i) => PAD.left + (series.length === 1 ? plotW / 2 : (i / (series.length - 1)) * plotW);
  const y = (v) => PAD.top + plotH - (v / 100) * plotH;
  const line = series.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.completion_percent).toFixed(1)}`).join(' ');
  const area = `${line} L${x(series.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const avg = Math.round(series.reduce((s, p) => s + p.completion_percent, 0) / series.length);
  const last = series[series.length - 1];
  const tickEvery = Math.max(1, Math.ceil(series.length / Math.max(2, Math.floor(plotW / 60))));

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = series.length === 1 ? 0 : Math.round(((px - PAD.left) / plotW) * (series.length - 1));
    setHover(Math.max(0, Math.min(series.length - 1, i)));
  };
  const h = hover !== null ? series[hover] : null;

  return (
    <div ref={ref} className="relative w-full">
      <svg
        width={width} height={H} role="img"
        aria-label={`${label} per day, average ${avg}%, latest ${last.completion_percent}%`}
        onPointerMove={onMove} onPointerLeave={() => setHover(null)}
        className="block touch-none"
      >
        {[0, 50, 100].map(v => (
          <g key={v}>
            <line x1={PAD.left} x2={PAD.left + plotW} y1={y(v)} y2={y(v)} stroke={CHART.grid} strokeWidth="1" />
            <text x={PAD.left - 6} y={y(v) + 3.5} textAnchor="end" fontSize={CHART.font} fill={CHART.textMuted}>{v}%</text>
          </g>
        ))}
        <path d={area} fill={CHART.wash} />
        <line
          x1={PAD.left} x2={PAD.left + plotW} y1={y(avg)} y2={y(avg)}
          stroke={CHART.textSecondary} strokeWidth="1.5" strokeDasharray="6 4"
        />
        <text x={PAD.left + plotW + 4} y={y(avg) + 3.5} fontSize={10} fill={CHART.textSecondary}>avg {avg}%</text>
        <path d={line} fill="none" stroke={CHART.ink} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {series.map((p, i) => (i % tickEvery === 0 || i === series.length - 1) && (
          <text key={p.day} x={x(i)} y={H - 6} textAnchor="middle" fontSize={10} fill={CHART.textMuted}>D{p.day}</text>
        ))}
        {h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke={CHART.axis} strokeWidth="1" />
            <circle cx={x(hover)} cy={y(h.completion_percent)} r="5" fill={CHART.ink} stroke={CHART.surface} strokeWidth="2" />
          </g>
        )}
        <circle cx={x(series.length - 1)} cy={y(last.completion_percent)} r="4.5" fill={CHART.ink} stroke={CHART.surface} strokeWidth="2" />
      </svg>
      {h && (
        <Tooltip x={x(hover)} y={y(h.completion_percent)} width={width}>
          <p className="font-semibold text-[#111111] text-xs tabular-nums">{h.completion_percent}%</p>
          <p className="text-[#888888]">Day {h.day} · {h.date}{h.all_done ? ' · all done' : ''}</p>
        </Tooltip>
      )}
    </div>
  );
}
