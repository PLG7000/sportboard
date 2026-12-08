// Wiederkehrende Bausteine der Ansichten: Stepper, Chips, Segment, Felder, Listenzeilen, Kennzahlen.

import { formatNumber, parseNumber } from '../calc.js';
import { h, haptic, icon } from '../dom.js';

/**
 * Stepper −/+ mit Zahlenfeld (Tippen bleibt möglich). onChange(wert) bei jeder Änderung.
 * value null zeigt ein leeres Feld; −/+ starten dann bei `start`.
 */
export function stepper({ label, value, step = 1, min = 0, max = 9999, digits = 2, start = 0, onChange, focusKey, allowEmpty = false }) {
  let current = value;
  const input = h('input', {
    class: 'eingabe',
    type: 'text',
    inputmode: digits > 0 ? 'decimal' : 'numeric',
    enterkeyhint: 'done',
    'aria-label': label,
    value: current === null || current === undefined ? '' : formatNumber(current, digits),
    'data-focus': focusKey,
    onfocus: (event) => event.target.select(),
    onchange: () => {
      const parsed = parseNumber(input.value);
      if (parsed === null) {
        if (allowEmpty && input.value.trim() === '') set(null);
        else input.value = current === null || current === undefined ? '' : formatNumber(current, digits);
        return;
      }
      set(Math.min(max, Math.max(min, parsed)));
    },
  });
  function set(next) {
    current = next === null ? null : Math.round(next * 1000) / 1000;
    input.value = current === null ? '' : formatNumber(current, digits);
    onChange?.(current);
  }
  const move = (direction) => {
    haptic();
    const base = current ?? start;
    // Auf das Raster des Schritts springen (z. B. 21 → 22,5 bei 2,5 kg)
    const snapped = direction > 0
      ? Math.floor(base / step + 1e-9) * step + step
      : Math.ceil(base / step - 1e-9) * step - step;
    set(Math.min(max, Math.max(min, current === null || current === undefined ? base : snapped)));
  };
  const box = h('div', { class: 'stepper' },
    h('button', { type: 'button', class: 'schritt', 'aria-label': `${label} verringern`, onclick: () => move(-1) }, icon('minus')),
    input,
    h('button', { type: 'button', class: 'schritt', 'aria-label': `${label} erhöhen`, onclick: () => move(1) }, icon('plus')));
  return label ? h('div', { class: 'stepper-feld' }, h('span', { class: 'feld-label' }, label), box) : box;
}

/** Waagerechte Chips; `selected` ist ein Wert oder eine Liste (Mehrfachauswahl). */
export function chips({ items, selected, onSelect, wrap = false, extra = null, label }) {
  const isSelected = (value) => (Array.isArray(selected) ? selected.includes(value) : selected === value);
  return h('div', { class: `chips${wrap ? ' umbruch' : ''}`, role: 'group', 'aria-label': label },
    items.map(({ value, label: text }) => h('button', {
      type: 'button',
      class: 'chip',
      'aria-pressed': isSelected(value) ? 'true' : 'false',
      onclick: () => { haptic(); onSelect(value); },
    }, text)),
    extra);
}

export function segment({ items, selected, onSelect, label }) {
  return h('div', { class: 'segment', role: 'group', 'aria-label': label },
    items.map(({ value, label: text }) => h('button', {
      type: 'button',
      'aria-pressed': selected === value ? 'true' : 'false',
      onclick: () => { haptic(); onSelect(value); },
    }, text)));
}

/** Beschriftetes Feld (input, textarea oder select). */
export function field(label, control) {
  return h('label', { class: 'feld' }, h('span', { class: 'feld-label' }, label), control);
}

export function textInput({ value, placeholder, onCommit, focusKey, type = 'text', maxlength, inputmode }) {
  return h('input', {
    class: 'eingabe',
    type,
    value: value ?? '',
    placeholder,
    maxlength,
    inputmode,
    autocomplete: 'off',
    'data-focus': focusKey,
    onchange: (event) => onCommit(event.target.value),
  });
}

export function toggle({ label, checked, onChange }) {
  return h('label', { class: 'schalter-zeile' },
    h('span', {}, label),
    h('input', { type: 'checkbox', class: 'schalter', role: 'switch', checked, onchange: (event) => onChange(event.target.checked) }));
}

/** Listenzeile zum Antippen: Titel, Unterzeile, Wert rechts, Pfeil. */
export function row({ title, sub, value, onClick, chevron = true }) {
  return h('li', {}, h('button', { type: 'button', class: 'zeile', onclick: onClick },
    h('span', { class: 'zeile-text' },
      h('span', { class: 'zeile-titel' }, title),
      sub ? h('span', { class: 'zeile-unter' }, sub) : null),
    value != null ? h('span', { class: 'zeile-wert' }, value) : null,
    chevron ? icon('chevron') : null));
}

/** Kennzahlen nebeneinander: [{ label, value, unit }] */
export function stats(items) {
  return h('div', { class: `zahlen${items.length === 2 ? ' zwei' : ''}` },
    items.map(({ label, value, unit, className }) => h('div', { class: 'zahl' },
      h('p', { class: 'zahl-label' }, label),
      h('p', { class: `zahl-wert${className ? ` ${className}` : ''}` }, value, unit ? h('small', {}, unit) : null))));
}

export function section(text) {
  const [first, ...rest] = text.split(' ');
  return h('h2', { class: 'abschnitt' }, h('strong', {}, first), rest.length ? ` ${rest.join(' ')}` : '');
}

/** Datum 'JJJJ-MM-TT' kurz und lesbar: „Di., 8. Dez.“ */
export function formatDate(text, { year = false } = {}) {
  if (!text) return '–';
  const [y, m, d] = text.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
}

/** Uhrzeit aus 'JJJJ-MM-TTTHH:MM:SS' → 'HH:MM' */
export const timeOf = (stamp) => (stamp ? stamp.slice(11, 16) : '');
