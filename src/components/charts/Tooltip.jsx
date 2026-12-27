// Small tooltip positioned inside a relatively-positioned chart wrapper.
export default function Tooltip({ x, y, width, children }) {
  if (x === null || x === undefined) return null;
  const left = Math.max(0, Math.min(x + 12, width - 170));
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 min-w-[120px] max-w-[180px] bg-white border border-[#111111] rounded px-2.5 py-1.5 text-[11px] leading-snug"
      style={{ left, top: Math.max(0, y - 8), boxShadow: '2px 2px 0 0 rgba(0,0,0,0.75)' }}
    >
      {children}
    </div>
  );
}
