// Blatt von unten (<dialog class="blatt">) und Rückfrage (<dialog class="dialog">), wie in der SATE App.
// Es gibt genau ein Blatt; ein neues ersetzt den Inhalt des offenen. Nach unten ziehen am Kopf schließt es.

import { h, icon } from '../dom.js';

const sheet = document.getElementById('blatt');
const sheetTitle = document.getElementById('blatt-titel');
const sheetBody = document.getElementById('blatt-inhalt');
const sheetClose = document.getElementById('blatt-zu');
const dialog = document.getElementById('dialog');

let onCloseHandler = null;
let rerender = null;

sheetClose.append(icon('close'));
sheetClose.addEventListener('click', () => closeSheet());
// Escape oder Zurück-Geste: weich schließen statt abrupt
sheet.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeSheet();
});
// Tipp auf den abgedunkelten Hintergrund schließt
sheet.addEventListener('click', (event) => {
  if (event.target === sheet) closeSheet();
});

/**
 * Blatt öffnen. `build()` liefert den Inhalt (Node oder Liste); es wird bei Datenänderungen
 * erneut aufgerufen (refreshSheet), solange das Blatt offen ist. Liefert build() null, schließt es.
 */
export function openSheet({ title, build, onClose }) {
  onCloseHandler = onClose ?? null;
  rerender = () => {
    const content = build();
    if (content === null) {
      closeSheet();
      return;
    }
    sheetBody.replaceChildren(...[content].flat(Infinity).filter((c) => c != null && c !== false));
  };
  sheetTitle.textContent = title;
  sheet.classList.remove('geht');
  rerender();
  if (!sheet.open) {
    sheet.showModal();
    sheetBody.scrollTop = 0;
    sheetTitle.focus({ preventScroll: true });
  }
}

/** Inhalt neu bauen (nach Datenänderung), ohne Eingaben in Feldern mit Fokus zu verlieren. */
export function refreshSheet() {
  if (!sheet.open || !rerender) return;
  const active = document.activeElement;
  if (active && sheetBody.contains(active) && active.matches('input, textarea, select')) return;
  const scroll = sheetBody.scrollTop;
  rerender();
  sheetBody.scrollTop = scroll;
}

export const sheetIsOpen = () => sheet.open;

export function closeSheet() {
  if (!sheet.open || sheet.classList.contains('geht')) return;
  sheet.classList.add('geht');
  const done = () => {
    sheet.classList.remove('geht');
    sheet.close();
    sheetBody.replaceChildren();
    rerender = null;
    const handler = onCloseHandler;
    onCloseHandler = null;
    handler?.();
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) done();
  else setTimeout(done, 230);
}

// Nach unten ziehen am Kopf schließt (vereinfachte Form der SATE-Geste).
(() => {
  const head = sheet.querySelector('.blatt-kopf');
  let start = null;
  head.addEventListener('touchstart', (event) => {
    if (event.touches.length === 1 && !event.target.closest('button')) start = { y: event.touches[0].clientY, t: event.timeStamp };
  }, { passive: true });
  head.addEventListener('touchmove', (event) => {
    if (!start) return;
    const dy = Math.max(0, event.touches[0].clientY - start.y);
    sheet.style.transform = `translate3d(0, ${dy}px, 0)`;
  }, { passive: true });
  head.addEventListener('touchend', (event) => {
    if (!start) return;
    const dy = event.changedTouches[0].clientY - start.y;
    const speed = dy / Math.max(1, event.timeStamp - start.t);
    start = null;
    sheet.style.transform = '';
    if (dy > 120 || (dy > 30 && speed > 0.5)) closeSheet();
  }, { passive: true });
})();

/** Rückfrage mit zwei Knöpfen. Gibt ein Promise auf true (bestätigt) oder false zurück. */
export function confirmDialog({ title, text, confirmLabel = 'Löschen', danger = true }) {
  return new Promise((resolve) => {
    const finish = (value) => {
      dialog.close();
      resolve(value);
    };
    dialog.replaceChildren(
      h('p', { class: 'dialog-titel' }, title),
      text ? h('p', {}, text) : null,
      h('div', { class: 'dialog-knoepfe' },
        h('button', { type: 'button', class: 'knopf klein', onclick: () => finish(false) }, 'Abbrechen'),
        h('button', { type: 'button', class: `knopf klein ${danger ? 'gefahr' : 'akzent'}`, onclick: () => finish(true) }, confirmLabel)),
    );
    dialog.oncancel = (event) => {
      event.preventDefault();
      finish(false);
    };
    dialog.showModal();
  });
}
