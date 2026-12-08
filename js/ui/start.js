// Reiter „Start“: Begrüßung, laufendes bzw. nächstes Training, Woche im Zyklus, diese Woche in Zahlen,
// Körpergewicht, letzte Einheiten und Einstellungen.

import { ROMAN, formatNumber, formatDuration } from '../calc.js';
import { fill, h, icon, preserveFocus, title } from '../dom.js';
import {
  activeSession, currentCycleWeek, dayById, lastBodyweight, nextDay, planOfDay, sessionStats,
  sessionsNewestFirst, setsOfSession, setting, today, weekSummary, weekTarget,
} from '../model.js';
import { actions } from '../store.js';
import { openSessionSheet } from './editors.js';
import { field, formatDate, row, section, stats, textInput, timeOf } from './parts.js';
import { confirmDialog } from './sheet.js';
import { prepareTraining } from './training.js';

export function createStart(root, { showTab }) {
  function render(state) {
    preserveFocus(root, () => fill(root, build(state, showTab)));
  }
  return { render };
}

/** „Aktualisiert vor 5 Min.“ */
export function syncedText(state) {
  if (!state.syncedAt) return state.loading ? 'Lädt …' : '';
  const minutes = Math.floor((Date.now() - state.syncedAt.getTime()) / 60_000);
  if (state.loading) return 'Aktualisiert …';
  if (minutes < 1) return 'Gerade aktualisiert';
  if (minutes < 60) return `Aktualisiert vor ${minutes} Min.`;
  return `Aktualisiert ${state.syncedAt.toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
}

function build(state, showTab) {
  const { data } = state;
  const name = setting(data, 'user_name', 'Paul');
  const week = currentCycleWeek(data);
  const content = [
    title(`Hallo ${name}`),
    h('p', { class: 'unter' }, [
      new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }),
      week ? `Woche ${ROMAN[week]} im Zyklus` : null,
    ].filter(Boolean).join(' · ')),
  ];

  // Laufendes oder nächstes Training
  const active = activeSession(data);
  if (active) {
    const sets = setsOfSession(data, active.id).length;
    content.push(h('div', { class: 'kasten akzent' },
      h('p', { class: 'zahl-label' }, 'Training läuft'),
      h('p', { class: 'zahl-wert' }, dayById(data, active.day_id)?.name ?? 'Training'),
      h('p', { class: 'zeile-unter' }, `seit ${timeOf(active.started_at)} · ${sets} ${sets === 1 ? 'Satz' : 'Sätze'}`),
      h('button', { type: 'button', class: 'knopf akzent', onclick: () => showTab('training') }, 'Weiter trainieren')));
  } else {
    const next = nextDay(data);
    if (next) {
      const plan = planOfDay(data, next.id);
      const planned = plan.reduce((sum, item) => sum + (weekTarget(item, week ?? 1)?.sets ?? 0), 0);
      content.push(h('div', { class: 'kasten' },
        h('p', { class: 'zahl-label' }, 'Nächstes Training'),
        h('p', { class: 'zahl-wert' }, next.name),
        h('p', { class: 'zeile-unter' }, `${plan.length} Übungen · ${planned} Sätze${week ? ` in Woche ${ROMAN[week]}` : ''}`),
        h('button', {
          type: 'button',
          class: 'knopf akzent',
          onclick: () => {
            prepareTraining(next.id);
            showTab('training');
          },
        }, icon('plus'), 'Training starten')));
    } else {
      content.push(h('div', { class: 'kasten' },
        h('p', {}, 'Willkommen! Lege im Plan deine Trainingstage und Übungen an.'),
        h('button', { type: 'button', class: 'knopf akzent', onclick: () => showTab('plan') }, 'Plan anlegen')));
    }
  }

  // Diese Woche
  const summary = weekSummary(data);
  content.push(
    section('Diese Woche'),
    stats([
      { label: 'Einheiten', value: String(summary.sessions) },
      { label: 'Sätze', value: String(summary.sets) },
      { label: 'Tonnage', value: formatNumber(summary.tons, 2), unit: 't' },
    ]),
  );

  // Körpergewicht
  const bodyweight = lastBodyweight(data);
  if (bodyweight) {
    content.push(
      section('Körpergewicht'),
      h('p', { class: 'gross-zahl' }, formatNumber(bodyweight.value), h('small', {}, 'kg')),
      h('p', { class: 'hinweis' }, `zuletzt ${formatDate(bodyweight.date)}`),
    );
  }

  // Letzte Einheiten
  const recent = sessionsNewestFirst(data).filter((s) => s.ended_at || !s.started_at).slice(0, 3);
  if (recent.length) {
    content.push(
      section('Zuletzt'),
      h('ul', { class: 'liste' }, recent.map((session) => {
        const s = sessionStats(data, session);
        return row({
          title: dayById(data, session.day_id)?.name ?? 'Einheit',
          sub: `${formatDate(session.date)} · ${formatDuration(s.duration)} · ${s.sets} Sätze`,
          value: `${formatNumber(s.load / 1000, 2)} t`,
          onClick: () => openSessionSheet(session.id),
        });
      })),
    );
  }

  // Einstellungen
  const cycleStart = setting(data, 'cycle_start');
  content.push(
    section('Einstellungen'),
    field('Dein Name', textInput({ value: name, maxlength: 60, focusKey: 'setting-name', onCommit: (value) => value.trim() && actions.setSetting('user_name', value.trim()) })),
    field('Start des 3-Wochen-Zyklus', h('input', {
      class: 'eingabe',
      type: 'date',
      value: cycleStart ?? '',
      onchange: (event) => event.target.value && actions.setSetting('cycle_start', event.target.value),
    })),
    h('p', { class: 'hinweis', style: { margin: '-8px 0 16px' } }, cycleStart
      ? `Ab diesem Tag zählt die App Woche I, II, III und beginnt dann von vorn. Heute: Woche ${week ? ROMAN[week] : '–'}.`
      : 'Ohne Zyklusstart wählst du die Woche beim Trainingsstart selbst.'),
    cycleStart ? null : h('button', { type: 'button', class: 'link-knopf', onclick: () => actions.setSetting('cycle_start', today()) }, 'Zyklus heute starten'),
    h('p', { class: 'hinweis' }, syncedText(state)),
    h('button', {
      type: 'button',
      class: 'link-knopf gefahr',
      onclick: async () => {
        const ok = await confirmDialog({ title: 'Abmelden?', text: 'Zugangscode und gespeicherter Stand werden von diesem Gerät entfernt.', confirmLabel: 'Abmelden' });
        if (ok) actions.logout();
      },
    }, icon('logout'), 'Abmelden'),
  );
  return content;
}
