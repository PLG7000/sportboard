// Blätter zum Bearbeiten, die mehrere Ansichten brauchen: Einheit, Satz, Übung, Übungsauswahl.
// Änderungen werden sofort gespeichert (Feld verlassen, Stepper, Chip); es gibt keinen Speichern-Knopf,
// außer beim Anlegen einer neuen Übung.

import { MUSCLE_LABELS, ROMAN, estimate1RM, formatDuration, formatNumber } from '../calc.js';
import { h, icon } from '../dom.js';
import { dayById, exerciseById, liveExercises, sessionById, sessionStats } from '../model.js';
import { actions, getState } from '../store.js';
import { closeSheet, confirmDialog, openSheet, refreshSheet } from './sheet.js';
import { chips, field, formatDate, segment, stats, stepper, textInput, timeOf, toggle } from './parts.js';
import { toast } from './toast.js';

export const INCREMENTS = [0.5, 1, 1.25, 2, 2.5, 5];
const data = () => getState().data;

const setText = (set, isIso) => `${formatNumber(set.kg, 2)} kg × ${set.reps}${isIso ? ' s' : ''}${set.extra_kg ? ` (+${formatNumber(set.extra_kg, 2)})` : ''}`;
export { setText };

// ── Satz ─────────────────────────────────────────────────────────────────────
export function openSetSheet(setId) {
  openSheet({
    title: 'Satz bearbeiten',
    build: () => {
      const set = data().sets.find((s) => s.id === setId);
      if (!set) return null;
      const exercise = exerciseById(data(), set.exercise_id);
      const step = exercise?.increment_kg || 1;
      const save = (patch) => actions.put('sets', { id: set.id, ...patch });
      const rm = estimate1RM(set, exercise?.is_iso);
      return [
        h('p', { class: 'unter' }, `${exercise?.name ?? 'Übung'} · Satz ${set.set_no}${rm ? ` · 1RM ≈ ${formatNumber(rm)} kg` : ''}`),
        h('div', { class: 'zwei-spalten' },
          stepper({ label: 'Gewicht (kg)', value: set.kg, step, digits: 2, onChange: (kg) => save({ kg: kg ?? 0 }) }),
          stepper({ label: exercise?.is_iso ? 'Sekunden' : 'Wiederholungen', value: set.reps, digits: 0, onChange: (reps) => save({ reps: reps ?? 0 }) })),
        h('div', { class: 'zwei-spalten', style: { 'margin-top': '14px' } },
          stepper({ label: 'Zusatz (kg)', value: set.extra_kg, step: 1, digits: 2, allowEmpty: true, onChange: (extra) => save({ extra_kg: extra || null }) })),
        h('div', { style: { 'margin-top': '16px' } },
          field('Notiz', textInput({ value: set.note, placeholder: 'z. B. links eingebrochen', onCommit: (note) => save({ note: note.trim() || null }) }))),
        h('div', { class: 'knopf-reihe' },
          h('button', {
            type: 'button',
            class: 'knopf gefahr',
            onclick: () => {
              actions.remove('sets', set.id, `Satz ${set.set_no}`);
              closeSheet();
            },
          }, icon('trash'), 'Satz löschen')),
      ];
    },
  });
}

