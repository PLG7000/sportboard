// Trainingsrechnung: 1RM, Last, Tonnage, Dauer, Zykluswoche und Gewichtsvorschlag.
// Grundlage sind die Formeln der alten Trainings-Excel, mit den dort gefundenen Schwächen behoben
// (siehe Kommentare). Alle Werte, über die noch entschieden wird, stehen als Konstanten oben.
//
// Keine Importe: Die Tests laden diese Datei auch außerhalb des Browsers.

// ── Geschätztes 1RM ──────────────────────────────────────────────────────────
// 1RM = Gewicht × Faktor(Wiederholungen). Tabelle aus der Excel (Index = Wdh.).
// Abweichung: 2 Wdh. hat dort 1,018 (≙ 98 %); üblich sind ≈ 95 %, also 1,053.
// OFFEN: mit Paul abstimmen (Excel-Wert wäre 1.018).
export const RM_FACTORS = [null, 1, 1.053, 1.075, 1.111, 1.149, 1.176, 1.205, 1.25, 1.299, 1.333, 1.379, 1.428, 1.47, 1.515, 1.565];

// Über 15 Wdh. hatte die Excel kein 1RM. Hier wird die Tabelle mit der Steigung der
// Epley-Formel (1RM = kg × (1 + Wdh./30), also +1/30 je Wdh.) fortgesetzt. Anders als
// reines Epley ab 16 Wdh. bleibt der Faktor so stetig und steigend (Epley gäbe bei 16 Wdh.
// 1,533 < 1,565 bei 15). OFFEN: mit Paul abstimmen.
export const RM_SLOPE_ABOVE_15 = 1 / 30;
// Über so vielen Wdh. ist eine 1RM-Schätzung nicht mehr sinnvoll.
export const RM_MAX_REPS = 30;

export function rmFactor(reps) {
  const r = Math.round(reps);
  if (!(r >= 1) || r > RM_MAX_REPS) return null;
  if (r <= 15) return RM_FACTORS[r];
  return RM_FACTORS[15] + (r - 15) * RM_SLOPE_ABOVE_15;
}

/** Bewegtes Gewicht eines Satzes. Abweichung zur Excel: Das Zusatzgewicht zählt mit. */
export const totalKg = (set) => (Number(set.kg) || 0) + (Number(set.extra_kg) || 0);

/** Last eines Satzes = (kg + Zusatz) × Wdh.; bei Haltezeit-Übungen (iso) keine Last. */
export function setLoad(set, isIso = false) {
  return isIso ? 0 : totalKg(set) * (Number(set.reps) || 0);
}

export function estimate1RM(set, isIso = false) {
  if (isIso) return null;
  const factor = rmFactor(set.reps);
  const kg = totalKg(set);
  return factor && kg > 0 ? kg * factor : null;
}

/**
 * Kennzahlen einer Übung in einer Einheit, wie in der Excel:
 * Sätze, Wdh. gesamt, Last gesamt, „Max. Loaded Set“ (Satz mit der höchsten Last, nicht dem
 * höchsten Gewicht), bestes 1RM und 1RM je kg Körpergewicht.
 */
export function exerciseStats(sets, isIso = false, bodyweight = null) {
  let maxLoadedSet = null;
  let best1RM = null;
  let reps = 0;
  let load = 0;
  for (const set of sets) {
    reps += Number(set.reps) || 0;
    const setLoadValue = setLoad(set, isIso);
    load += setLoadValue;
    if (!maxLoadedSet || setLoadValue > setLoad(maxLoadedSet, isIso)) maxLoadedSet = set;
    const rm = estimate1RM(set, isIso);
    if (rm !== null && (best1RM === null || rm > best1RM)) best1RM = rm;
  }
  return {
    sets: sets.length,
    reps,
    load,
    maxLoadedSet,
    best1RM,
    relative1RM: best1RM !== null && bodyweight > 0 ? best1RM / bodyweight : null,
  };
}

// ── Gewichtsvorschlag ────────────────────────────────────────────────────────
// So hat Paul bisher im Kopf gerechnet:
//   effektive Wdh. bis zum Versagen = obere Grenze des Wdh.-Bereichs + RIR
//   Vorschlag = bestes 1RM der letzten Einheit ÷ Faktor(effektive Wdh.), abgerundet auf den Gewichtsschritt
// Beispiel: 1RM 6,3 kg, Ziel 8–10 Wdh. @ RIR 2 → 12 Wdh. → 6,3 ÷ 1,428 = 4,41 → 4 kg (Schritt 1 kg).
// OFFEN: obere Grenze oder Mitte des Bereichs? Eine Stufe mehr, wenn letztes Mal alle Sätze die
// obere Grenze erreicht haben? Beides lässt sich hier ergänzen.
export function suggestWeight({ best1RM, repMax, rir, increment }) {
  if (!(best1RM > 0) || !(repMax >= 1)) return null;
  const effectiveReps = repMax + (Number(rir) || 0);
  const factor = rmFactor(effectiveReps);
  if (!factor) return null;
  const raw = best1RM / factor;
  const kg = roundDown(raw, increment > 0 ? increment : 1);
  return { kg, raw, effectiveReps, factor };
}

/** Auf den Gewichtsschritt abrunden; kleine Gleitkomma-Reste (4,999999) zählen als volle Stufe. */
export function roundDown(value, step) {
  const steps = Math.floor(value / step + 1e-9);
  return Math.round(steps * step * 1000) / 1000;
}

