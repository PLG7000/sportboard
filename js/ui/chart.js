// Einfache SVG-Diagramme über die volle Breite (Linie mit Punkten, Balken). Flach wie in der SATE App:
// eine Akzentfarbe für die Linie bzw. den aktuellen Balken, Achsenbeschriftung leise.

import { formatNumber } from '../calc.js';

const NS = 'http://www.w3.org/2000/svg';
const W = 340;
const H = 170;
const PAD = { top: 14, right: 8, bottom: 22, left: 34 };

function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) if (value != null) el.setAttribute(key, String(value));
  for (const child of children) if (child) el.append(child);
  return el;
}

function text(x, y, content, anchor = 'middle') {
  const el = svg('text', { x, y, 'text-anchor': anchor });
  el.textContent = content;
  return el;
}

/** Schöne Achsengrenzen: unten/oben auf runde Werte. */
function scale(values) {
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const step = 10 ** Math.floor(Math.log10(span));
  return { min: Math.floor((min - span * 0.1) / step) * step, max: Math.ceil((max + span * 0.1) / step) * step };
}

/** Linie: points [{ label, value }] (älteste zuerst). */
export function lineChart(points, { label = 'Verlauf', digits = 1 } = {}) {
  const values = points.map((p) => p.value);
  const { min, max } = scale(values);
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i) => PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v) => PAD.top + innerH - ((v - min) / (max - min)) * innerH;
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = `${path} L${x(points.length - 1).toFixed(1)},${PAD.top + innerH} L${x(0).toFixed(1)},${PAD.top + innerH} Z`;
  const root = svg('svg', { class: 'diagramm', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label },
    svg('line', { class: 'achse', x1: PAD.left, x2: W - PAD.right, y1: PAD.top + innerH, y2: PAD.top + innerH }),
    svg('line', { class: 'achse', x1: PAD.left, x2: W - PAD.right, y1: PAD.top, y2: PAD.top }),
    text(PAD.left - 6, PAD.top + 4, formatNumber(max, digits), 'end'),
    text(PAD.left - 6, PAD.top + innerH + 4, formatNumber(min, digits), 'end'),
    points.length > 1 ? svg('path', { class: 'flaeche', d: area }) : null,
    svg('path', { class: 'linie', d: path }));
  points.forEach((p, i) => {
    if (points.length <= 20 || i === points.length - 1) root.append(svg('circle', { class: 'punkt', cx: x(i), cy: y(p.value), r: 3.5 }));
  });
  // Beschriftung unten: erster und letzter Punkt
  root.append(text(x(0), H - 4, points[0].label, points.length === 1 ? 'middle' : 'start'));
  if (points.length > 1) root.append(text(x(points.length - 1), H - 4, points.at(-1).label, 'end'));
  return root;
}

/** Balken: bars [{ label, value }]; der letzte ist hervorgehoben (aktuelle Woche). */
export function barChart(bars, { label = 'Balken', digits = 1 } = {}) {
  const max = Math.max(...bars.map((b) => b.value), 0) || 1;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / bars.length;
  const root = svg('svg', { class: 'diagramm', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label },
    svg('line', { class: 'achse', x1: PAD.left, x2: W - PAD.right, y1: PAD.top + innerH, y2: PAD.top + innerH }),
    text(PAD.left - 6, PAD.top + 4, formatNumber(max, digits), 'end'),
    text(PAD.left - 6, PAD.top + innerH + 4, '0', 'end'));
  bars.forEach((bar, i) => {
    const height = (bar.value / max) * innerH;
    root.append(svg('rect', {
      class: `balken${i === bars.length - 1 ? ' aktuell' : ''}`,
      x: PAD.left + i * slot + slot * 0.18,
      y: PAD.top + innerH - height,
      width: slot * 0.64,
      height: Math.max(height, bar.value > 0 ? 2 : 0),
      rx: 3,
    }));
    if ((bars.length - 1 - i) % Math.ceil(bars.length / 6) === 0) root.append(text(PAD.left + i * slot + slot / 2, H - 4, bar.label));
  });
  return root;
}
