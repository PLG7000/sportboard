// Abfragen auf dem Datenstand { exercises, days, plan, sessions, sets, settings }.
// Reine Funktionen ohne Zustand und ohne DOM: Die Oberfläche fragt hier, calc.js rechnet.

import {
  VOLUME_TARGETS, MUSCLE_LABELS, cycleWeek, dateKey, durationMinutes, estimate1RM, exerciseStats,
  mondayOf, parseDate, setLoad, setsPerMuscle, suggestWeight,
} from './calc.js';

const byPosition = (a, b) => a.position - b.position;
const byName = (a, b) => a.name.localeCompare(b.name, 'de');

export const today = () => dateKey(new Date());

// ── Stammdaten ───────────────────────────────────────────────────────────────
export const liveExercises = (data) => data.exercises.filter((e) => !e.archived_at).sort(byName);
export const liveDays = (data) => data.days.filter((d) => !d.archived_at).sort(byPosition);
export const exerciseById = (data, id) => data.exercises.find((e) => e.id === id) ?? null;
export const dayById = (data, id) => data.days.find((d) => d.id === id) ?? null;
export const planOfDay = (data, dayId) => data.plan.filter((p) => p.day_id === dayId).sort(byPosition);

export function setting(data, key, fallback = null) {
  const found = data.settings.find((s) => s.key === key);
  return found && found.value !== '' ? found.value : fallback;
}

/** Ziel einer Plan-Zeile für Woche 1–3. */
export function weekTarget(item, week) {
  if (!item || !week) return null;
  return {
    sets: item[`w${week}_sets`] ?? 0,
    repMin: item[`w${week}_rep_min`],
    repMax: item[`w${week}_rep_max`],
    rir: item[`w${week}_rir`],
  };
}

export const currentCycleWeek = (data, date = today()) => cycleWeek(setting(data, 'cycle_start'), date);

// ── Einheiten ────────────────────────────────────────────────────────────────
const sessionOrder = (s) => `${s.date}|${s.started_at ?? ''}|${s.created_at ?? ''}`;
export const sessionsNewestFirst = (data) => [...data.sessions].sort((a, b) => sessionOrder(b).localeCompare(sessionOrder(a)));
export const sessionById = (data, id) => data.sessions.find((s) => s.id === id) ?? null;
export const setsOfSession = (data, sessionId) => data.sets.filter((s) => s.session_id === sessionId)
  .sort((a, b) => a.set_no - b.set_no || (a.created_at ?? '').localeCompare(b.created_at ?? ''));

/** Übungen einer Einheit: erst in der Reihenfolge des Plans, dann weitere in der Reihenfolge des ersten Satzes. */
export function exerciseIdsOfSession(data, session) {
  const planned = planOfDay(data, session.day_id).map((p) => p.exercise_id);
  const done = [];
  for (const set of [...setsOfSession(data, session.id)].sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))) {
    if (!done.includes(set.exercise_id)) done.push(set.exercise_id);
  }
  return [...done.filter((id) => planned.includes(id)).sort((a, b) => planned.indexOf(a) - planned.indexOf(b)),
    ...done.filter((id) => !planned.includes(id))];
}

/** Letzte Einheit (außer `excludeSessionId`) mit Sätzen dieser Übung: { session, sets } oder null. */
export function previousPerformance(data, exerciseId, excludeSessionId = null) {
  for (const session of sessionsNewestFirst(data)) {
    if (session.id === excludeSessionId) continue;
    const sets = setsOfSession(data, session.id).filter((s) => s.exercise_id === exerciseId);
    if (sets.length) return { session, sets };
  }
  return null;
}

/** Zuletzt eingetragenes Körpergewicht. Abweichung zur Excel: kein „BW?“, sondern der letzte Wert. */
export function lastBodyweight(data, excludeSessionId = null) {
  const found = sessionsNewestFirst(data).find((s) => s.id !== excludeSessionId && s.bodyweight > 0);
  return found ? { value: found.bodyweight, date: found.date } : null;
}

/** Nächster Trainingstag: der Tag nach dem zuletzt trainierten (Reihenfolge im Plan), sonst der erste. */
export function nextDay(data) {
  const days = liveDays(data);
  if (!days.length) return null;
  const last = sessionsNewestFirst(data).find((s) => days.some((d) => d.id === s.day_id));
  if (!last) return days[0];
  const index = days.findIndex((d) => d.id === last.day_id);
  return days[(index + 1) % days.length];
}

/** Laufende Einheit: begonnen, nicht beendet, die jüngste. */
export function activeSession(data) {
  return sessionsNewestFirst(data).find((s) => s.started_at && !s.ended_at) ?? null;
}

/**
 * Gewichtsvorschlag für eine Übung: bestes 1RM der letzten Einheit mit dieser Übung,
 * Ziel aus dem Plan der gewählten Woche. Ohne Verlauf oder Ziel: null.
 */
export function suggestionFor(data, exercise, planItem, week, excludeSessionId = null) {
  if (!exercise || exercise.is_iso) return null;
  const target = weekTarget(planItem, week);
  if (!target?.repMax) return null;
  const previous = previousPerformance(data, exercise.id, excludeSessionId);
  if (!previous) return null;
  const { best1RM } = exerciseStats(previous.sets, false);
  const result = suggestWeight({ best1RM, repMax: target.repMax, rir: target.rir, increment: exercise.increment_kg });
  return result ? { ...result, best1RM, from: previous.session } : null;
}