// ── Einheit ──────────────────────────────────────────────────────────────────
export function openSessionSheet(sessionId) {
  const first = sessionById(data(), sessionId);
  if (!first) return;
  openSheet({
    title: `${dayById(data(), first.day_id)?.name ?? 'Einheit'}, ${formatDate(first.date)}`,
    build: () => {
      const session = sessionById(data(), sessionId);
      if (!session) return null;
      const summary = sessionStats(data(), session);
      const save = (patch) => actions.put('sessions', { id: session.id, ...patch });
      const stamp = (time) => (time ? `${session.date}T${time}:00` : null);
      return [
        stats([
          { label: 'Dauer', value: formatDuration(summary.duration) },
          { label: 'Sätze', value: String(summary.sets) },
          { label: 'Tonnage', value: formatNumber(summary.load / 1000, 2), unit: 't' },
        ]),
        h('div', { class: 'klein-titel' }, 'Woche im Zyklus'),
        segment({
          label: 'Woche im Zyklus',
          items: [1, 2, 3].map((w) => ({ value: w, label: `Woche ${ROMAN[w]}` })),
          selected: session.cycle_week,
          onSelect: (week) => save({ cycle_week: week }),
        }),
        field('Datum', h('input', {
          class: 'eingabe',
          type: 'date',
          value: session.date,
          onchange: (event) => {
            const date = event.target.value;
            if (!date) return;
            // Uhrzeiten wandern mit dem Datum
            save({
              date,
              started_at: session.started_at ? `${date}${session.started_at.slice(10)}` : null,
              ended_at: session.ended_at ? `${date}${session.ended_at.slice(10)}` : null,
            });
          },
        })),
        h('div', { class: 'zwei-spalten' },
          field('Start', h('input', { class: 'eingabe', type: 'time', value: timeOf(session.started_at), onchange: (e) => save({ started_at: stamp(e.target.value) }) })),
          field('Ende', h('input', { class: 'eingabe', type: 'time', value: timeOf(session.ended_at), onchange: (e) => save({ ended_at: stamp(e.target.value) }) }))),
        h('div', { class: 'feld' },
          stepper({ label: 'Körpergewicht (kg)', value: session.bodyweight, step: 0.1, digits: 1, min: 20, max: 400, start: 75, allowEmpty: true, onChange: (bw) => save({ bodyweight: bw }) })),
        field('Notiz', h('textarea', { class: 'eingabe', rows: 2, onchange: (e) => save({ note: e.target.value.trim() || null }) }, session.note ?? '')),
        summary.exercises.length ? h('div', { class: 'klein-titel' }, 'Sätze') : h('p', { class: 'leer' }, 'Keine Sätze eingetragen.'),
        summary.exercises.map(({ exercise, sets, stats: s }) => h('div', { class: 'uebung' },
          h('p', { class: 'uebung-name' }, exercise?.name ?? 'Gelöschte Übung'),
          h('p', { class: 'uebung-ziel' }, [
            `Last ${formatNumber(s.load, 0)} kg`,
            s.best1RM ? `1RM ≈ ${formatNumber(s.best1RM)} kg` : null,
            s.relative1RM ? `${formatNumber(s.relative1RM, 2)} × KG` : null,
          ].filter(Boolean).join(' · ')),
          h('ul', { class: 'saetze' }, sets.map((set) => h('li', {}, h('button', { type: 'button', class: 'satz', onclick: () => openSetSheet(set.id) },
            h('span', { class: 'satz-nr' }, String(set.set_no)),
            h('span', { class: 'satz-wert' }, setText(set, exercise?.is_iso), set.note ? h('span', { class: 'satz-notiz' }, set.note) : null),
            icon('chevron'))))))),
        h('div', { class: 'knopf-reihe' },
          h('button', {
            type: 'button',
            class: 'knopf gefahr',
            onclick: async () => {
              const ok = await confirmDialog({ title: 'Einheit löschen?', text: `Mit allen ${summary.sets} Sätzen. Du kannst es direkt danach rückgängig machen.` });
              if (!ok) return;
              actions.remove('sessions', session.id, 'Einheit');
              closeSheet();
            },
          }, icon('trash'), 'Einheit löschen')),
      ];
    },
  });
}

// ── Übung ────────────────────────────────────────────────────────────────────
const nameTaken = (name, exceptId) => liveExercises(data()).some((e) => e.id !== exceptId && e.name.trim().toLowerCase() === name.trim().toLowerCase());

