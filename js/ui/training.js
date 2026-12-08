// Reiter „Training“ (Plus-Kreis in der Mitte): Einheit starten und Satz für Satz eintragen.
// Pro Übung: Ziel der Woche aus dem Plan, Gewichtsvorschlag, Werte vom letzten Mal, eingetragene Sätze
// und eine Eingabe mit −/+ für Gewicht und Wiederholungen.

import { ROMAN, formatNumber, repRange } from '../calc.js';
import { fill, h, icon, preserveFocus, title } from '../dom.js';
import { timestamp } from '../rules.js';
import {
  activeSession, currentCycleWeek, dayById, exerciseById, exerciseIdsOfSession, lastBodyweight, liveDays,
  nextDay, planOfDay, previousPerformance, setsOfSession, suggestionFor, today, weekTarget,
} from '../model.js';
import { actions } from '../store.js';
import { openExercisePicker, openSessionSheet, openSetSheet, setText } from './editors.js';
import { chips, formatDate, segment, stepper, timeOf } from './parts.js';
import { confirmDialog } from './sheet.js';
import { toast } from './toast.js';

// Auswahl vor dem Start (bleibt beim Neu-Zeichnen erhalten)
const setup = { dayId: null, week: null, bodyweight: undefined };
// Eingaben je Übung, noch nicht gespeichert: Schlüssel `${sessionId}:${exerciseId}`
const drafts = new Map();
// Zur Einheit hinzugefügte Übungen außerhalb des Plans, solange noch kein Satz eingetragen ist
const added = new Map();

/** Vom Start-Reiter aus: Tag vorwählen. */
export function prepareTraining(dayId) {
  setup.dayId = dayId;
}

export function createTraining(root, { showTab }) {
  function render(state) {
    preserveFocus(root, () => fill(root, build(state.data, showTab)));
  }
  return { render };
}

function build(data, showTab) {
  const session = activeSession(data);
  return session ? running(data, session) : startForm(data, showTab);
}

// ── Vor dem Start ────────────────────────────────────────────────────────────
function startForm(data, showTab) {
  const days = liveDays(data);
  const content = [title('Neu trainieren')];
  if (!days.length) {
    content.push(
      h('p', { class: 'leer' }, 'Lege zuerst im Plan einen Trainingstag mit Übungen an.'),
      h('button', { type: 'button', class: 'knopf akzent', onclick: () => showTab('plan') }, 'Zum Plan'));
    return content;
  }
  if (!days.some((d) => d.id === setup.dayId)) setup.dayId = nextDay(data)?.id ?? days[0].id;
  const cycle = currentCycleWeek(data);
  const week = setup.week ?? cycle ?? 1;
  const bodyweight = setup.bodyweight === undefined ? lastBodyweight(data)?.value ?? null : setup.bodyweight;
  const plan = planOfDay(data, setup.dayId);
  const plannedSets = plan.reduce((sum, item) => sum + (weekTarget(item, week)?.sets ?? 0), 0);

  content.push(
    h('p', { class: 'unter' }, formatDate(today())),
    h('div', { class: 'klein-titel' }, 'Trainingstag'),
    chips({
      label: 'Trainingstag',
      items: days.map((d) => ({ value: d.id, label: d.name })),
      selected: setup.dayId,
      onSelect: (id) => { setup.dayId = id; rerender(); },
    }),
    h('p', { class: 'hinweis', style: { margin: '-6px 0 0' } },
      plan.length ? `${plan.length} Übungen · ${plannedSets} Sätze in Woche ${ROMAN[week]}` : 'Für diesen Tag ist noch nichts geplant.'),
    h('div', { class: 'klein-titel' }, 'Woche im Zyklus'),
    segment({
      label: 'Woche im Zyklus',
      items: [1, 2, 3].map((w) => ({ value: w, label: `Woche ${ROMAN[w]}` })),
      selected: week,
      onSelect: (w) => { setup.week = w; rerender(); },
    }),
    cycle ? null : h('p', { class: 'hinweis', style: { margin: '-8px 0 0' } }, 'Tipp: Mit einem Zyklusstart (Start → Einstellungen) wählt die App die Woche selbst.'),
    h('div', { class: 'klein-titel' }, 'Körpergewicht (kg)'),
    stepper({ label: 'Körpergewicht', value: bodyweight, step: 0.1, digits: 1, min: 20, max: 400, start: 75, allowEmpty: true, onChange: (v) => { setup.bodyweight = v; } }),
    h('div', { class: 'knopf-reihe' }, h('button', {
      type: 'button',
      class: 'knopf akzent',
      onclick: () => {
        actions.put('sessions', {
          day_id: setup.dayId,
          date: today(),
          cycle_week: week,
          bodyweight: setup.bodyweight === undefined ? bodyweight : setup.bodyweight,
          started_at: timestamp(),
        });
        Object.assign(setup, { week: null, bodyweight: undefined });
      },
    }, icon('plus'), 'Training starten')),
  );
  return content;
}

