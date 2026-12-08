// DOM-Helfer: Elemente per Funktion bauen statt per innerHTML (kein Escaping nötig).

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'style') for (const [prop, v] of Object.entries(value)) el.style.setProperty(prop, v);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (key === 'value' || key === 'checked') el[key] = value;
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

// Feste, vertrauenswürdige Linien-Icons (24 × 24, Strich über CSS-Klasse .icon wie in der SATE App).
const ICONS = {
  home: '<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v11h4.5v-6h4v6h4.5V9"/>',
  plan: '<rect x="4.5" y="3.5" width="15" height="17" rx="2.5"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  chart: '<path d="M4 19.5h16"/><path d="M5 15l4.5-4.5 3.5 3 6-6.5"/><path d="M15 7h4v4"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4.5h-4.5"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  chevron: '<path d="M9 5.5 15.5 12 9 18.5"/>',
  back: '<path d="M15 5.5 8.5 12l6.5 6.5"/>',
  up: '<path d="M6 14.5 12 8.5l6 6"/>',
  down: '<path d="M6 9.5l6 6 6-6"/>',
  trash: '<path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l.8 12.2a1.5 1.5 0 0 0 1.5 1.3h6.4a1.5 1.5 0 0 0 1.5-1.3l.8-12.2M10 10.5v6M14 10.5v6"/>',
  pencil: '<path d="M15.5 4.5l4 4L9 19H5v-4z"/>',
  video: '<rect x="3.5" y="6" width="12" height="12" rx="2.5"/><path d="M15.5 10.5 20.5 7.5v9l-5-3z"/>',
  logout: '<path d="M10 4.5H5.5v15H10M15 8l4 4-4 4M19 12H9.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  minus: '<path d="M5.5 12h13"/>',
  offline: '<path d="M4 9.5a12 12 0 0 1 16 0"/><path d="M7 13a7.5 7.5 0 0 1 10 0"/><path d="M10 16.5a3 3 0 0 1 4 0"/><path d="M4 4l16 16"/>',
  dumbbell: '<path d="M6.5 7.5v9M17.5 7.5v9M3.5 10v4M20.5 10v4M6.5 12h11"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
};

const templates = new Map();

export function icon(name, className = 'icon') {
  let template = templates.get(name);
  if (!template) {
    template = document.createElement('template');
    template.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
    templates.set(name, template);
  }
  const svg = template.content.firstElementChild.cloneNode(true);
  svg.setAttribute('class', className);
  return svg;
}

/**
 * Fokus über ein Neu-Zeichnen hinweg erhalten – inklusive Cursorposition und noch nicht
 * gespeicherter Eingabe. Fokussierbare Elemente tragen dafür ein data-focus-Attribut.
 */
export function preserveFocus(root, render) {
  const active = document.activeElement;
  const key = active && root.contains(active) ? active.dataset.focus : undefined;
  const isText = key && (active.tagName === 'TEXTAREA' || (active.tagName === 'INPUT' && ['text', 'search', 'url'].includes(active.type)));
  const snapshot = isText ? { value: active.value, start: active.selectionStart, end: active.selectionEnd } : null;

  render();

  if (!key) return;
  const next = root.querySelector(`[data-focus="${CSS.escape(key)}"]`);
  if (!next) return;
  if (snapshot) next.value = snapshot.value;
  next.focus({ preventScroll: true });
  if (snapshot) next.setSelectionRange(snapshot.start, snapshot.end);
}

/** Überschrift im SATE-Stil: erstes Wort fett („**Hallo** Paul“). */
export function title(text, tag = 'h1', className = 'titel') {
  const [first, ...rest] = String(text).split(' ');
  return h(tag, { class: className }, h('strong', {}, first), rest.length ? ` ${rest.join(' ')}` : '');
}

/** Kurzes Antippen-Feedback (wo das Gerät es kann). */
export function haptic() {
  try {
    navigator.vibrate?.(8);
  } catch {
    // ohne Vibration
  }
}

/** Inhalt ersetzen; verschachtelte Listen werden flach, null/false übersprungen (wie bei h()). */
export function fill(root, children) {
  root.replaceChildren(...[children].flat(Infinity).filter((c) => c != null && c !== false));
}
