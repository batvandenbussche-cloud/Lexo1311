// Fabrique assets/pieces/*.json et js/catalog.js à partir de fichiers MIDI libres (Mutopia) et de folk.mjs.
// Usage : node tools/build.mjs <dossier des fichiers MIDI>
import fs from 'node:fs';
import { parseMidi } from '../js/midi-file.js';
import { buildSong, crossHands } from '../js/song.js';
import { Coach } from '../js/coach.js';
import { band, difficulty, settle } from '../js/level.js';
import { FOLK } from './folk.mjs';
import { HITS } from './hits.mjs';
import { winter, largo, carol, canon, lacrimosa } from './arrange.mjs';
const ARRANGE = { hiver: winter, 'hiver-largo': largo, canon };
const src = process.argv[2], root = new URL('..', import.meta.url).pathname;
const files = fs.readdirSync(src), meta = JSON.parse(fs.readFileSync(src + '/meta.json')), allBars = JSON.parse(fs.readFileSync(src + '/bars.json')), art = JSON.parse(fs.readFileSync(root + 'tools/art.json'));
fs.mkdirSync(root + 'assets/pieces', { recursive: true });
const voices = JSON.parse(fs.readFileSync(src + '/voices.json'));
const printed = fs.existsSync(src + '/fingers.json') ? JSON.parse(fs.readFileSync(src + '/fingers.json')) : {};
const HANDS = Object.fromEntries(fs.readFileSync(root + 'tools/hands.txt', 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('|')));
const USUAL = fs.readFileSync(root + 'tools/fingers.txt', 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => { const [id, h, m, f] = l.split('|'); return { id, h, m: m.split(' ').map(Number), f: [...f].map(Number) }; });
const FORM = { 'valse-si': [[0, 64], [33, 63], [65, 999]] };
const LOW = /^:?(down|lower|lh|left|bass|two|izq|staffl|mg)/i, HIGH = /^:?(up|rh|right|treble|one|der|staffu|oben|md)/i;
// Morceaux de tools/notes tirés d'une partition libre : à créditer. Les autres sont des arrangements maison.
const MACLEOD = 'Kevin MacLeod (incompetech.com)', SOURCES = {
  'monkeys-spinning': { by: `${MACLEOD}, transcription MuseScore corrigée ici`, lic: 'Creative Commons Attribution 4.0' },
  'sneaky-snitch': { by: `${MACLEOD}, transcription MuseScore réduite ici à deux mains`, lic: 'Creative Commons Attribution 4.0' },
  'fluffing-duck': { by: `${MACLEOD}, arrangement Kaesi Green, adapté ici`, lic: 'Creative Commons Attribution 4.0' },
  'rhapsody-blue': { by: 'originale de 1924, saisie MuseScore, grand thème adapté ici', lic: 'domaine public' },
  campanella: { by: 'saisie libre MuseScore, vérifiée et complétée ici', lic: 'CC0, domaine public' },
  cumparsita: { by: 'Pablo Moro (MuseScore)', lic: 'CC0, domaine public' },
};
const T = 480, out = [], report = [];
const { ode } = await import('./ode.mjs');
for (const line of fs.readFileSync(root + 'tools/pieces.txt', 'utf8').split('\n')) {
  if (!line || line[0] === '#') continue;
  const [id, title, by, known, file, ped, tempo] = line.split('|');
  let raw, credit = null, bars = null, V = [], F = [];
  if (file === 'notes') { // arrangements et transcriptions rangés en notes dans tools/notes, mains déjà séparées
    const o = JSON.parse(fs.readFileSync(`${root}tools/notes/${id}.json`)), to = (l) => l.map(([beat, dur, midi, vel]) => ({ beat, dur, midi, vel, ch: 0 }));
    raw = { tracks: [{ name: 'up', notes: to(o.R) }, { name: 'down', notes: to(o.L) }], tempos: o.tempos.map(([beat, spq]) => ({ beat, spq })), timesigs: [{ beat: 0, num: o.num, den: o.den }], keysigs: o.keys.map(([beat, fifths]) => ({ beat, fifths })), pedals: [], ...(o.minor ? { minor: 1 } : {}) };
    credit = SOURCES[id] || null; bars = o.bars || null;
  } else if (file === 'folk') raw = id === 'ex-ode' ? ode() : id === 'carol' ? carol() : id === 'lacrimosa' ? lacrimosa() : HITS[id] || FOLK[id];
  else {
    const f = files.filter((x) => x.endsWith('.mid') && x.replaceAll('__', '/').includes(file.replaceAll('__', '/')));
    if (f.length !== 1) throw new Error(`${id} : ${f.length} fichiers pour ${file} ${f}`);
    const b = fs.readFileSync(src + '/' + f[0]);
    raw = parseMidi(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    if (id === 'carmen') { for (const t of raw.tracks) t.notes = t.notes.filter((n) => n.beat < 239.9); for (const k of ['timesigs', 'keysigs']) raw[k] = raw[k].filter((x) => x.beat < 239.9); } // sans le motif du destin, lent, qui suit
    if (ARRANGE[id]) raw = ARRANGE[id](raw);
    credit = meta[f[0]]; bars = allBars[f[0]]; V = voices[f[0]] || []; F = printed[f[0]] || [];
    if (!credit) throw new Error('licence inconnue : ' + f[0]);
  }
  // main d'après le nom de la portée, sinon d'après la hauteur
  const avg = (t) => t.notes.reduce((a, n) => a + n.midi, 0) / t.notes.length;
  const low = Math.min(...raw.tracks.map(avg)), high = Math.max(...raw.tracks.map(avg));
  const notes = [];
  for (const t of raw.tracks) {
    const name = (t.name || '').toLowerCase();
    const hand = LOW.test(name) ? 'L' : HIGH.test(name) ? 'R' : avg(t) - low < high - avg(t) ? 'L' : 'R';
    for (const n of t.notes) notes.push({ ...n, hand });
  }
  printFingers(notes, F);
  // reprise que la partition n'a pas dépliée : liste de mesures à jouer dans l'ordre
  if (FORM[id]) {
    const end = Math.max(...notes.map((n) => n.beat + n.dur)), all = [0, 1]; while (all[all.length - 1] < end - 0.1) all.push(all[all.length - 1] + 3);
    const src2 = notes.splice(0), ped = raw.pedals.splice(0), ks = raw.keysigs.splice(0), tp = raw.tempos.splice(0), nb = [];
    let at = 0, lk = null, lt = null;
    for (const [a, z] of FORM[id]) for (let m = a; m <= Math.min(z, all.length - 2); m++) {
      const s = all[m], e = all[m + 1], mv = (l, to) => l.filter((x) => x.beat >= s - 0.01 && x.beat < e - 0.01).forEach((x) => to.push({ ...x, beat: x.beat - s + at }));
      const k = ks.filter((x) => x.beat <= s + 0.01).pop(), t = tp.filter((x) => x.beat <= s + 0.01).pop();
      if (k && k.fifths !== lk) { raw.keysigs.push({ ...k, beat: at }); lk = k.fifths; }
      if (t && t.spq !== lt) { raw.tempos.push({ ...t, beat: at }); lt = t.spq; }
      mv(src2, notes); mv(ped, raw.pedals); nb.push(at); at += e - s;
    }
    raw.timesigs = raw.timesigs.slice(0, 1); bars = nb;
  }
  notes.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  let kept = setHands(id, notes, V, bars, raw);
  usualFingers(id, kept);
  const marked = kept.filter((n) => n.f0).length;
  spreadFingers(kept);
  // doigtés de l'édition : écart d'index × 10 + doigt
  const digits = (h) => { let p = 0; return kept.filter((n) => n.hand === h).flatMap((n, i) => { if (!n.f0) return []; const r = (i - p) * 10 + n.f0; p = i; return [r]; }); };
  const enc = (h) => { let p = 0; return kept.filter((n) => n.hand === h).flatMap((n) => { const b = Math.round(n.beat * T), r = [b - p, Math.max(10, Math.round(n.dur * T)), n.midi, n.vel]; p = b; return r; }); };
  const cross = (h) => { let p = 0; return kept.filter((n) => n.hand === h).flatMap((n, i) => { if (!n.staff || n.staff === h) return []; const r = i - p; p = i; return [r]; }); };
  retime(raw, tempo, Math.max(...kept.map((n) => n.beat + n.dur)));
  // pédale simple quand la partition n'en note pas : une par mesure ou tous les n temps
  let pedals = raw.pedals.map((p) => [Math.round(p.beat * T), p.on ? 1 : 0]);
  const same = (a, k) => a.filter((x, i) => !i || k.some((q) => x[q] !== a[i - 1][q]));
  const sigs = same(raw.timesigs.map((s) => [Math.round(s.beat * T), s.num, s.den]), [1, 2]), keys = same(raw.keysigs.map((k) => [Math.round(k.beat * T), k.fifths]), [1]);
  if (ped !== '0') {
    const s = sigs[0], bar = s[1] * 4 / s[2], first = bars && bars[1] < bar - 0.01 ? bars[1] : 0, every = ped === 'bar' ? bar : +ped, end = Math.max(...kept.map((n) => n.beat));
    pedals = [];
    for (let b = first; b <= end; b += every) pedals.push([Math.round(b * T), 1], [Math.round((b + every) * T) - 12, 0]);
  }
  const tb = bars && bars.map((b) => Math.round(b * T)), reg = !tb || tb.every((b, i) => !i || b - tb[i - 1] === sigs[0][1] * 4 * T / sigs[0][2]);
  const json = { v: 1, ...(raw.minor ? { minor: 1 } : {}), ...(reg ? {} : { bars: tb }), R: enc('R'), L: enc('L'), ...(cross('R').length ? { XR: cross('R') } : {}), ...(cross('L').length ? { XL: cross('L') } : {}), ...(marked ? { FR: digits('R'), FL: digits('L') } : {}), tempos: raw.tempos.map((t) => [Math.round(t.beat * T), +t.spq.toFixed(5)]), sigs, keys, ped: pedals };
  fs.writeFileSync(`${root}assets/pieces/${id}.json`, JSON.stringify(json));
  const { decode } = await import('../js/catalog-format.js');
  const song = buildSong(decode(json)), c = new Coach(song, { stats: {} }, 'full');
  // contrôle : accords frappés trop larges pour une main
  let wide = 0, crossed = song.notes.filter((n) => n.staff && n.staff !== n.hand).length;
  for (const h of ['R', 'L']) { const N = song.notes.filter((n) => n.hand === h); for (let i = 0; i < N.length;) { let j = i; while (j < N.length && N[j].beat - N[i].beat < 0.03) j++; const m = N.slice(i, j).map((n) => n.midi); if (Math.max(...m) - Math.min(...m) > 16) wide++; i = j; } }
  const a = art[id === 'ex-ode' ? 'ode' : id === 'ex-prelude' ? 'prelude-do' : id];
  const d = settle(difficulty(song), +known || 0);
  out.push({ id, title, by, lv: band(d), d, dur: Math.round(song.duration), n: c.toLearn().length, ...(credit ? { typ: credit.by, lic: credit.lic } : {}), art: `${a.a}, ${a.t}` });
  report.push(`${id.padEnd(20)} niv ${band(d)} ${String(d).padStart(3)} ${String(song.notes.length).padStart(5)} notes ${String(song.measures.length).padStart(4)} mes ${String(Math.round(song.duration)).padStart(4)} s  larges ${wide} croisées ${crossed} passages ${c.toLearn().length}  noire ${song.bpm}  doigtés ${marked} → ${kept.filter((n) => n.f0).length}`);
}
fs.writeFileSync(root + 'js/catalog.js', `// Fichier fabriqué par tools/build.mjs : ne pas modifier à la main.\nexport const CATALOG = [\n${out.map((x) => '  ' + JSON.stringify(x)).join(',\n')},\n];\n`);
console.log(report.join('\n'));

// doigtés imprimés dans l'édition, rattachés aux notes
function printFingers(notes, F) {
  const near = (b, midi, w) => { let r = null; for (const n of notes) { const d = Math.abs(n.beat - b); if (n.midi === midi && d < w && (!r || d < Math.abs(r.beat - b))) r = n; } return r; };
  for (const [b, grace, kind, v] of F) {
    const w = grace ? 0.4 : 0.06;
    if (kind === 'own') { for (const [m, d] of v) { const n = near(b, m, w); if (n) { n.f0 = d; n.fh = n.hand; } } continue; }
    const g = v[0].map((m) => near(b, m, w)).filter(Boolean).sort((x, y) => x.midi - y.midi);
    if (g.length !== v[1].length) continue;
    const ds = g[0].hand === 'R' ? v[1] : [...v[1]].reverse();
    g.forEach((n, i) => { n.f0 = ds[i]; n.fh = n.hand; });
  }
}
// un thème que tous les pianistes doigtent pareil
function usualFingers(id, notes) {
  for (const u of USUAL) {
    if (u.id !== id) continue;
    const l = notes.filter((n) => n.hand === u.h);
    for (let i = 0; i + u.m.length <= l.length; i++) if (u.m.every((m, k) => l[i + k].midi === m && !l[i + k].f0 && (!k || (l[i + k].beat - l[i + k - 1].beat > 0.05 && l[i + k].beat - l[i + k - 1].beat < 1.1)))) u.m.forEach((m, k) => { l[i + k].f0 = u.f[k]; l[i + k].fh = u.h; });
  }
}
// l'éditeur n'écrit un doigté qu'une fois : on le reporte sur les passages identiques (même main, mêmes touches, à l'octave près)
function spreadFingers(notes) {
  for (const n of notes) if (n.f0 && n.fh !== n.hand) delete n.f0;
  for (const h of ['R', 'L']) {
    const g = [];
    for (const n of notes) if (n.hand === h) { const l = g[g.length - 1]; if (l && n.beat - l[0].beat < 0.04) l.push(n); else g.push([n]); }
    // dans une gamme, toutes les fenêtres se ressemblent : on ne reporte que si le dessin est reconnaissable
    const plain = (i, W) => { let up = 0, down = 0, c = 0; for (let j = i - W + 1; j <= i + W; j++) { if (!g[j] || !g[j - 1]) continue; c++; const d = g[j][0].midi - g[j - 1][0].midi; if (d > 0 && d <= 3) up++; if (d < 0 && d >= -3) down++; } return Math.max(up, down) >= c - 1; };
    for (const [W, need] of [[4, 9], [3, 7]]) {
      const known = new Map(), key = (i, k) => { if (plain(i, W)) return null; const o = []; let c = 0; for (let j = i - W; j <= i + W; j++) { if (!g[j] || (j > i - W && g[j][0].beat - g[j - 1][0].beat > 2.1)) return null; o.push(g[j].map((n) => n.midi - g[i][0].midi).join(',')); c++; } return c >= need ? `${g[i][0].midi % 12}:${k}:${o.join('|')}` : null; };
      g.forEach((c, i) => c.forEach((n, k) => { if (n.f0) { const q = key(i, k); if (q) { if (!known.has(q)) known.set(q, new Set()); known.get(q).add(n.f0); } } }));
      g.forEach((c, i) => c.forEach((n, k) => { if (n.f0) return; const v = known.get(key(i, k)); if (v && v.size === 1) { const d = [...v][0]; if (!c.some((o) => o.f0 === d || o.f1 === d)) n.f1 = d; } }));
      // un report qui met le même doigt sur deux touches voisines est faux
      g.forEach((c, i) => { for (const o of [g[i - 1], g[i + 1]]) if (o && Math.abs(o[0].beat - c[0].beat) < 0.6) for (const n of c) if (n.f1 && o.some((x) => x.midi !== n.midi && (x.f0 || x.f1) === n.f1)) n.f1 = 0; });
      for (const c of g) for (const n of c) if (n.f1) { n.f0 = n.f1; delete n.f1; }
    }
  }
}

function setHands(id, notes, V, bars, raw) {
  const spec = (HANDS[id] || '').split(';').filter(Boolean).map((x) => x.trim().split(/\s+/));
  const end = Math.max(...notes.map((n) => n.beat)), counted = [];
  for (let b = 0; b <= end + 0.01;) { counted.push(b); const g = raw.timesigs.filter((x) => x.beat <= b + 0.01).pop() || { num: 4, den: 4 }; b += g.num * 4 / g.den; }
  const starts = bars || counted;
  const barOf = (b) => { let i = starts.length - 1; while (i > 0 && starts[i] > b + 0.02) i--; return i; };
  const give = (n, h) => { if (n.hand === h) return; n.staff = n.staff || n.hand; n.hand = h; if (n.staff === h) delete n.staff; };
  const range = (x) => (x === '*' ? [1, 9999] : x.includes('-') ? x.split('-').map(Number) : [+x, +x]);
  // voix d'origine de chaque note
  const at = new Map();
  for (const v of V) { const k = v[2]; if (!at.has(k)) at.set(k, []); at.get(k).push(v); }
  for (const n of notes) { let best = null; for (const v of at.get(n.midi) || []) { const d = Math.abs(v[0] - n.beat); if (d < 0.1 && (!best || d < best[1])) best = [v, d]; } n.v = best && best[0]; }
  for (const [op, ...a] of spec) {
    if (op === 'sans-portee') { for (const n of notes) if (n.v && !n.v[4] && !n.v[5]) n.off = true; }
    else if (op === 'accomp') { for (const n of notes) if (n.v && n.v[3] === 'accomp') give(n, 'L'); }
    else if (op === 'voix') { const [p, q] = range(a[0] || '*'); for (const n of notes) { const m = barOf(n.beat) + 1; if (n.v && n.v[4] && m >= p && m <= q) give(n, LOW.test(n.v[4]) ? 'L' : 'R'); } }
    else if (op === 'voix+') { for (const n of notes) if (n.v && n.v[4] && HIGH.test(n.v[4])) give(n, 'R'); }
    else if (op === 'G' || op === 'D') {
      const [p, q] = range(a[0]), [t0, t1] = range(a[1]), dur = a.find((x) => x[0] === '>'), h = a[2] && a[2][0] !== '>' ? range(a[2]) : [0, 127];
      for (const n of notes) { const m = barOf(n.beat), t = n.beat - starts[m]; if (m + 1 >= p && m + 1 <= q && t >= t0 - 0.02 && t <= t1 + 0.02 && n.midi >= h[0] && n.midi <= h[1] && (!dur || n.dur > +dur.slice(1))) give(n, op === 'G' ? 'L' : 'R'); }
    } else if (op === 'tard') { const [lo, hi] = range(a[2]); for (const n of notes) if (barOf(n.beat) + 1 === +a[0] && Math.abs(n.beat - starts[+a[0] - 1] - a[1]) < 0.03 && n.midi >= lo && n.midi <= hi) { n.beat += +a[3]; n.dur = Math.max(0.1, n.dur - a[3]); } }
    else if (op !== 'auto') throw new Error(id + ' : consigne inconnue ' + op);
  }
  let out = notes.filter((n) => !n.off).sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  if (spec.some((x) => x[0] === 'auto')) crossHands(out);
  // la même touche écrite aux deux mains au même instant : une seule la joue, celle qui la tient le plus longtemps
  out.forEach((n, i) => { for (let k = i + 1; k < out.length && out[k].beat - n.beat < 0.03; k++) { const o = out[k]; if (o.midi !== n.midi || o.off || n.off) continue; const lose = o.dur > n.dur + 0.01 ? n : o; const win = lose === n ? o : n; win.dur = Math.max(n.dur, o.dur); win.vel = Math.max(n.vel, o.vel); lose.off = true; } });
  return out.filter((n) => !n.off);
}

// tempo choisi à l'oreille des interprétations courantes, pas la valeur par défaut du fichier
function retime(raw, spec, end) {
  if (!raw.tempos.length || raw.tempos[0].beat > 0.01) raw.tempos.unshift({ beat: 0, spq: 1 });
  const secs = () => raw.tempos.reduce((t, x, i) => t + ((raw.tempos[i + 1]?.beat ?? end) - x.beat) * x.spq, 0);
  if (!spec) throw new Error('tempo manquant');
  if (spec[0] === 'x') for (const t of raw.tempos) t.spq /= +spec.slice(1);
  else if (spec[0] === 'd') { const k = +spec.slice(1) / secs(); for (const t of raw.tempos) t.spq *= k; }
  else if (spec.includes(',')) { const v = spec.split(','); if (v.length !== raw.tempos.length) throw new Error('sections de tempo : ' + raw.tempos.length); raw.tempos.forEach((t, i) => { t.spq = 60 / v[i]; }); }
  else raw.tempos = [{ beat: 0, spq: 60 / +spec }];
}