/** Übung anlegen (exerciseId null) oder bearbeiten. onCreated(id) nach dem Anlegen. */
export function openExerciseSheet(exerciseId = null, { onCreated, name = '' } = {}) {
  const draft = { name, video_url: '', muscles: [], increment_kg: 2.5, is_iso: false, note: '' };
  // Beim Anlegen gibt es keinen Store-Zustand, der das Blatt neu zeichnet: selbst auffrischen.
  // Text in Feldern ist dann schon übernommen (change kommt vor dem Tipp auf den Chip).
  const refreshDraft = () => refreshSheet();
  openSheet({
    title: exerciseId ? 'Übung bearbeiten' : 'Neue Übung',
    build: () => {
      const existing = exerciseId ? exerciseById(data(), exerciseId) : null;
      if (exerciseId && (!existing || existing.archived_at)) return null;
      const values = existing ?? draft;
      const save = (patch) => {
        if (existing) actions.put('exercises', { id: existing.id, ...patch });
        else Object.assign(draft, patch);
      };
      const content = [
        field('Name', textInput({
          value: values.name,
          placeholder: 'z. B. Powell Raises',
          maxlength: 60,
          focusKey: 'exercise-name',
          onCommit: (text) => {
            if (!text.trim()) return;
            if (nameTaken(text, exerciseId)) toast(`Die Übung „${text.trim()}“ gibt es schon.`, { error: true });
            else save({ name: text.trim() });
          },
        })),
        field('Video (Link)', textInput({ value: values.video_url, type: 'url', inputmode: 'url', placeholder: 'https://youtube.com/…', onCommit: (url) => save({ video_url: url.trim() || null }) })),
        h('div', { class: 'klein-titel' }, 'Muskelgruppen'),
        chips({
          wrap: true,
          label: 'Muskelgruppen',
          items: Object.entries(MUSCLE_LABELS).map(([value, label]) => ({ value, label })),
          selected: values.muscles,
          onSelect: (muscle) => {
            const muscles = values.muscles.includes(muscle) ? values.muscles.filter((m) => m !== muscle) : [...values.muscles, muscle];
            save({ muscles });
            if (!existing) refreshDraft();
          },
        }),
        h('div', { class: 'klein-titel' }, 'Gewichtsschritt'),
        chips({
          wrap: true,
          label: 'Gewichtsschritt',
          items: INCREMENTS.map((step) => ({ value: step, label: `${formatNumber(step, 2)} kg` })),
          selected: values.increment_kg,
          onSelect: (step) => {
            save({ increment_kg: step });
            if (!existing) refreshDraft();
          },
        }),
        h('p', { class: 'hinweis' }, 'Auf diesen Schritt wird der Gewichtsvorschlag abgerundet.'),
        h('div', { style: { 'margin-top': '16px' } },
          toggle({ label: 'Haltezeit statt Wiederholungen (iso)', checked: values.is_iso, onChange: (isIso) => save({ is_iso: isIso }) })),
        field('Notiz', h('textarea', { class: 'eingabe', rows: 2, onchange: (e) => save({ note: e.target.value.trim() || null }) }, values.note ?? '')),
      ];
      if (!existing) {
        content.push(h('div', { class: 'knopf-reihe' }, h('button', {
          type: 'button',
          class: 'knopf akzent',
          onclick: () => {
            // Wert aus dem Namensfeld auch ohne „change“ übernehmen (Knopf direkt nach dem Tippen)
            const input = document.querySelector('[data-focus="exercise-name"]');
            const typed = input?.value.trim() ?? draft.name;
            if (!typed) return toast('Bitte einen Namen eingeben.', { error: true });
            if (nameTaken(typed)) return toast(`Die Übung „${typed}“ gibt es schon.`, { error: true });
            const id = actions.put('exercises', { ...draft, name: typed, video_url: draft.video_url || null, note: draft.note || null });
            closeSheet();
            onCreated?.(id);
          },
        }, 'Übung anlegen')));
      } else {
        content.push(h('div', { class: 'knopf-reihe' }, h('button', {
          type: 'button',
          class: 'knopf gefahr',
          onclick: async () => {
            const ok = await confirmDialog({ title: `„${existing.name}“ löschen?`, text: 'Sie verschwindet aus dem Plan. Bisherige Einträge bleiben im Verlauf.' });
            if (!ok) return;
            actions.remove('exercises', existing.id, `„${existing.name}“`);
            closeSheet();
          },
        }, icon('trash'), 'Übung löschen')));
      }
      return content;
    },
  });
}

/** Übung auswählen (oder neu anlegen). onPick(exerciseId). */
export function openExercisePicker({ title = 'Übung wählen', exclude = [], onPick }) {
  openSheet({
    title,
    build: () => {
      const list = liveExercises(data()).filter((e) => !exclude.includes(e.id));
      return [
        h('button', {
          type: 'button',
          class: 'knopf akzent',
          onclick: () => openExerciseSheet(null, { onCreated: (id) => onPick(id) }),
        }, icon('plus'), 'Neue Übung'),
        list.length
          ? h('ul', { class: 'liste', style: { 'margin-top': '10px' } }, list.map((exercise) => h('li', {}, h('button', {
            type: 'button',
            class: 'zeile',
            onclick: () => {
              closeSheet();
              onPick(exercise.id);
            },
          },
          h('span', { class: 'zeile-text' },
            h('span', { class: 'zeile-titel' }, exercise.name),
            exercise.muscles.length ? h('span', { class: 'zeile-unter' }, exercise.muscles.map((m) => MUSCLE_LABELS[m]).join(', ')) : null),
          icon('plus')))))
          : h('p', { class: 'leer' }, 'Noch keine (weiteren) Übungen angelegt.'),
      ];
    },
  });
}

