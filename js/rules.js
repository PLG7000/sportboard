// Regeln des Backends (Code.gs), im Browser nachgebildet: Änderungen sind damit sofort
// sichtbar, ohne auf die Antwort zu warten. Maßgeblich bleibt Code.gs. Seine Antwort
// ersetzt die Vorhersage, und nur es prüft die Eingaben.
//
// Beide sprechen in Änderungslisten („Delta“):
//   { changed: { tabelle: [datensatz, …] }, removed: { tabelle: [id, …] } }
// predictPut/predictRemove sagen das Delta voraus, applyDelta wendet ein Delta auf einen
// Datenstand an, ohne den alten zu verändern. Alles ist wiederholbar: Ein zweites
// Anwenden ändert nichts mehr.
//
// Keine Importe: Die Tests laden diese Datei auch außerhalb des Browsers.

export const TABLE_ORDER = ['exercises', 'days', 'plan', 'sessions', 'sets', 'settings'];
export const DEFAULT_INCREMENT_KG = 2.5;
export const MUSCLES = ['front_delt', 'side_delt', 'rear_delt', 'rotator_cuff', 'biceps', 'triceps', 'forearms',
  'chest', 'back', 'core', 'glutes', 'hamstrings', 'quads', 'calves', 'neck'];
const WEEKS = [1, 2, 3];

// Standardwerte beim Anlegen, wie DEFAULTS in Code.gs.
export const DEFAULTS = {
  exercises: { video_url: null, muscles: [], increment_kg: DEFAULT_INCREMENT_KG, is_iso: false, note: null, archived_at: null },
  days: { archived_at: null },
  plan: Object.assign({ tempo: null, rest: null, goal: 'progress' }, ...WEEKS.map((n) => ({
    [`w${n}_sets`]: 0, [`w${n}_rep_min`]: null, [`w${n}_rep_max`]: null, [`w${n}_rir`]: null,
  }))),
  sessions: { cycle_week: 1, bodyweight: null, started_at: null, ended_at: null, note: null },
  sets: { kg: 0, extra_kg: null, note: null },
};

const pad = (n) => String(n).padStart(2, '0');

/** Lokale Zeit ohne Zeitzone, auf Sekunden genau, wie timestamp_() im Backend. */
export function timestamp(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export const keyOf = (table) => (table === 'settings' ? 'key' : 'id');

export function emptyData() {
  return Object.fromEntries(TABLE_ORDER.map((table) => [table, []]));
}

/** Delta auf einen Datenstand anwenden (neuer Stand, der alte bleibt unverändert). */
export function applyDelta(data, delta) {
  const next = { ...data };
  for (const [table, records] of Object.entries(delta?.changed ?? {})) {
    const key = keyOf(table);
    const list = [...(next[table] ?? [])];
    for (const record of records) {
      const index = list.findIndex((other) => other[key] === record[key]);
      if (index === -1) list.push(record);
      else list[index] = record;
    }
    next[table] = list;
  }
  for (const [table, ids] of Object.entries(delta?.removed ?? {})) {
    const key = keyOf(table);
    next[table] = (next[table] ?? []).filter((record) => !ids.includes(record[key]));
  }
  return next;
}

/** Text so aufbereiten, wie das Backend ihn speichert. */
function tidy(table, record) {
  const result = { ...record };
  if (typeof result.name === 'string') result.name = result.name.trim();
  for (const key of ['video_url', 'tempo', 'rest']) {
    if (typeof result[key] === 'string') result[key] = result[key].trim() || null;
  }
  for (const key of ['note']) if (result[key] === '') result[key] = null;
  if (Array.isArray(result.muscles)) result.muscles = MUSCLES.filter((m) => result.muscles.includes(m));
  for (const [key, value] of Object.entries(result)) {
    if (typeof value === 'number') result[key] = Math.round(value * 1000) / 1000;
  }
  return result;
}

/** Anlegen oder Ändern, wie put() im Backend. */
export function predictPut(data, table, input, now = timestamp()) {
  if (table === 'settings') {
    const value = typeof input.value === 'string' ? input.value.trim() : input.value;
    return { changed: { settings: [{ key: input.key, value, updated_at: now }] }, removed: {} };
  }
  const existing = (data[table] ?? []).find((record) => record.id === input.id);
  let record;
  if (existing) {
    record = { ...existing, ...input, updated_at: now };
  } else {
    record = { ...DEFAULTS[table], ...input, created_at: now, updated_at: now };
    if ((table === 'days' || table === 'plan') && input.position == null) {
      const siblings = data[table].filter((other) => !other.archived_at
        && (table !== 'plan' || other.day_id === input.day_id));
      record.position = siblings.reduce((max, other) => Math.max(max, other.position), -1) + 1;
    }
  }
  return { changed: { [table]: [tidy(table, record)] }, removed: {} };
}

/** Löschen, wie remove() im Backend: Übungen und Tage archivieren, Einheit samt Sätzen. */
export function predictRemove(data, table, id, now = timestamp()) {
  const delta = { changed: {}, removed: {} };
  const record = (data[table] ?? []).find((other) => other.id === id);
  if (table === 'exercises' || table === 'days') {
    if (!record) return delta;
    const column = table === 'exercises' ? 'exercise_id' : 'day_id';
    const gone = data.plan.filter((item) => item[column] === id).map((item) => item.id);
    if (gone.length) delta.removed.plan = gone;
    delta.changed[table] = [record.archived_at ? record : { ...record, archived_at: now, updated_at: now }];
    return delta;
  }
  if (table === 'sessions') {
    const gone = data.sets.filter((set) => set.session_id === id).map((set) => set.id);
    if (gone.length) delta.removed.sets = gone;
  }
  delta.removed[table] = [id];
  return delta;
}

/**
 * Wie lässt sich ein Delta umkehren? Liefert die put-Aufrufe (in sicherer Reihenfolge:
 * erst Übungen und Tage, dann was auf sie verweist), die den Stand vor dem Delta wiederherstellen.
 */
export function undoPuts(before, delta) {
  const puts = [];
  for (const table of TABLE_ORDER) {
    for (const id of delta.removed?.[table] ?? []) {
      const record = before[table].find((other) => other[keyOf(table)] === id);
      if (record) puts.push({ table, data: writable(table, record) });
    }
    for (const record of delta.changed?.[table] ?? []) {
      const old = before[table].find((other) => other[keyOf(table)] === record[keyOf(table)]);
      if (old) puts.push({ table, data: writable(table, old) });
    }
  }
  return puts;
}

/** Nur die Felder, die die App schreiben darf (ohne Zeitstempel des Backends). */
export function writable(table, record) {
  if (table === 'settings') return { key: record.key, value: record.value };
  const { created_at, updated_at, ...rest } = record;
  return rest;
}