// ── Zeit ─────────────────────────────────────────────────────────────────────
const DAY_MS = 86_400_000;

/** 'JJJJ-MM-TT' → Datum (Mitternacht, lokale Zeit). */
export function parseDate(text) {
  const [y, m, d] = String(text).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

const pad = (n) => String(n).padStart(2, '0');
export const dateKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Ganze Tage von a bis b (Daten als 'JJJJ-MM-TT'), sommerzeitfest. */
export function daysBetween(a, b) {
  const da = parseDate(a);
  const db = parseDate(b);
  return Math.round((Date.UTC(db.getFullYear(), db.getMonth(), db.getDate())
    - Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / DAY_MS);
}

/**
 * Dauer in Minuten zwischen zwei Zeitpunkten 'JJJJ-MM-TTTHH:MM:SS'. Abweichung zur Excel:
 * Liegt das Ende vor dem Anfang (z. B. 21:40 bis 00:20 mit gleichem Datum), zählen 24 h dazu.
 */
export function durationMinutes(startedAt, endedAt) {
  if (!startedAt || !endedAt) return null;
  const minutes = (new Date(endedAt) - new Date(startedAt)) / 60_000;
  if (!Number.isFinite(minutes)) return null;
  return minutes < 0 ? minutes + 24 * 60 : minutes;
}

/** Woche im 3-Wochen-Zyklus (1, 2 oder 3) ab dem Startdatum; vor dem Start oder ohne Start null. */
export function cycleWeek(cycleStart, date) {
  if (!cycleStart) return null;
  const days = daysBetween(cycleStart, date);
  if (days < 0) return null;
  return (Math.floor(days / 7) % 3) + 1;
}

/** Kalenderwoche nach ISO 8601: { year, week }. */
export function isoWeek(text) {
  const date = parseDate(text);
  const thursday = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 3 - ((date.getDay() + 6) % 7));
  const firstThursday = new Date(thursday.getFullYear(), 0, 4);
  const week = 1 + Math.round(((thursday - firstThursday) / DAY_MS - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
  return { year: thursday.getFullYear(), week };
}

/** Montag der Woche eines Datums als 'JJJJ-MM-TT'. */
export function mondayOf(text) {
  const date = parseDate(text);
  return dateKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7)));
}

// ── Volumen ──────────────────────────────────────────────────────────────────
export const MUSCLE_LABELS = {
  front_delt: 'Vordere Schulter',
  side_delt: 'Seitliche Schulter',
  rear_delt: 'Hintere Schulter',
  rotator_cuff: 'Rotatorenmanschette',
  biceps: 'Bizeps',
  triceps: 'Trizeps',
  forearms: 'Unterarme',
  chest: 'Brust',
  back: 'Rücken',
  core: 'Rumpf',
  glutes: 'Hüfte/Gesäß',
  hamstrings: 'Beinbeuger',
  quads: 'Beinstrecker',
  calves: 'Unterschenkel',
  neck: 'Nacken',
};

/** Empfohlene Sätze je Muskel und Woche [min, max] aus der Excel (Nacken ohne Empfehlung). */
export const VOLUME_TARGETS = {
  front_delt: [8, 15], side_delt: [10, 20], rear_delt: [10, 20], rotator_cuff: [8, 15],
  biceps: [10, 20], triceps: [10, 20], forearms: [8, 15], chest: [10, 20], back: [10, 20],
  core: [8, 15], glutes: [10, 20], hamstrings: [8, 15], quads: [12, 18], calves: [10, 20],
};

/** Sätze je Muskel aus Einträgen { muscles, sets }; eine Übung zählt für jeden ihrer Muskeln voll. */
export function setsPerMuscle(entries) {
  const result = {};
  for (const { muscles, sets } of entries) {
    for (const muscle of muscles) result[muscle] = (result[muscle] ?? 0) + sets;
  }
  return result;
}

// ── Anzeige ──────────────────────────────────────────────────────────────────
export const ROMAN = ['', 'I', 'II', 'III'];

/** Zahl deutsch formatiert, höchstens `digits` Nachkommastellen, ohne Nullen am Ende. */
export function formatNumber(value, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '–';
  const factor = 10 ** digits;
  const number = Number(value);
  const rounded = Math.sign(number) * Math.round(Math.abs(number) * factor) / factor; // halbe Stellen vom Nullpunkt weg
  const [whole, fraction] = String(Math.abs(rounded)).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${rounded < 0 ? '−' : ''}${grouped}${fraction ? `,${fraction}` : ''}`;
}

/** Deutsche Zahleneingabe lesen ('22,5', '22.5', ' 7 '); sonst null. */
export function parseNumber(text) {
  const cleaned = String(text ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!cleaned || !/^-?\d*\.?\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}

/** Wiederholungsbereich als Text: '10–12', '12', '' */
export function repRange(min, max) {
  if (min && max && min !== max) return `${min}–${max}`;
  return String(max || min || '');
}

/** Dauer als '1:05 h' bzw. '45 Min.' */
export function formatDuration(minutes) {
  if (minutes === null || minutes === undefined) return '–';
  const m = Math.round(minutes);
  return m >= 60 ? `${Math.floor(m / 60)}:${pad(m % 60)} h` : `${m} Min.`;
}
