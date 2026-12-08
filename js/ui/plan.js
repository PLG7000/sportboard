// Reiter „Plan“: Trainingstage und ihre Übungen mit der 3-Wochen-Welle (Sätze, Wdh. von–bis, RIR je Woche),
// Tempo, Pause und Ziel; darunter alle Übungen. Alles lässt sich anlegen, bearbeiten und löschen,
// weil der Plan der alten Excel bewusst nicht übernommen wird.

import { MUSCLE_LABELS, ROMAN, formatNumber, parseNumber, repRange } from '../calc.js';
import { fill, h, icon, preserveFocus, title } from '../dom.js';
import { dayById, exerciseById, liveDays, liveExercises, planOfDay } from '../model.js';
import { actions, getState } from '../store.js';
import { openExerciseSheet, openExercisePicker } from './editors.js';
import { chips, field, row, section, segment, textInput } from './parts.js';
import { closeSheet, confirmDialog, openSheet } from './sheet.js';
import { toast } from './toast.js';

let selectedDayId = null;
const data = () => getState().data;
const rerender = () => document.dispatchEvent(new CustomEvent('sportboard:render'));

export function createPlan(root) {
  function render(state) {
    preserveFocus(root, () => fill(root, build(state.data)));
  }
  return { render };
}

/** Kurzform der Welle: „I 2×13–15 @0 · II 3×10–12 @1 · III 3×8–10 @2“ */
export function waveText(item) {
  return [1, 2, 3].map((w) => {
    const sets = item[`w${w}_sets`];
    if (!sets) return null;
    const reps = repRange(item[`w${w}_rep_min`], item[`w${w}_rep_max`]);
    const rir = item[`w${w}_rir`];
    return `${ROMAN[w]} ${sets}×${reps || '–'}${rir !== null && rir !== undefined ? ` @${rir}` : ''}`;
  }).filter(Boolean).join(' · ') || 'Noch keine Sätze geplant';
}

function build(state) {
  const days = liveDays(state);
  if (!days.some((d) => d.id === selectedDayId)) selectedDayId = days[0]?.id ?? null;
  const content = [
    title('Dein Plan'),
    h('p', { class: 'unter' }, days.length ? `${days.length} Trainingstage` : 'Noch keine Trainingstage'),
    chips({
      label: 'Trainingstage',
      items: days.map((d) => ({ value: d.id, label: d.name })),
      selected: selectedDayId,
      onSelect: (id) => { selectedDayId = id; rerender(); },
      extra: h('button', { type: 'button', class: 'chip neu', onclick: () => openDaySheet(null) }, '+ Tag'),
    }),
  ];

  if (!days.length) {
    content.push(h('p', { class: 'leer' }, 'Lege deinen ersten Trainingstag an, z. B. „Upper A“.'));
  } else {
    const day = dayById(state, selectedDayId);
    const plan = planOfDay(state, day.id);
    content.push(
      h('div', { class: 'uebung-kopf' },
        section(day.name),
        h('button', { type: 'button', class: 'link-knopf', style: { 'margin-top': '30px' }, onclick: () => openDaySheet(day.id) }, icon('pencil'), 'Tag')),
      plan.length
        ? h('ul', { class: 'liste' }, plan.map((item) => {
          const exercise = exerciseById(state, item.exercise_id);
          return row({
            title: exercise?.name ?? 'Übung',
            sub: [waveText(item), item.tempo ? `Tempo ${item.tempo}` : null, item.rest ? `Pause ${item.rest}` : null].filter(Boolean).join(' · '),
            onClick: () => openPlanSheet(item.id),
          });
        }))
        : h('p', { class: 'leer' }, 'Noch keine Übungen an diesem Tag.'),
      h('button', {
        type: 'button',
        class: 'link-knopf',
        onclick: () => openExercisePicker({
          title: `Übung zu ${day.name}`,
          exclude: plan.map((p) => p.exercise_id),
          onPick: (exerciseId) => {
            const id = actions.put('plan', { day_id: day.id, exercise_id: exerciseId });
            openPlanSheet(id);
          },
        }),
      }, icon('plus'), 'Übung hinzufügen'),
    );
  }

  const exercises = liveExercises(state);
  content.push(
    section('Alle Übungen'),
    exercises.length
      ? h('ul', { class: 'liste' }, exercises.map((exercise) => row({
        title: exercise.name,
        sub: [
          exercise.muscles.map((m) => MUSCLE_LABELS[m]).join(', ') || null,
          `Schritt ${formatNumber(exercise.increment_kg, 2)} kg`,
          exercise.is_iso ? 'Haltezeit' : null,
        ].filter(Boolean).join(' · '),
        onClick: () => openExerciseSheet(exercise.id),
      })))
      : h('p', { class: 'leer' }, 'Noch keine Übungen.'),
    h('button', { type: 'button', class: 'link-knopf', onclick: () => openExerciseSheet(null) }, icon('plus'), 'Neue Übung'),
  );
  return content;
}

