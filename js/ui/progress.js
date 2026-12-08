// Reiter „Fortschritt“: 1RM-Verlauf je Übung, Tonnage je Woche, Sätze je Muskel im Vergleich zur
// Empfehlung (Volumen-Check der alten Excel) und Körpergewicht.

import { ROMAN, formatNumber, isoWeek } from '../calc.js';
import { fill, h, preserveFocus, title } from '../dom.js';
import { bodyweightHistory, currentCycleWeek, exercisesWithHistory, muscleVolume, oneRepMaxHistory, weeklyTonnage } from '../model.js';
import { barChart, lineChart } from './chart.js';
import { chips, section, segment } from './parts.js';

let selectedExerciseId = null;
let volumeWeek = null;
const rerender = () => document.dispatchEvent(new CustomEvent('sportboard:render'));
const shortDate = (text) => {
  const [, m, d] = text.split('-');
  return `${Number(d)}.${Number(m)}.`;
};

export function createProgress(root) {
  function render(state) {
    preserveFocus(root, () => fill(root, build(state.data)));
  }
  return { render };
}

function build(data) {
  const content = [title('Dein Fortschritt')];
  const exercises = exercisesWithHistory(data).filter((e) => !e.is_iso);

  // 1RM je Übung
  content.push(section('Geschätztes 1RM'));
  if (!exercises.length) {
    content.push(h('p', { class: 'leer' }, 'Sobald du Sätze einträgst, siehst du hier den Verlauf je Übung.'));
  } else {
    if (!exercises.some((e) => e.id === selectedExerciseId)) selectedExerciseId = exercises[0].id;
    const points = oneRepMaxHistory(data, selectedExerciseId);
    const latest = points.at(-1);
    const best = Math.max(...points.map((p) => p.value));
    const change = points.length > 1 ? latest.value - points[0].value : null;
    content.push(
      chips({
        label: 'Übung',
        items: exercises.map((e) => ({ value: e.id, label: e.name })),
        selected: selectedExerciseId,
        onSelect: (id) => { selectedExerciseId = id; rerender(); },
      }),
      h('p', { class: 'gross-zahl' }, formatNumber(latest.value), h('small', {}, 'kg')),
      h('p', { class: 'hinweis', style: { margin: '0 0 4px' } }, [
        `zuletzt ${shortDate(latest.date)}`,
        `Bestwert ${formatNumber(best)} kg`,
        change !== null ? `${change >= 0 ? '+' : ''}${formatNumber(change)} kg seit ${shortDate(points[0].date)}` : null,
      ].filter(Boolean).join(' · ')),
      lineChart(points.map((p) => ({ label: shortDate(p.date), value: p.value })), { label: '1RM-Verlauf' }),
    );
  }

  // Tonnage je Woche
  const tonnage = weeklyTonnage(data, 12);
  content.push(
    section('Tonnage pro Woche'),
    h('p', { class: 'hinweis', style: { margin: '-4px 0 0' } }, 'Last = (kg + Zusatz) × Wdh., in Tonnen, letzte 12 Wochen'),
    barChart(tonnage.map((w) => ({ label: `KW${isoWeek(w.monday).week}`, value: w.tons })), { label: 'Tonnage pro Woche', digits: 1 }),
  );

  // Sätze je Muskel
  const week = volumeWeek ?? currentCycleWeek(data) ?? 1;
  const rows = muscleVolume(data, week);
  content.push(
    section('Sätze pro Muskel'),
    segment({
      label: 'Plan-Woche',
      items: [1, 2, 3].map((w) => ({ value: w, label: `Plan Woche ${ROMAN[w]}` })),
      selected: week,
      onSelect: (w) => { volumeWeek = w; rerender(); },
    }),
    h('p', { class: 'hinweis', style: { margin: '-6px 0 8px' } }, 'Balken: erledigt in dieser Kalenderwoche · Strich: geplant · grün: Empfehlung'),
    h('ul', { class: 'volumen' }, rows.map((r) => {
      const scaleMax = Math.max(r.target?.[1] ?? 0, r.planned, r.done, 1) * 1.1;
      const pct = (value) => `${Math.min(100, (value / scaleMax) * 100)}%`;
      const status = r.target ? (r.planned < r.target[0] ? 'warn' : r.planned > r.target[1] ? 'schlecht' : 'gut') : '';
      return h('li', {},
        h('div', { class: 'volumen-kopf' },
          h('span', {}, r.label),
          h('span', {}, `${r.done} erledigt · `, h('strong', { class: status }, `${r.planned} geplant`), r.target ? ` · Ziel ${r.target[0]}–${r.target[1]}` : '')),
        h('div', { class: 'volumen-bahn' },
          r.target ? h('span', { class: 'volumen-ziel', style: { left: pct(r.target[0]), width: `calc(${pct(r.target[1])} - ${pct(r.target[0])})` } }) : null,
          h('span', { class: 'volumen-wert', style: { width: pct(r.done) } }),
          r.planned ? h('span', { class: 'volumen-plan', style: { left: pct(r.planned) } }) : null));
    })),
  );

  // Körpergewicht
  const weights = bodyweightHistory(data);
  if (weights.length > 1) {
    content.push(
      section('Körpergewicht'),
      lineChart(weights.map((p) => ({ label: shortDate(p.date), value: p.value })), { label: 'Körpergewicht', digits: 1 }),
    );
  }
  return content;
}
