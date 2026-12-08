// App-Zustand und Aktionen.
// Die Oberfläche liest nur den Zustand und ruft Aktionen auf; nur dieses Modul
// spricht (über api.js) mit dem Speicher.
//
// Änderungen erscheinen sofort (wie im Aufgabenboard). Angezeigt wird immer
//
//     bestätigter Stand  +  alle gesendeten, noch unbeantworteten Änderungen
//
// Antwortet das Backend, wird die Änderung samt seiner Antwort (maßgeblich) Teil des
// bestätigten Stands. Scheitert sie, fällt nur sie aus der Anzeige heraus. Beispiel: Drei
// Sätze schnell hintereinander speichern zeigt alle drei sofort; schlägt der zweite fehl,
// verschwindet nur er, mit Meldung und „Erneut versuchen“.
//
// Der bestätigte Stand liegt zusätzlich im Gerätespeicher und wird beim Start sofort
// gezeigt, bis der aktuelle Stand geladen ist (auch ohne Netz im Studio).

import { api, newId, session } from './api.js';
import { readPref, removePref, writePref } from './prefs.js';
import * as rules from './rules.js';

const CACHE_PREF = 'cache';
const CACHE_VERSION = 1;

const state = {
  data: rules.emptyData(),
  loaded: false,
  loadError: null,
  // 'ok' | 'required' (Zugangscode fehlt oder ist falsch) | 'checking'
  auth: session.isConfigured() && session.hasCode() ? 'ok' : 'required',
  authError: null,
  pending: 0, // gesendete, noch unbeantwortete Änderungen
  loading: false,
  syncedAt: null, // Zeitpunkt des letzten vollständigen Ladens
  offline: false, // letzte Anfrage scheiterte an der Verbindung
};

let confirmed = rules.emptyData();
const inFlight = []; // [{ apply }] in Sendereihenfolge

const listeners = new Set();
let notify = (message) => console.warn(message);

export const getState = () => state;

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Meldungen (Fehler, Hinweise, „Rückgängig“) an die Oberfläche weiterreichen: handler(text, optionen). */
export function onNotify(handler) {
  notify = handler;
}

function emit() {
  for (const listener of listeners) listener(state);
}

/** Anzeige neu berechnen: bestätigter Stand plus laufende Änderungen. */
function show() {
  let data = confirmed;
  for (const change of inFlight) {
    try {
      data = change.apply(data);
    } catch (error) {
      console.error(error); // Eine fehlerhafte Vorhersage darf die Anzeige nicht blockieren.
    }
  }
  state.data = data;
  emit();
}

// ── Gerätespeicher ───────────────────────────────────────────────────────────
function saveCache() {
  if (!state.loaded || !session.hasCode()) return;
  writePref(CACHE_PREF, JSON.stringify({ version: CACHE_VERSION, syncedAt: state.syncedAt, data: confirmed }));
}

function restoreCache() {
  try {
    const cache = JSON.parse(readPref(CACHE_PREF, 'null'));
    if (cache?.version !== CACHE_VERSION) return;
    confirmed = { ...rules.emptyData(), ...cache.data };
    state.data = confirmed;
    state.loaded = true;
    state.syncedAt = cache.syncedAt ? new Date(cache.syncedAt) : null;
  } catch {
    removePref(CACHE_PREF); // unlesbar: verwerfen, der Start lädt ohnehin neu
  }
}

if (state.auth === 'ok') restoreCache();

// ── Fehler ───────────────────────────────────────────────────────────────────
function requireCode(message) {
  session.forget();
  state.auth = 'required';
  state.authError = message;
  emit();
}

function report(error, retry) {
  if (error.status === 401) {
    requireCode(error.message);
    return;
  }
  notify(error.message, {
    error: true,
    ...(retry && error.temporary ? { actionLabel: 'Erneut versuchen', onAction: retry, duration: 10_000 } : {}),
  });
}