// ── Tag ──────────────────────────────────────────────────────────────────────
function openDaySheet(dayId) {
  openSheet({
    title: dayId ? 'Tag bearbeiten' : 'Neuer Trainingstag',
    build: () => {
      const day = dayId ? dayById(data(), dayId) : null;
      if (dayId && (!day || day.archived_at)) return null;
      const days = liveDays(data());
      const taken = (name) => days.some((d) => d.id !== dayId && d.name.trim().toLowerCase() === name.trim().toLowerCase());
      const nameInput = textInput({ value: day?.name ?? '', placeholder: 'z. B. Upper A', maxlength: 60, focusKey: 'day-name', onCommit: (name) => {
        if (!day || !name.trim()) return;
        if (taken(name)) toast(`Den Tag „${name.trim()}“ gibt es schon.`, { error: true });
        else actions.put('days', { id: day.id, name: name.trim() });
      } });
      const content = [field('Name', nameInput)];
      if (!day) {
        content.push(h('div', { class: 'knopf-reihe' }, h('button', {
          type: 'button',
          class: 'knopf akzent',
          onclick: () => {
            const name = nameInput.value.trim();
            if (!name) return toast('Bitte einen Namen eingeben.', { error: true });
            if (taken(name)) return toast(`Den Tag „${name}“ gibt es schon.`, { error: true });
            selectedDayId = actions.put('days', { name });
            closeSheet();
          },
        }, 'Tag anlegen')));
        return content;
      }
      const index = days.findIndex((d) => d.id === day.id);
      const swap = (other) => {
        actions.put('days', { id: day.id, position: other.position });
        actions.put('days', { id: other.id, position: day.position });
      };
      content.push(
        h('div', { class: 'klein-titel' }, 'Reihenfolge (bestimmt den nächsten Trainingstag)'),
        h('div', { class: 'zwei-spalten' },
          h('button', { type: 'button', class: 'knopf klein', disabled: index === 0, onclick: () => swap(days[index - 1]) }, icon('back'), 'Früher'),
          h('button', { type: 'button', class: 'knopf klein', disabled: index === days.length - 1, onclick: () => swap(days[index + 1]) }, 'Später', icon('chevron'))),
        h('div', { class: 'knopf-reihe' }, h('button', {
          type: 'button',
          class: 'knopf gefahr',
          onclick: async () => {
            const ok = await confirmDialog({ title: `„${day.name}“ löschen?`, text: 'Der Plan dieses Tags wird gelöscht. Bisherige Einheiten bleiben im Verlauf.' });
            if (!ok) return;
            actions.remove('days', day.id, `„${day.name}“`);
            closeSheet();
          },
        }, icon('trash'), 'Tag löschen')),
      );
      return content;
    },
  });
}

