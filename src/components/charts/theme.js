// Chart tokens for the app's monochrome theme. Single-series charts use the ink;
// text always uses text tokens, never the mark color.
export const CHART = {
  ink: '#111111',          // series mark
  wash: 'rgba(17,17,17,0.10)',
  grid: '#EFEFEF',          // hairline gridlines
  axis: '#E5E5E5',
  textPrimary: '#111111',
  textSecondary: '#888888',
  textMuted: '#AAAAAA',
  surface: '#FFFFFF',
  font: 11,
};

// Sequential single-hue steps (light → dark) for 0-100% completion cells.
export const SEQUENTIAL = ['#F2F2F2', '#D9D9D9', '#A6A6A6', '#6B6B6B', '#111111'];

export function sequentialColor(pct) {
  if (pct === null || pct === undefined) return '#FFFFFF';
  if (pct <= 0) return SEQUENTIAL[0];
  if (pct < 34) return SEQUENTIAL[1];
  if (pct < 67) return SEQUENTIAL[2];
  if (pct < 100) return SEQUENTIAL[3];
  return SEQUENTIAL[4];
}
