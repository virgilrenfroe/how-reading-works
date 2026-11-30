/** One polite live region per page. Short messages only. */
let el = null;
export function initLive() {
  el = document.getElementById('live');
  return el;
}
export function announce(text) {
  if (!el) initLive();
  if (!el) return;
  el.textContent = '';
  // A new text node after a tick makes screen readers repeat identical messages.
  setTimeout(() => { el.textContent = text; }, 30);
}