// ── Plan-Zeile ───────────────────────────────────────────────────────────────
function openPlanSheet(planId) {
  const item0 = data().plan.find((p) => p.id === planId);
  const exercise0 = item0 && exerciseById(data(), item0.exercise_id);
  openSheet({
    title: exercise0?.name ?? 'Übung im Plan',
    build: () => {
      const item = data().plan.find((p) => p.id === planId);
      if (!item) return null;
      const exercise = exerciseById(data(), item.exercise_id);
      const save = (patch) => actions.put('plan', { id: item.id, ...patch });
      const siblings = planOfDay(data(), item.day_id);
      const index = siblings.findIndex((p) => p.id === item.id);
      const swap = (other) => {
        save({ position: other.position });
        actions.put('plan', { id: other.id, position: item.position });
      };
      const unit = exercise?.is_iso ? 'Sek.' : 'Wdh.';

      // Raster: Zeilen = Wochen, Spalten = Sätze, von, bis, RIR (kleine Zahlenfelder statt 12 Stepper)
      const cell = (week, key, label) => {
        const column = `w${week}_${key}`;
        return h('input', {
          class: 'eingabe',
          type: 'text',
          inputmode: 'numeric',
          'aria-label': `Woche ${ROMAN[week]} ${label}`,
          value: item[column] ?? '',
          placeholder: key === 'sets' ? '0' : '–',
          onfocus: (event) => event.target.select(),
          onchange: (event) => {
            const value = parseNumber(event.target.value);
            if (value === null && key === 'sets') return save({ [column]: 0 });
            if (value !== null && (!Number.isInteger(value) || value < 0)) {
              toast('Bitte eine ganze Zahl eintragen.', { error: true });
              event.target.value = item[column] ?? '';
              return;
            }
            const patch = { [column]: value };
            // „von“ größer als „bis“: die andere Grenze mitziehen statt abzulehnen
            const min = key === 'rep_min' ? value : item[`w${week}_rep_min`];
            const max = key === 'rep_max' ? value : item[`w${week}_rep_max`];
            if (min !== null && max !== null && min > max) patch[key === 'rep_min' ? `w${week}_rep_max` : `w${week}_rep_min`] = value;
            save(patch);
          },
        });
      };
      return [
        h('p', { class: 'unter' }, dayById(data(), item.day_id)?.name ?? ''),
        h('div', { class: 'wochen-raster', role: 'group', 'aria-label': 'Welle über drei Wochen' },
          h('span', {}), h('span', { class: 'feld-label' }, 'Sätze'), h('span', { class: 'feld-label' }, `${unit} von`),
          h('span', { class: 'feld-label' }, 'bis'), h('span', { class: 'feld-label' }, 'RIR'),
          [1, 2, 3].map((week) => [
            h('span', { class: 'wochen-name' }, ROMAN[week]),
            cell(week, 'sets', 'Sätze'), cell(week, 'rep_min', `${unit} von`), cell(week, 'rep_max', `${unit} bis`), cell(week, 'rir', 'RIR'),
          ])),
        h('p', { class: 'hinweis', style: { margin: '0 0 16px' } }, 'RIR = Wiederholungen in Reserve. Aus oberer Grenze + RIR rechnet die App den Gewichtsvorschlag.'),
        h('div', { class: 'zwei-spalten' },
          field('Tempo (E/B/C/T)', textInput({ value: item.tempo, placeholder: 'z. B. 3010', maxlength: 20, onCommit: (tempo) => save({ tempo: tempo.trim() || null }) })),
          field('Pause', textInput({ value: item.rest, placeholder: 'auto, ss, 90 s', maxlength: 20, onCommit: (rest) => save({ rest: rest.trim() || null }) }))),
        h('div', { class: 'klein-titel' }, 'Ziel'),
        segment({
          label: 'Ziel',
          items: [{ value: 'progress', label: 'Go for Progress' }, { value: 'feeling', label: 'Go for Feeling' }],
          selected: item.goal,
          onSelect: (goal) => save({ goal }),
        }),
        h('div', { class: 'klein-titel' }, 'Reihenfolge'),
        h('div', { class: 'zwei-spalten' },
          h('button', { type: 'button', class: 'knopf klein', disabled: index === 0, onclick: () => swap(siblings[index - 1]) }, icon('up'), 'Nach oben'),
          h('button', { type: 'button', class: 'knopf klein', disabled: index === siblings.length - 1, onclick: () => swap(siblings[index + 1]) }, icon('down'), 'Nach unten')),
        h('div', { class: 'knopf-reihe' },
          exercise ? h('button', { type: 'button', class: 'knopf', onclick: () => openExerciseSheet(exercise.id) }, icon('pencil'), 'Übung bearbeiten') : null,
          h('button', {
            type: 'button',
            class: 'knopf gefahr',
            onclick: () => {
              actions.remove('plan', item.id, `„${exercise?.name ?? 'Übung'}“ aus dem Plan`);
              closeSheet();
            },
          }, icon('trash'), 'Aus dem Plan entfernen')),
      ];
    },
  });
}