// Neu zeichnen ohne Store-Änderung (Auswahl vor dem Start): über ein Ereignis an main.js
const rerender = () => document.dispatchEvent(new CustomEvent('sportboard:render'));

// ── Laufende Einheit ─────────────────────────────────────────────────────────
function running(data, session) {
  const day = dayById(data, session.day_id);
  const plan = planOfDay(data, session.day_id);
  const sets = setsOfSession(data, session.id);
  const logged = exerciseIdsOfSession(data, session);
  const extra = (added.get(session.id) ?? []).filter((id) => !logged.includes(id));
  const ids = [...plan.map((p) => p.exercise_id), ...logged.filter((id) => !plan.some((p) => p.exercise_id === id)), ...extra]
    .filter((id, i, all) => all.indexOf(id) === i);

  return [
    title(day?.name ?? 'Training'),
    h('p', { class: 'unter' }, `Woche ${ROMAN[session.cycle_week]} · seit ${timeOf(session.started_at)} · ${sets.length} ${sets.length === 1 ? 'Satz' : 'Sätze'}`),
    ids.length ? null : h('p', { class: 'leer' }, 'Für diesen Tag ist nichts geplant. Füge unten eine Übung hinzu.'),
    ids.map((id) => exerciseBlock(data, session, exerciseById(data, id), plan.find((p) => p.exercise_id === id))),
    h('button', {
      type: 'button',
      class: 'link-knopf',
      onclick: () => openExercisePicker({
        title: 'Übung hinzufügen',
        exclude: ids,
        onPick: (id) => {
          added.set(session.id, [...(added.get(session.id) ?? []), id]);
          rerender();
        },
      }),
    }, icon('plus'), 'Übung hinzufügen'),
    h('div', { class: 'knopf-reihe' },
      h('button', {
        type: 'button',
        class: 'knopf haupt',
        onclick: async () => {
          const ok = await confirmDialog({ title: 'Training beenden?', text: `${sets.length} Sätze eingetragen.`, confirmLabel: 'Beenden', danger: false });
          if (!ok) return;
          actions.put('sessions', { id: session.id, ended_at: timestamp() });
          added.delete(session.id);
          for (const key of [...drafts.keys()]) if (key.startsWith(`${session.id}:`)) drafts.delete(key);
          toast('Training gespeichert. Stark!');
        },
      }, icon('stop'), 'Training beenden'),
      h('button', { type: 'button', class: 'knopf', onclick: () => openSessionSheet(session.id) }, 'Einheit bearbeiten'),
      h('button', {
        type: 'button',
        class: 'link-knopf gefahr',
        onclick: async () => {
          const ok = await confirmDialog({ title: 'Training verwerfen?', text: 'Die Einheit und alle Sätze werden gelöscht.', confirmLabel: 'Verwerfen' });
          if (ok) actions.remove('sessions', session.id, 'Einheit');
        },
      }, 'Training verwerfen')),
  ];
}

