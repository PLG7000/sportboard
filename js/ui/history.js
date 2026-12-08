// Reiter „Verlauf“: Kalender mit Trainingstagen und alle bisherigen Einheiten (ansehen, korrigieren, löschen).

import { dateKey, formatDuration, formatNumber } from '../calc.js';
import { fill, h, icon, preserveFocus, title } from '../dom.js';
import { dayById, sessionStats, sessionsNewestFirst, today } from '../model.js';
import { openSessionSheet } from './editors.js';
import { formatDate, row } from './parts.js';

const PAGE = 30;
let monthOffset = 0; // 0 = aktueller Monat, −1 = Vormonat …
let shown = PAGE;
const rerender = () => document.dispatchEvent(new CustomEvent('sportboard:render'));

export function createHistory(root) {
  function render(state) {
    preserveFocus(root, () => fill(root, build(state.data)));
  }
  return { render };
}

function calendar(data) {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Montag zuerst
  const trained = new Set(data.sessions.map((s) => s.date));
  const todayKey = today();
  const count = data.sessions.filter((s) => s.date.startsWith(dateKey(first).slice(0, 7))).length;
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(h('span', {}));
  for (let d = 1; d <= daysInMonth; d++) {
    const key = dateKey(new Date(first.getFullYear(), first.getMonth(), d));
    cells.push(h('span', { class: `tag${trained.has(key) ? ' trainiert' : ''}${key === todayKey ? ' heute' : ''}` }, String(d)));
  }
  return [
    h('div', { class: 'kalender-kopf' },
      h('button', { type: 'button', class: 'rund', 'aria-label': 'Vormonat', onclick: () => { monthOffset--; rerender(); } }, icon('back')),
      h('div', { style: { 'text-align': 'center' } },
        h('strong', {}, first.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })),
        h('p', { class: 'hinweis', style: { margin: 0 } }, `${count} ${count === 1 ? 'Einheit' : 'Einheiten'}`)),
      h('button', { type: 'button', class: 'rund', 'aria-label': 'Nächster Monat', disabled: monthOffset >= 0, onclick: () => { monthOffset++; rerender(); } }, icon('chevron'))),
    h('div', { class: 'kalender', 'aria-hidden': 'true' },
      ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => h('span', { class: 'wt' }, d)),
      cells),
  ];
}

function build(data) {
  const sessions = sessionsNewestFirst(data);
  const content = [title('Dein Verlauf'), h('p', { class: 'unter' }, `${sessions.length} Einheiten insgesamt`), ...calendar(data)];
  if (!sessions.length) {
    content.push(h('p', { class: 'leer' }, 'Noch keine Einheiten. Starte dein erstes Training über den Plus-Kreis.'));
    return content;
  }
  content.push(
    h('div', { class: 'klein-titel', style: { 'margin-top': '28px' } }, 'Alle Einheiten'),
    h('ul', { class: 'liste' }, sessions.slice(0, shown).map((session) => {
      const s = sessionStats(data, session);
      const running = session.started_at && !session.ended_at;
      return row({
        title: `${dayById(data, session.day_id)?.name ?? 'Einheit'}${running ? ' · läuft' : ''}`,
        sub: `${formatDate(session.date, { year: !session.date.startsWith(String(new Date().getFullYear())) })} · ${formatDuration(s.duration)} · ${s.sets} Sätze`,
        value: `${formatNumber(s.load / 1000, 2)} t`,
        onClick: () => openSessionSheet(session.id),
      });
    })),
    sessions.length > shown
      ? h('button', { type: 'button', class: 'link-knopf', onclick: () => { shown += PAGE; rerender(); } }, `Weitere ${Math.min(PAGE, sessions.length - shown)} anzeigen`)
      : null,
  );
  return content;
}