/**
 * Eine Änderung: apply(daten) zeigt sie sofort, send() sendet sie, merge(daten, antwort)
 * übernimmt die Antwort. Gibt ein Promise auf true (gespeichert) oder false zurück.
 */
function change({ apply, send, merge = (data) => data }) {
  const entry = { apply };
  inFlight.push(entry);
  state.pending++;
  show();
  return (async () => {
    try {
      const response = await send();
      confirmed = merge(apply(confirmed), response);
      state.offline = false;
      saveCache();
      return true;
    } catch (error) {
      if (error.status === 0) state.offline = true;
      // Erneut versuchen sendet dieselbe Änderung; Neuanlagen behalten ihre ID (nichts doppelt).
      report(error, () => change({ apply, send, merge }));
      return false;
    } finally {
      inFlight.splice(inFlight.indexOf(entry), 1);
      state.pending--;
      show();
    }
  })();
}

const mergeDelta = (data, delta) => rules.applyDelta(data, delta);

export const actions = {
  /** Alles neu laden. Gibt true zurück, wenn der Stand übernommen wurde. */
  async load() {
    if (state.loading || !session.isConfigured() || !session.hasCode()) return false;
    state.loading = true;
    emit();
    try {
      const data = await api.loadAll();
      session.remember();
      state.auth = 'ok';
      state.authError = null;
      // Änderungen, die nach dem Laden gesendet wurden, fehlen im Stand: show() wendet sie erneut an.
      confirmed = { ...rules.emptyData(), ...data };
      Object.assign(state, { loaded: true, loadError: null, syncedAt: new Date(), offline: false });
      saveCache();
      return true;
    } catch (error) {
      if (error.status === 0) state.offline = true;
      if (error.status === 401) requireCode(error.message);
      else if (state.loaded) report(error);
      else state.loadError = error.message;
      return false;
    } finally {
      state.loading = false;
      show();
    }
  },

  /** Zugangscode ausprobieren; gespeichert wird er erst nach erfolgreichem Laden. */
  async login(code) {
    session.use(code);
    state.authError = null;
    state.loadError = null;
    state.auth = 'checking';
    emit();
    await actions.load();
    if (state.auth === 'checking') {
      state.auth = 'required';
      state.authError = state.loadError ?? 'Anmeldung nicht möglich.';
      session.forget();
      emit();
    }
  },

  logout() {
    session.forget();
    confirmed = rules.emptyData();
    Object.assign(state, { auth: 'required', authError: null, loaded: false, syncedAt: null });
    show();
  },

  /**
   * Anlegen (ohne id) oder ändern (mit id, nur die mitgegebenen Felder).
   * Gibt die id zurück; der Datensatz ist sofort im Zustand.
   */
  put(table, data) {
    const input = table === 'settings' || data.id ? { ...data } : { ...data, id: newId() };
    const now = rules.timestamp();
    change({
      apply: (d) => rules.applyDelta(d, rules.predictPut(d, table, input, now)),
      send: () => api.put(table, input),
      merge: mergeDelta,
    });
    return input.id ?? input.key;
  },

  setSetting(key, value) {
    return actions.put('settings', { key, value });
  },

  /** Löschen (Übungen und Tage: archivieren) mit „Rückgängig“ in der Meldung. */
  remove(table, id, label) {
    const before = state.data;
    const now = rules.timestamp();
    const delta = rules.predictRemove(before, table, id, now);
    change({
      apply: (d) => rules.applyDelta(d, rules.predictRemove(d, table, id, now)),
      send: () => api.remove(table, id),
      merge: mergeDelta,
    });
    if (label) {
      notify(`${label} gelöscht`, {
        actionLabel: 'Rückgängig',
        duration: 8000,
        onAction: () => {
          for (const { table: t, data } of rules.undoPuts(before, delta)) actions.put(t, data);
        },
      });
    }
  },
};
