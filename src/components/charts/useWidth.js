import { useLayoutEffect, useRef, useState } from 'react';

// Measures a container's width so SVG charts can render at real pixel size.
export function useWidth(initial = 600) {
  const ref = useRef(null);
  const [width, setWidth] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return undefined;
    const update = () => setWidth(ref.current.getBoundingClientRect().width || initial);
    update();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(update);
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [initial]);
  return [ref, width];
}
