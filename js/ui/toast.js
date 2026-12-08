// Kurze Meldung über der Leiste (Glas wie die Leiste), optional mit Aktion („Rückgängig“, „Erneut versuchen“).

import { h, icon } from '../dom.js';

const MAX_VISIBLE = 3;

export function toast(message, { actionLabel, onAction, duration = 4000, error = false } = {}) {
  const region = document.getElementById('toasts');
  // Gleiche Meldung nicht stapeln.
  for (const existing of region.children) {
    if (existing.dataset.message === message) existing.remove();
  }
  const el = h('div', { class: `toast${error ? ' fehler' : ''}`, 'data-message': message, role: error ? 'alert' : 'status' },
    icon(error ? 'close' : 'check'),
    h('span', {}, message),
    actionLabel
      ? h('button', { type: 'button', class: 'toast-aktion', onclick: () => { dismiss(); onAction?.(); } }, actionLabel)
      : null);
  region.append(el);
  while (region.children.length > MAX_VISIBLE) region.firstElementChild.remove();

  const timer = setTimeout(dismiss, duration);
  function dismiss() {
    clearTimeout(timer);
    el.classList.add('geht');
    setTimeout(() => el.remove(), 180);
  }
  return dismiss;
}