/** Kennzahlen einer Einheit: Sätze, Wdh., Last, Dauer und je Übung die Werte aus calc.exerciseStats. */
export function sessionStats(data, session) {
  const sets = setsOfSession(data, session.id);
  const exercises = exerciseIdsOfSession(data, session).map((id) => {
    const exercise = exerciseById(data, id);
    const own = sets.filter((s) => s.exercise_id === id);
    return { exercise, sets: own, stats: exerciseStats(own, exercise?.is_iso, session.bodyweight) };
  });
  return {
    sets: sets.length,
    reps: exercises.reduce((sum, e) => sum + e.stats.reps, 0),
    load: exercises.reduce((sum, e) => sum + e.stats.load, 0),
    duration: durationMinutes(session.started_at, session.ended_at),
    exercises,
  };
}

// ── Fortschritt ──────────────────────────────────────────────────────────────
/** Bestes 1RM je Einheit für eine Übung, älteste zuerst: [{ date, value }]. */
export function oneRepMaxHistory(data, exerciseId) {
  const exercise = exerciseById(data, exerciseId);
  if (!exercise || exercise.is_iso) return [];
  const points = [];
  for (const session of [...sessionsNewestFirst(data)].reverse()) {
    const sets = setsOfSession(data, session.id).filter((s) => s.exercise_id === exerciseId);
    const values = sets.map((s) => estimate1RM(s)).filter((v) => v !== null);
    if (values.length) points.push({ date: session.date, value: Math.max(...values) });
  }
  return points;
}

/** Übungen mit Einträgen, häufigste zuerst (für die Auswahl im Fortschritt). */
export function exercisesWithHistory(data) {
  const counts = new Map();
  for (const set of data.sets) counts.set(set.exercise_id, (counts.get(set.exercise_id) ?? 0) + 1);
  return [...counts.keys()].map((id) => exerciseById(data, id)).filter(Boolean)
    .sort((a, b) => counts.get(b.id) - counts.get(a.id) || byName(a, b));
}

/** Tonnage (Last ÷ 1000) je Kalenderwoche für die letzten `weeks` Wochen bis heute, älteste zuerst. */
export function weeklyTonnage(data, weeks = 12, until = today()) {
  const isoById = new Map(data.exercises.map((e) => [e.id, e.is_iso]));
  const dateById = new Map(data.sessions.map((s) => [s.id, s.date]));
  const totals = new Map();
  for (const set of data.sets) {
    const date = dateById.get(set.session_id);
    if (!date) continue;
    const monday = mondayOf(date);
    totals.set(monday, (totals.get(monday) ?? 0) + setLoad(set, isoById.get(set.exercise_id)));
  }
  const result = [];
  const start = parseDate(mondayOf(until));
  for (let i = weeks - 1; i >= 0; i--) {
    const monday = dateKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() - 7 * i));
    result.push({ monday, tons: (totals.get(monday) ?? 0) / 1000 });
  }
  return result;
}

export function bodyweightHistory(data) {
  return [...sessionsNewestFirst(data)].reverse().filter((s) => s.bodyweight > 0)
    .map((s) => ({ date: s.date, value: s.bodyweight }));
}

/** Einheiten, Sätze und Tonnage in der Kalenderwoche von `date`. */
export function weekSummary(data, date = today()) {
  const monday = mondayOf(date);
  const sessions = data.sessions.filter((s) => mondayOf(s.date) === monday);
  const ids = new Set(sessions.map((s) => s.id));
  const isoById = new Map(data.exercises.map((e) => [e.id, e.is_iso]));
  const sets = data.sets.filter((s) => ids.has(s.session_id));
  return {
    sessions: sessions.length,
    sets: sets.length,
    tons: sets.reduce((sum, s) => sum + setLoad(s, isoById.get(s.exercise_id)), 0) / 1000,
  };
}

/**
 * Sätze je Muskel: geplant (Plan der gewählten Woche, alle Tage) und erledigt (Kalenderwoche
 * von `date`), dazu die Empfehlung aus der Excel. Nur Muskeln mit Plan, Einträgen oder Empfehlung.
 */
export function muscleVolume(data, week, date = today()) {
  const exercises = new Map(data.exercises.map((e) => [e.id, e]));
  const liveDayIds = new Set(liveDays(data).map((d) => d.id));
  const planned = setsPerMuscle(data.plan.filter((p) => liveDayIds.has(p.day_id)).map((p) => ({
    muscles: exercises.get(p.exercise_id)?.muscles ?? [],
    sets: week ? p[`w${week}_sets`] ?? 0 : 0,
  })));
  const monday = mondayOf(date);
  const weekSessions = new Set(data.sessions.filter((s) => mondayOf(s.date) === monday).map((s) => s.id));
  const done = setsPerMuscle(data.sets.filter((s) => weekSessions.has(s.session_id)).map((s) => ({
    muscles: exercises.get(s.exercise_id)?.muscles ?? [],
    sets: 1,
  })));
  return Object.keys(MUSCLE_LABELS).map((muscle) => ({
    muscle,
    label: MUSCLE_LABELS[muscle],
    planned: planned[muscle] ?? 0,
    done: done[muscle] ?? 0,
    target: VOLUME_TARGETS[muscle] ?? null,
  })).filter((row) => row.planned || row.done || row.target);
}
