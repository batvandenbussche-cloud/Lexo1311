// Les dessins des leçons : le clavier, la portée, la durée des notes, les mains, la posture. Tout est tracé ici, sans image à charger.
import { isWhite, named, pitch, pitches, rank, tune, white } from './course.js';

const G = { g: '\uE050', f: '\uE062', whole: '\uE0A2', half: '\uE0A3', black: '\uE0A4', sharp: '\uE262', flat: '\uE260', flag: '\uE240' };
const COLOR = { r: 'var(--right)', l: 'var(--left)' };
const tag = (n, a, kids = '') => `<${n} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}>${kids}</${n}>`;
const line = (x1, y1, x2, y2, o = {}) => tag('line', { x1, y1, x2, y2, stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', ...o });
const text = (x, y, s, o = {}) => tag('text', { x, y, 'text-anchor': 'middle', fill: 'currentColor', stroke: 'none', ...o }, s);
const box = (w, h, kids, label) => tag('svg', { viewBox: `0 0 ${w} ${h}`, class: 'art', role: 'img', 'aria-label': label, style: `--w:${w};--h:${h}` }, kids);

// --- le clavier : de vraies touches, que l'on peut aussi jouer sur l'écran ---
export class Keys {
  constructor(node, { down, up } = {}) {
    this.node = node; this.lo = this.hi = 0; this.keys = new Map(); this.held = new Map();
    const at = (e) => { const k = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.k'); return k && node.contains(k) ? +k.dataset.m : null; };
    const press = (id, m) => { this.held.set(id, m); if (m !== null) down?.(m); };
    const lift = (id) => { const m = this.held.get(id); this.held.delete(id); if (m !== null && m !== undefined) up?.(m); };
    node.addEventListener('pointerdown', (e) => { const m = at(e); if (m === null) return; e.preventDefault(); try { node.setPointerCapture(e.pointerId); } catch { /* déjà levé */ } press(e.pointerId, m); });
    node.addEventListener('pointermove', (e) => { if (!this.held.has(e.pointerId)) return; const m = at(e); if (m === this.held.get(e.pointerId)) return; lift(e.pointerId); press(e.pointerId, m); });
    for (const x of ['pointerup', 'pointercancel']) node.addEventListener(x, (e) => lift(e.pointerId));
  }
  // les octaves à montrer autour de ces notes : des touches assez larges pour le doigt, et toujours un Do ou un Fa au bord
  fit(notes, width, { wide = false, touch = false } = {}) {
    const lo = Math.min(...notes, 60), hi = Math.max(...notes, 60), need = rank(isWhite(hi) ? hi : hi + 1) - rank(isWhite(lo) ? lo : lo - 1) + 1;
    const n = Math.max(need, Math.min(36, Math.max(wide ? 22 : 15, Math.floor(width / (touch ? 40 : 34)))));
    let a = rank(isWhite(lo) ? lo : lo - 1) - Math.floor((n - need) / 2);
    while (![0, 5].includes(white(0, a) % 12)) a--;
    a = Math.max(a, rank(21));
    const b = Math.min(rank(108), Math.max(a + n - 1, rank(isWhite(hi) ? hi : hi + 1)));
    this.build(white(0, a), white(0, b));
  }
  build(lo, hi) {
    if (lo === this.lo && hi === this.hi) return;
    this.lo = lo; this.hi = hi; this.keys.clear();
    const n = rank(hi) - rank(lo) + 1, kids = [];
    for (let m = lo; m <= hi; m++) {
      const w = isWhite(m), k = document.createElement('div'), x = rank(m) - rank(lo) + (w ? 0 : 1);
      k.className = `k ${w ? 'w' : 'b'}`; k.dataset.m = m;
      k.style.left = `${100 * (x - (w ? 0 : [1, 6].includes(m % 12) ? 0.36 : [3, 10].includes(m % 12) ? 0.24 : 0.3)) / n}%`; k.style.width = `${100 * (w ? 1 : 0.6) / n}%`;
      k.append(document.createElement('i'), document.createElement('b'));
      this.keys.set(m, k); kids.push(k);
    }
    this.node.replaceChildren(...kids); this.node.style.setProperty('--n', n);
  }
  // state : { on: Map(touche → { c, name, f }), names : le nom sur toutes les touches blanches, packs : les groupes de touches noires à entourer }
  paint({ on = new Map(), names = false, packs = [] } = {}) {
    for (const [m, k] of this.keys) {
      const s = on.get(m);
      k.classList.toggle('r', s?.c === 'r'); k.classList.toggle('l', s?.c === 'l'); k.classList.toggle('ask', !!s?.ask);
      k.firstChild.textContent = s?.f || ''; k.lastChild.textContent = s?.name || (names && isWhite(m)) ? named(m).replace(' dièse', '♯').replace(' bémol', '♭') : '';
    }
    for (const x of this.node.querySelectorAll('.pack')) x.remove();
    for (const l of packs) {
      const a = this.keys.get(l[0]), b = this.keys.get(l[l.length - 1]);
      if (!a || !b) continue;
      const p = document.createElement('span'), left = parseFloat(a.style.left);
      p.className = 'pack'; p.textContent = l.length; p.style.left = `${left}%`; p.style.width = `${parseFloat(b.style.left) + parseFloat(b.style.width) - left}%`;
      this.node.append(p);
    }
  }
  mark(m, c) { const k = this.keys.get(m); if (!k) return; k.classList.remove('ok', 'no', 'down'); if (c) k.classList.add(c); }
  clear() { for (const k of this.keys.values()) k.classList.remove('ok', 'no', 'down'); }
}
export const blackPacks = (lo, hi, which) => {
  const out = [];
  for (let o = 12; o < 120; o += 12) for (const l of [[o + 1, o + 3], [o + 6, o + 8, o + 10]]) if (l[0] >= lo && l[l.length - 1] <= hi && (which === 'both' || l.length === which)) out.push(l);
  return out;
};

// --- la portée ---
const STEPS = { sol: rank(pitch('e4')), fa: rank(pitch('g2')) }; // la ligne du bas de chaque portée
const spelt = (s) => { const x = /^([a-g])([#b]?)(\d)$/.exec(s); return { d: rank(pitch(x[1] + x[3])), alt: x[2], midi: pitch(s) }; };
const label = (m, alt) => (alt === 'b' ? `${named(m + 1)}♭` : alt === '#' ? `${named(m - 1)}♯` : named(m));
function lines(x1, x2, y0, sp, mark) { let s = ''; for (let i = 0; i < 5; i++) s += line(x1, y0 - i * sp, x2, y0 - i * sp, i === mark ? { stroke: 'var(--key)', 'stroke-width': 4 } : { stroke: '#ffffff59', 'stroke-width': 1.6 }); return s; }
const clefAt = (clef, x, y0, sp) => tag('text', { x, y: y0 - (clef === 'f' ? 3 : 1) * sp, 'font-family': 'Bravura', 'font-size': sp * 4, fill: 'var(--key)' }, clef === 'f' ? G.f : G.g);
// une note : la tête, la queue, la petite ligne si elle est hors de la portée
function head(x, d, base, y0, sp, { dur = 1, alt = '', color = 'var(--key)', id = '' } = {}) {
  const k = d - base, y = y0 - k * sp / 2, up = k < 4, hw = sp * 0.59;
  let s = '';
  for (let l = -2; l >= k; l -= 2) s += line(x - hw * 1.75, y0 - l * sp / 2, x + hw * 1.75, y0 - l * sp / 2, { stroke: '#ffffff99' });
  for (let l = 10; l <= k; l += 2) s += line(x - hw * 1.75, y0 - l * sp / 2, x + hw * 1.75, y0 - l * sp / 2, { stroke: '#ffffff99' });
  if (dur < 4) s += line(up ? x + hw * 0.96 : x - hw * 0.96, y + (up ? -1 : 1) * sp * 0.16, up ? x + hw * 0.96 : x - hw * 0.96, y + (up ? -3.4 : 3.4) * sp, { stroke: color, 'stroke-width': 2.4, 'stroke-linecap': 'butt' });
  s += tag('text', { x: x - hw * (dur >= 4 ? 1.43 : 1), y, 'font-family': 'Bravura', 'font-size': sp * 4, fill: color }, dur >= 4 ? G.whole : dur >= 2 ? G.half : G.black);
  if (alt) s += tag('text', { x: x - hw * 3.1, y, 'font-family': 'Bravura', 'font-size': sp * 4, fill: color }, alt === '#' ? G.sharp : G.flat);
  return tag('g', { class: 'note', ...(id !== '' ? { 'data-i': id } : {}) }, s);
}
// notes : 'c4 e4 g4', posées côte à côte. names : leur nom en dessous. mark : la ligne à repérer
export function staff({ notes, names, clef = 'g', line: mark = null, big = false }) {
  const l = notes.split(' ').map(spelt), base = STEPS[clef === 'f' ? 'fa' : 'sol'], sp = big ? 24 : 20, w = Math.max(big ? 230 : 250, 130 + l.length * (l.length > 6 ? 54 : 66)), y0 = sp * 8.4, x0 = 108;
  const step = (w - x0 - 34) / Math.max(1, l.length - 1), at = (i) => (l.length === 1 ? (x0 + w) / 2 - 8 : x0 + 10 + i * step), low = Math.max(y0 + sp * 1.2, ...l.map((n) => y0 - (n.d - base) * sp / 2 + sp * 0.9)), color = clef === 'f' ? COLOR.l : COLOR.r;
  let s = lines(8, w - 8, y0, sp, mark ? (spelt(mark).d - base) / 2 : -1) + clefAt(clef, 18, y0, sp);
  l.forEach((n, i) => { s += head(at(i), n.d, base, y0, sp, { dur: 1, alt: n.alt, color, id: i }); if (names) s += text(at(i), low + 26, label(n.midi, n.alt), { 'font-size': 22, 'font-weight': 700, class: 'lab', 'data-i': i }); });
  return box(w, Math.round(low + (names ? 40 : 18)), s, names ? `Sur la portée : ${l.map((n) => label(n.midi, n.alt)).join(', ')}` : 'Une note sur la portée');
}

// le soupir n'est pas dans la police : il est tracé
const rest = (x, y, sp) => tag('path', { d: 'M-3 -14 L5 -4 C1 0 1 4 6 9 C1 7 -3 9 0 15 C-7 11 -6 4 0 5 L-6 -3 C-1 -7 -1 -10 -3 -14 Z', transform: `translate(${x} ${y}) scale(${sp / 11})`, fill: '#ffffffa6' });
// --- la durée : l'écriture en haut, la longueur en dessous, et les temps que l'on compte ---
export function values(str, { num = 4, left = false } = {}) {
  const toks = str.split(/\s+/), clef = left ? 'f' : 'g', base = STEPS[left ? 'fa' : 'sol'], sp = 17, t = tune(str), n = t.beats, x0 = 92, u = Math.max(46, Math.min(74, 660 / n)), w = x0 + n * u + 18, y0 = sp * 7.6, yb = y0 + sp * 3.6, color = left ? COLOR.l : COLOR.r;
  let s = lines(8, w - 8, y0, sp, -1) + clefAt(clef, 18, y0, sp), b = 0, i = 0;
  const pairs = [];
  for (const tok of toks) {
    if (tok === '|') { s += line(x0 + b * u - 8, y0, x0 + b * u - 8, y0 - 4 * sp, { stroke: '#ffffff59' }); continue; }
    const x = tok.match(/^(r|[a-g][#b]?\d)(?::([\d.]+))?/), d = +(x[2] || 1), cx = x0 + b * u + 14;
    if (x[1] === 'r') s += rest(cx + 4, y0 - 2 * sp, sp);
    else {
      const o = spelt(x[1]);
      s += head(cx, o.d, base, y0, sp, { dur: d, alt: o.alt, color, id: i });
      if (d === 0.5) pairs.push([cx, y0 - (o.d - base) * sp / 2]);
      s += tag('rect', { x: x0 + b * u, y: yb, width: d * u - 6, height: 20, rx: 6, fill: color, class: 'note', 'data-i': i++ });
    }
    b += d;
  }
  // deux croches sont reliées par une barre
  for (let k = 0; k + 1 < pairs.length; k += 2) { const [a, c] = [pairs[k], pairs[k + 1]], y = Math.min(a[1], c[1]) - 3.4 * sp; s += line(a[0] + sp * 0.57, y + 3, c[0] + sp * 0.57, y + 3, { stroke: color, 'stroke-width': 8, 'stroke-linecap': 'butt' }); }
  for (let k = 0; k < n; k++) s += text(x0 + k * u + u / 2 - 3, yb + 46, (k % num) + 1, { 'font-size': 19, 'font-weight': 700, class: `beat${k % num ? '' : ' one'}`, 'data-b': k });
  return box(Math.round(w), Math.round(yb + 56), s, 'La durée des notes, et les temps à compter');
}

// --- les mains, vues d'en haut comme on les voit en jouant ---
const FINGERS = [[66, 172, 24, 122, 30], [72, 132, 62, 50, 27], [98, 124, 97, 28, 28], [124, 128, 132, 42, 26], [147, 142, 167, 78, 23]];
function hand(side, x0) {
  const m = side === 'L', c = COLOR[m ? 'l' : 'r'], X = (x) => x0 + (m ? 190 - x : x), cap = (x1, y1, x2, y2, w, col) => line(X(x1), y1, X(x2), y2, { stroke: col, 'stroke-width': w });
  const palm = (o) => tag('path', { d: 'M60 134 Q104 108 156 142 L150 196 Q147 226 122 228 L92 228 Q70 226 62 196 Z', transform: `translate(${x0 + (m ? 190 : 0)} 0) scale(${m ? -1 : 1} 1)`, ...o });
  let s = '';
  // d'abord le contour, puis la peau par-dessus : les doigts et la paume ne font qu'un
  for (const [x1, y1, x2, y2, w] of FINGERS) s += cap(x1, y1, x2, y2, w + 6, c);
  s += cap(84, 200, 62, 168, 46, c) + palm({ fill: c, stroke: c, 'stroke-width': 12, 'stroke-linejoin': 'round' });
  for (const [x1, y1, x2, y2, w] of FINGERS) s += cap(x1, y1, x2, y2, w, '#2b2730');
  s += cap(84, 200, 62, 168, 40, '#2b2730') + palm({ fill: '#2b2730', stroke: '#2b2730', 'stroke-width': 5, 'stroke-linejoin': 'round' });
  FINGERS.forEach(([, , x, y], i) => { s += tag('circle', { cx: X(x), cy: y, r: 15, fill: c, class: 'fing', 'data-f': i + 1 }) + text(X(x), y + 7, i + 1, { 'font-size': 20, 'font-weight': 800, fill: 'var(--dark)' }); });
  return s + text(X(104), 206, m ? 'Gauche' : 'Droite', { 'font-size': 19, 'font-weight': 700 });
}
export function hands(which) {
  if (which !== 'both') return box(194, 236, hand(which, 0), which === 'L' ? 'La main gauche et ses numéros' : 'La main droite et ses numéros');
  return box(420, 236, hand('L', 0) + hand('R', 222), 'Les deux mains, vues d’en haut. Le pouce est le 1, le petit doigt le 5');
}

// --- s'asseoir, arrondir la main, la pédale ---
const INK = 'var(--key)', DIM = '#ffffff40', SKIN = '#cfc6bd';
export function sit() {
  let s = '';
  // le piano, le siège
  s += tag('path', { d: 'M252 66 H338 V226 H322 V160 H252 Z', fill: '#2b2730', stroke: DIM, 'stroke-width': 2 }) + tag('rect', { x: 206, y: 138, width: 60, height: 22, rx: 4, fill: '#2b2730', stroke: DIM, 'stroke-width': 2 }) + tag('rect', { x: 208, y: 130, width: 46, height: 8, rx: 2, fill: INK }) + line(214, 160, 214, 226, { stroke: DIM, 'stroke-width': 6 });
  s += tag('rect', { x: 62, y: 172, width: 76, height: 14, rx: 6, fill: '#2b2730', stroke: DIM, 'stroke-width': 2 }) + line(74, 186, 74, 226, { stroke: DIM, 'stroke-width': 6 }) + line(126, 186, 126, 226, { stroke: DIM, 'stroke-width': 6 }) + line(20, 229, 344, 229, { stroke: DIM });
  // la personne
  const p = (a, w, c = SKIN) => tag('polyline', { points: a, fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  s += p('108,158 164,160 174,216 194,220', 20, '#8d8590') + p('106,156 108,84', 34) + p('108,80 111,60', 13) + tag('circle', { cx: 114, cy: 42, r: 20, fill: SKIN }) + p('112,88 128,134 196,126', 14, INK) + p('196,126 210,124 216,129', 9, INK);
  // les deux repères : le dos droit, l'avant-bras à la hauteur des touches
  s += line(78, 58, 78, 160, { stroke: 'var(--ok)', 'stroke-dasharray': '2 9', 'stroke-width': 4 }) + line(118, 146, 204, 146, { stroke: 'var(--ok)', 'stroke-dasharray': '2 9', 'stroke-width': 4 });
  return box(360, 240, s, 'Une personne assise au piano, le dos droit, les avant-bras à la hauteur des touches');
}
export function ball() {
  let s = '';
  for (let i = 0; i < 5; i++) s += tag('rect', { x: 20 + i * 64, y: 176, width: 61, height: 26, rx: 4, fill: INK }) + tag('rect', { x: 20 + i * 64, y: 202, width: 61, height: 10, rx: 3, fill: SKIN });
  s += tag('circle', { cx: 206, cy: 128, r: 46, fill: 'none', stroke: 'var(--ok)', 'stroke-width': 4, 'stroke-dasharray': '2 9', 'stroke-linecap': 'round' });
  // le même trait que les mains vues d'en haut : un contour clair, l'intérieur sombre. Les doigts du fond d'abord
  const f = (d, w, c = INK) => tag('path', { d, fill: 'none', stroke: c, 'stroke-width': w + 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) + tag('path', { d, fill: 'none', stroke: '#2b2730', 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  s += f('M150 74 C200 50 268 62 292 98 C302 116 304 138 302 160', 21, '#ffffff66') + f('M150 74 C196 54 252 66 272 100 C282 120 282 142 278 162', 23, '#ffffff99') + f('M140 76 C186 60 232 72 250 104 C260 124 258 144 254 163', 25);
  s += f('M124 92 C146 112 150 138 164 163', 24) + f('M14 108 C62 106 92 92 140 80', 44) + tag('path', { d: 'M96 92 C128 80 152 76 172 72', fill: 'none', stroke: '#2b2730', 'stroke-width': 34, 'stroke-linecap': 'round' });
  return box(360, 224, s, 'Une main arrondie sur les touches, comme si elle tenait une balle');
}
export function pedal() {
  let s = tag('path', { d: 'M30 30 H330 V96 H30 Z', fill: '#2b2730', stroke: DIM, 'stroke-width': 2 });
  [110, 180, 250].forEach((x, i) => { const on = i === 2, c = on ? '#ffd27a' : '#8a7a55'; s += tag('path', { d: `M${x - 9} 96 L${x - 9} 130 Q${x - 24} 150 ${x - 22} 176 Q${x - 20} 200 ${x} 200 Q${x + 20} 200 ${x + 22} 176 Q${x + 24} 150 ${x + 9} 130 L${x + 9} 96 Z`, fill: c, class: on ? 'pulse' : '' }); });
  return box(360, 224, s, 'Trois pédales : c’est celle de droite');
}

// les notes d'un dessin, pour les allumer sur le clavier
export function litBy(kb) {
  const on = new Map(), put = (str, c, f) => str && pitches(str).flat().forEach((m, i) => on.set(m, { c, name: kb.names, f: f ? f.split(' ')[i] : '' }));
  put(kb.left, 'l', kb.fingerL); put(kb.on, kb.hand === 'L' ? 'l' : 'r', kb.finger);
  return on;
}
