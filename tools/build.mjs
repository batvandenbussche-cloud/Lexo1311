// Fabrique assets/pieces/*.json et js/catalog.js à partir de fichiers MIDI libres (Mutopia) et de folk.mjs.
// Usage : node tools/build.mjs <dossier des fichiers MIDI>
import fs from 'node:fs';
import { parseMidi } from '../js/midi-file.js';
import { buildSong } from '../js/song.js';
import { Coach } from '../js/coach.js';
import { FOLK } from './folk.mjs';
const src = process.argv[2], root = new URL('..', import.meta.url).pathname;
const files = fs.readdirSync(src), meta = JSON.parse(fs.readFileSync(src + '/meta.json')), allBars = JSON.parse(fs.readFileSync(src + '/bars.json')), art = JSON.parse(fs.readFileSync(root + 'tools/art.json'));
fs.mkdirSync(root + 'assets/pieces', { recursive: true });
const FORM = { 'valse-si': [[0, 64], [33, 63], [65, 999]] };
const T = 480, out = [], report = [];
const { ode } = await import('./ode.mjs');
for (const line of fs.readFileSync(root + 'tools/pieces.txt', 'utf8').split('\n')) {
  if (!line || line[0] === '#') continue;
  const [id, title, by, lv, file, ped] = line.split('|');
  let raw, credit = null, bars = null;
  if (file === 'folk') raw = id === 'ex-ode' ? ode() : FOLK[id];
  else {
    const f = files.filter((x) => x.endsWith('.mid') && x.replaceAll('__', '/').includes(file.replaceAll('__', '/')));
    if (f.length !== 1) throw new Error(`${id} : ${f.length} fichiers pour ${file} ${f}`);
    const b = fs.readFileSync(src + '/' + f[0]);
    raw = parseMidi(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    credit = meta[f[0]]; bars = allBars[f[0]];
    if (!credit) throw new Error('licence inconnue : ' + f[0]);
  }
  // main d'après le nom de la portée, sinon d'après la hauteur
  const avg = (t) => t.notes.reduce((a, n) => a + n.midi, 0) / t.notes.length;
  const low = Math.min(...raw.tracks.map(avg)), high = Math.max(...raw.tracks.map(avg));
  const notes = [];
  for (const t of raw.tracks) {
    const name = (t.name || '').toLowerCase();
    const hand = /^(down|lower|lh|left|bass|two|izq|staffl)/.test(name) ? 'L' : /^(up|rh|right|treble|one|der|staffu)/.test(name) ? 'R' : avg(t) - low < high - avg(t) ? 'L' : 'R';
    for (const n of t.notes) notes.push({ ...n, hand });
  }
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
  const enc = (h) => { let p = 0; return notes.filter((n) => n.hand === h).flatMap((n) => { const b = Math.round(n.beat * T), r = [b - p, Math.max(10, Math.round(n.dur * T)), n.midi, n.vel]; p = b; return r; }); };
  // pédale simple quand la partition n'en note pas : une par mesure ou tous les n temps
  let pedals = raw.pedals.map((p) => [Math.round(p.beat * T), p.on ? 1 : 0]);
  const same = (a, k) => a.filter((x, i) => !i || k.some((q) => x[q] !== a[i - 1][q]));
  const sigs = same(raw.timesigs.map((s) => [Math.round(s.beat * T), s.num, s.den]), [1, 2]), keys = same(raw.keysigs.map((k) => [Math.round(k.beat * T), k.fifths]), [1]);
  if (ped !== '0') {
    const s = sigs[0], bar = s[1] * 4 / s[2], first = bars && bars[1] < bar - 0.01 ? bars[1] : 0, every = ped === 'bar' ? bar : +ped, end = Math.max(...notes.map((n) => n.beat));
    pedals = [];
    for (let b = first; b <= end; b += every) pedals.push([Math.round(b * T), 1], [Math.round((b + every) * T) - 12, 0]);
  }
  const tb = bars && bars.map((b) => Math.round(b * T)), reg = !tb || tb.every((b, i) => !i || b - tb[i - 1] === sigs[0][1] * 4 * T / sigs[0][2]);
  const json = { v: 1, ...(reg ? {} : { bars: tb }), R: enc('R'), L: enc('L'), tempos: raw.tempos.map((t) => [Math.round(t.beat * T), +t.spq.toFixed(5)]), sigs, keys, ped: pedals };
  fs.writeFileSync(`${root}assets/pieces/${id}.json`, JSON.stringify(json));
  const { decode } = await import('../js/catalog-format.js');
  const song = buildSong(decode(json)), c = new Coach(song, { stats: {} }, 'full');
  // contrôle : accords frappés trop larges pour une main
  let wide = 0, crossed = song.notes.filter((n) => n.staff).length;
  for (const h of ['R', 'L']) { const N = song.notes.filter((n) => n.hand === h); for (let i = 0; i < N.length;) { let j = i; while (j < N.length && N[j].beat - N[i].beat < 0.03) j++; const m = N.slice(i, j).map((n) => n.midi); if (Math.max(...m) - Math.min(...m) > 16) wide++; i = j; } }
  const a = art[id === 'ex-ode' ? 'ode' : id === 'ex-prelude' ? 'prelude-do' : id];
  out.push({ id, title, by, lv: +lv, dur: Math.round(song.duration), n: c.toLearn().length, ...(credit ? { typ: credit.by, lic: credit.lic } : {}), art: `${a.a}, ${a.t}` });
  report.push(`${id.padEnd(20)} niv ${lv} ${String(song.notes.length).padStart(5)} notes ${String(song.measures.length).padStart(4)} mes ${String(Math.round(song.duration)).padStart(4)} s  larges ${wide} croisées ${crossed} passages ${c.toLearn().length}`);
}
fs.writeFileSync(root + 'js/catalog.js', `// Fichier fabriqué par tools/build.mjs : ne pas modifier à la main.\nexport const CATALOG = [\n${out.map((x) => '  ' + JSON.stringify(x)).join(',\n')},\n];\n`);
console.log(report.join('\n'));
