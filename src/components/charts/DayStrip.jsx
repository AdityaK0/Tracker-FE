import { useState } from 'react';
import { sequentialColor, SEQUENTIAL } from './theme';

// One square per elapsed day, shaded light → dark by completion (single-hue sequential).
export default function DayStrip({ points }) {
  const [hover, setHover] = useState(null);
  const h = hover !== null ? points[hover] : null;
  return (
    <div>
      <div className="flex flex-wrap gap-[3px]" role="list" aria-label="Completion by day">
        {points.map((p, i) => (
          <div
            key={p.day}
            role="listitem"
            tabIndex={0}
            aria-label={`Day ${p.day}, ${p.date}: ${p.in_progress ? 'in progress' : `${p.completion_percent}%`}`}
            onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(i)} onBlur={() => setHover(null)}
            className="relative w-4 h-4 rounded-[3px] outline-none focus:ring-2 focus:ring-[#111111] focus:ring-offset-1"
            style={{
              background: p.in_progress ? '#FFFFFF' : sequentialColor(p.completion_percent),
              border: p.in_progress ? '1.5px dashed #AAAAAA' : 'none',
            }}
          >
            {p.has_note && <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-white border border-[#111111]" />}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between mt-2 min-h-[18px]">
        <p className="text-[11px] text-[#555555]">
          {h ? (
            <><span className="font-semibold text-[#111111] tabular-nums">{h.in_progress ? 'Today, in progress' : `${h.completion_percent}%`}</span> · Day {h.day} · {h.date}{h.has_note ? ' · has note' : ''}</>
          ) : <span className="text-[#AAAAAA]">Hover a day for details. A dot means it has a note.</span>}
        </p>
        <div className="flex items-center gap-1 text-[10px] text-[#AAAAAA]">
          0%{SEQUENTIAL.map(c => <span key={c} className="w-2.5 h-2.5 rounded-sm" style={{ background: c }} />)}100%
        </div>
      </div>
    </div>
  );
}
