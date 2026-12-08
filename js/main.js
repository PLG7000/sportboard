// Einstieg: verbindet Store und Oberfläche, steuert Reiter-Leiste (SATE-Muster), Anmeldung und Neuladen.
//
// Die fünf Ansichten liegen nebeneinander in einer waagerecht scrollenden Leiste mit Einrasten (CSS Scroll
// Snap, natives Wischen ohne JS). Die helle Pille in der unteren Leiste folgt der Scrollposition; übernommen
// wird ein Reiter, wenn die Leiste steht.

import { session } from './api.js';
import { h, icon } from './dom.js';
import { activeSession } from './model.js';
import { readPref, writePref } from './prefs.js';
import { actions, getState, onNotify, subscribe } from './store.js';
import { createGate } from './ui/gate.js';
import { createHistory } from './ui/history.js';
import { createPlan } from './ui/plan.js';
import { createProgress } from './ui/progress.js';
import { refreshSheet } from './ui/sheet.js';
import { createStart } from './ui/start.js';
import { toast } from './ui/toast.js';
import { createTraining } from './ui/training.js';

const TABS = [
  { name: 'start', label: 'Start', icon: 'home' },
  { name: 'plan', label: 'Plan', icon: 'plan' },
  { name: 'training', label: 'Training', icon: 'plus', main: true },
  { name: 'fortschritt', label: 'Fortschritt', icon: 'chart' },
  { name: 'verlauf', label: 'Verlauf', icon: 'calendar' },
];
const REFRESH_AFTER_MS = 30_000; // beim Zurückkehren neu laden, wenn der Stand älter ist
const TITLE_AFTER_PX = 38; // ab hier zeigt der Kopf den kleinen Titel

const el = (id) => document.getElementById(id);
const strip = el('ansichten');
const bar = el('leiste');
const views = Object.fromEntries(TABS.map((t) => [t.name, el(`ansicht-${t.name}`)]));
let current = TABS.some((t) => t.name === readPref('tab', '')) ? readPref('tab', '') : 'start';
let target = null; // laufendes Scrollen nach Tipp auf einen Reiter

onNotify((message, options) => toast(message, options));

// ── Reiter-Leiste ────────────────────────────────────────────────────────────
const pill = h('span', { class: 'leiste-pille', 'aria-hidden': 'true' });
const buttons = Object.fromEntries(TABS.map((tab) => [tab.name, h('button', {
  type: 'button',
  role: 'tab',
  id: `reiter-${tab.name}`,
  class: tab.main ? 'reiter-plus' : null,
  'aria-controls': `ansicht-${tab.name}`,
  onclick: () => (tab.name === current && !target ? toTop(tab.name) : showTab(tab.name)),
}, icon(tab.icon), h('span', {}, tab.label))]));
bar.append(pill, ...Object.values(buttons));

function placePill() {
  const width = strip.clientWidth;
  if (!width) return;
  pill.style.setProperty('--pos', Math.min(Math.max(strip.scrollLeft / width, 0), TABS.length - 1).toFixed(3));
}

function mark(name) {
  for (const tab of TABS) {
    const selected = tab.name === name;
    buttons[tab.name].setAttribute('aria-selected', selected ? 'true' : 'false');
    buttons[tab.name].tabIndex = selected ? 0 : -1;
  }
}

function adopt(name) {
  current = name;
  mark(name);
  for (const tab of TABS) views[tab.name].inert = tab.name !== name;
  writePref('tab', name);
  headTitle();
}

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function showTab(name, { instant = false } = {}) {
  const index = TABS.findIndex((t) => t.name === name);
  if (index === -1) return;
  const left = index * strip.clientWidth;
  adopt(name);
  const smooth = !instant && !reduceMotion() && Math.abs(strip.scrollLeft - left) > 1;
  target = smooth ? name : null;
  strip.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
  placePill();
}

function toTop(name) {
  views[name].scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
}