function exerciseBlock(data, session, exercise, planItem) {
  if (!exercise) return null;
  const key = `${session.id}:${exercise.id}`;
  const done = setsOfSession(data, session.id).filter((s) => s.exercise_id === exercise.id);
  const target = weekTarget(planItem, session.cycle_week);
  const suggestion = suggestionFor(data, exercise, planItem, session.cycle_week, session.id);
  const previous = previousPerformance(data, exercise.id, session.id);
  const unit = exercise.is_iso ? 's' : '';

  // Vorbelegung: letzter Satz von heute, sonst Vorschlag bzw. letztes Mal; Wdh. = obere Grenze des Ziels
  let draft = drafts.get(key);
  if (!draft) {
    const lastToday = done.at(-1);
    const lastTime = previous?.sets.at(-1);
    draft = {
      kg: lastToday?.kg ?? suggestion?.kg ?? lastTime?.kg ?? null,
      reps: lastToday?.reps ?? target?.repMax ?? lastTime?.reps ?? null,
      extra_kg: lastToday?.extra_kg ?? null,
      note: '',
      more: false,
    };
    drafts.set(key, draft);
  }

  const goal = target && (target.sets || target.repMax)
    ? [
      `${target.sets || '–'} × ${repRange(target.repMin, target.repMax) || '–'}${unit ? ' s' : ''}`,
      target.rir !== null && target.rir !== undefined ? `RIR ${target.rir}` : null,
      planItem.tempo ? `Tempo ${planItem.tempo}` : null,
      planItem.rest ? `Pause ${planItem.rest}` : null,
      planItem.goal === 'feeling' ? 'Go for Feeling' : null,
    ].filter(Boolean).join(' · ')
    : planItem ? 'Kein Ziel für diese Woche' : 'Nicht im Plan';
  const nextNo = done.length + 1;

  const save = () => {
    if (draft.reps === null || draft.reps === undefined) {
      toast(exercise.is_iso ? 'Bitte die Sekunden eintragen.' : 'Bitte die Wiederholungen eintragen.', { error: true });
      return;
    }
    actions.put('sets', {
      session_id: session.id,
      exercise_id: exercise.id,
      set_no: nextNo,
      kg: draft.kg ?? 0,
      reps: Math.round(draft.reps),
      extra_kg: draft.extra_kg || null,
      note: draft.note.trim() || null,
    });
    draft.note = '';
  };

  return h('article', { class: 'uebung' },
    h('div', { class: 'uebung-kopf' },
      h('div', {},
        h('h3', { class: 'uebung-name' }, exercise.name),
        h('p', { class: 'uebung-ziel' }, goal)),
      exercise.video_url
        ? h('a', { class: 'rund leise', href: exercise.video_url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Video zu ${exercise.name}` }, icon('video'))
        : null),
    suggestion
      ? h('p', { class: 'vorschlag' }, `Vorschlag ${formatNumber(suggestion.kg, 2)} kg`,
        h('small', {}, `1RM ${formatNumber(suggestion.best1RM)} kg → ${suggestion.effectiveReps} Wdh.`))
      : null,
    previous
      ? h('p', { class: 'letztes' }, `Letztes Mal (${formatDate(previous.session.date)}): `,
        previous.sets.map((s) => `${formatNumber(s.kg, 2)}×${s.reps}${s.extra_kg ? `+${formatNumber(s.extra_kg, 2)}` : ''}`).join(' · '))
      : null,
    done.length ? h('ul', { class: 'saetze' }, done.map((set) => h('li', {}, h('button', { type: 'button', class: 'satz', onclick: () => openSetSheet(set.id) },
      h('span', { class: 'satz-nr' }, String(set.set_no)),
      h('span', { class: 'satz-wert' }, setText(set, exercise.is_iso), set.note ? h('span', { class: 'satz-notiz' }, set.note) : null),
      icon('pencil'))))) : null,
    h('div', { class: 'eintrag' },
      stepper({
        label: 'kg',
        value: draft.kg,
        step: exercise.increment_kg || 1,
        digits: 2,
        start: suggestion?.kg ?? 0,
        allowEmpty: true,
        focusKey: `${key}:kg`,
        onChange: (v) => { draft.kg = v; },
      }),
      stepper({
        label: exercise.is_iso ? 'Sek.' : 'Wdh.',
        value: draft.reps,
        digits: 0,
        start: target?.repMax ?? 10,
        allowEmpty: true,
        focusKey: `${key}:reps`,
        onChange: (v) => { draft.reps = v; },
      }),
      draft.more
        ? h('div', { class: 'eintrag-mehr' },
          stepper({ label: 'Zusatz (kg)', value: draft.extra_kg, step: 1, digits: 2, allowEmpty: true, focusKey: `${key}:extra`, onChange: (v) => { draft.extra_kg = v; } }),
          h('input', {
            class: 'eingabe',
            type: 'text',
            placeholder: 'Notiz zum Satz',
            value: draft.note,
            'data-focus': `${key}:note`,
            oninput: (event) => { draft.note = event.target.value; },
          }))
        : h('button', { type: 'button', class: 'link-knopf', onclick: () => { draft.more = true; rerender(); } }, 'Zusatzgewicht oder Notiz'),
      h('button', { type: 'button', class: 'knopf akzent', onclick: save },
        icon('check'),
        target?.sets && nextNo <= target.sets ? `Satz ${nextNo} von ${target.sets} speichern` : `Satz ${nextNo} speichern`)));
}
