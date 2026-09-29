import { formatDistanceToNow, format } from 'date-fns';

// Parse an ISO datetime string from the backend — stored in server local time.
export function parseUTC(isoStr) {
  if (!isoStr) return null;
  return new Date(isoStr);
}

// "3 minutes ago", "2 days ago", etc. — displayed in user's local time.
export function timeAgo(isoStr) {
  const d = parseUTC(isoStr);
  if (!d) return 'Never';
  return formatDistanceToNow(d, { addSuffix: true });
}

// "Jul 16, 2026" — in user's local time.
export function formatDate(isoStr, fmt = 'MMM d, yyyy') {
  const d = parseUTC(isoStr);
  if (!d) return '—';
  return format(d, fmt);
}

// "Jul 16, 2026 at 10:42 AM" — full local datetime.
export function formatDateTime(isoStr) {
  return formatDate(isoStr, "MMM d, yyyy 'at' h:mm a");
}

// Parse a date-only "YYYY-MM-DD" string as a local calendar date
// (new Date("YYYY-MM-DD") would read it as UTC midnight and can shift the day).
export function parseLocalDate(ymd) {
  if (!ymd) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatLocalDate(ymd, fmt = 'MMM d, yyyy') {
  const d = parseLocalDate(ymd);
  return d ? format(d, fmt) : '—';
}

export function todayYMD() {
  return format(new Date(), 'yyyy-MM-dd');
}