// Während des Wischens markiert die Leiste die überwiegend sichtbare Ansicht; übernommen wird sie, wenn
// die Leiste steht (scrollend, sonst 150 ms nach dem letzten Scroll-Ereignis).
let frame = 0;
let restTimer = null;
function settled() {
  const width = strip.clientWidth;
  if (!width) return;
  const index = Math.round(strip.scrollLeft / width);
  if (Math.abs(strip.scrollLeft - index * width) > 2) return;
  target = null;
  const name = TABS[Math.max(0, Math.min(TABS.length - 1, index))].name;
  if (name !== current) adopt(name);
  else mark(name);
}
strip.addEventListener('scroll', () => {
  if (!frame) {
    frame = requestAnimationFrame(() => {
      frame = 0;
      placePill();
      if (!target) mark(TABS[Math.max(0, Math.min(TABS.length - 1, Math.round(strip.scrollLeft / strip.clientWidth)))].name);
    });
  }
  clearTimeout(restTimer);
  restTimer = setTimeout(settled, 150);
}, { passive: true });
strip.addEventListener('scrollend', settled);
// Drehen oder andere Breite: ohne Animation wieder genau auf die aktuelle Ansicht
let lastWidth = 0;
new ResizeObserver(() => {
  const width = strip.clientWidth;
  if (!width || width === lastWidth) return;
  lastWidth = width;
  showTab(current, { instant: true });
}).observe(strip);

// ── Kopf: kleiner Titel und Neu laden ────────────────────────────────────────
const headTitleEl = el('kopf-titel');
function headTitle() {
  const view = views[current];
  const visible = view.scrollTop > TITLE_AFTER_PX;
  if (visible) headTitleEl.textContent = view.querySelector('.titel')?.textContent ?? '';
  headTitleEl.classList.toggle('sichtbar', visible);
}
for (const view of Object.values(views)) view.addEventListener('scroll', () => view === views[current] && headTitle(), { passive: true });
// Tipp auf den Kopf (nicht die Knöpfe): Ansicht nach oben, wie der Tipp auf die Statusleiste bei iOS
el('kopf').addEventListener('click', (event) => {
  if (!event.target.closest('button')) toTop(current);
});

const reload = el('neu-laden');
reload.append(icon('refresh'));
reload.addEventListener('click', () => actions.load());

// ── Darstellung ──────────────────────────────────────────────────────────────
const parts = {
  start: createStart(views.start, { showTab }),
  plan: createPlan(views.plan),
  training: createTraining(views.training, { showTab }),
  fortschritt: createProgress(views.fortschritt),
  verlauf: createHistory(views.verlauf),
};
const gate = createGate(el('gate'));
const offline = el('offline');
let wasLoggedIn = false;

function render(state) {
  gate.render(state);
  const loggedIn = state.auth === 'ok';
  document.body.classList.toggle('mit-leiste', loggedIn);
  el('app').hidden = !loggedIn;
  bar.hidden = !loggedIn;
  if (!loggedIn) {
    wasLoggedIn = false;
    return;
  }
  if (!wasLoggedIn) {
    wasLoggedIn = true;
    requestAnimationFrame(() => showTab(current, { instant: true }));
  }
  reload.classList.toggle('laedt', state.loading);
  reload.disabled = state.loading;
  buttons.training.classList.toggle('laeuft', Boolean(activeSession(state.data)));

  if (!state.loaded) {
    // Erster Start ohne gespeicherten Stand: Laden oder Fehler zeigen
    for (const view of Object.values(views)) view.replaceChildren();
    views[current].append(h('p', { class: 'leer' }, state.loadError ?? 'Lädt …'),
      state.loadError ? h('button', { type: 'button', class: 'knopf', onclick: () => actions.load() }, 'Erneut versuchen') : null);
    return;
  }
  offline.hidden = !state.offline;
  if (state.offline) offline.replaceChildren(icon('offline'), h('span', {}, 'Offline – du siehst den gespeicherten Stand.'));
  for (const [name, part] of Object.entries(parts)) {
    try {
      part.render(state);
    } catch (error) {
      console.error(`Ansicht ${name}:`, error);
    }
  }
  refreshSheet();
  headTitle();
}

subscribe(render);
// Ansichten melden reine Anzeige-Änderungen (Chip gewählt, Monat geblättert) über dieses Ereignis.
document.addEventListener('sportboard:render', () => render(getState()));

// ── Start und Neuladen beim Zurückkehren ─────────────────────────────────────
render(getState());
if (session.isConfigured() && session.hasCode()) actions.load();

document.addEventListener('visibilitychange', () => {
  const state = getState();
  if (document.visibilityState !== 'visible' || state.auth !== 'ok') return;
  if (!state.syncedAt || Date.now() - state.syncedAt.getTime() > REFRESH_AFTER_MS) actions.load();
  else render(state); // „seit …“ und Dauer aktuell halten
});
window.addEventListener('online', () => getState().auth === 'ok' && actions.load());

// Kein Zoomen mit zwei Fingern (iOS ignoriert user-scalable=no teils)
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}
