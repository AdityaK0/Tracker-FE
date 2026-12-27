// Opens the global AI check-in dialog, optionally prefilled with text.
export function openCheckIn(text = '') {
  window.dispatchEvent(new CustomEvent('open-checkin', { detail: { text } }));
}
