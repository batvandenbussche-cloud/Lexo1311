// Dessin sur canvas : portée défilante, notes qui tombent, clavier.
import { beatUnit, nameFr, spell } from './song.js';

export const C = {
  paper: '#ffffff', ink: '#2a1238', rule: '#b7a9bd', lane: '#f5eef4', lane2: '#fbf7fa', grid: '#dccfdc', soft: '#7a6684',
  R: '#f0506e', Rb: '#c9284c', Rs: '#d42a50', L: '#4a8df8', Lb: '#1f5fd0', Ls: '#1f5fd0', hit: '#35b877', hitS: '#1b8f57', miss: '#a79bad', wrong: '#ff8a00',
};
const BLACK = [1, 3, 6, 8, 10], isBlack = (m) => BLACK.includes(m % 12);
const G = { g: '\uE050', f: '\uE062', flat: '\uE260', nat: '\uE261', sharp: '\uE262', dsharp: '\uE263', dflat: '\uE264', whole: '\uE0A2', half: '\uE0A3', black: '\uE0A4', dot: '\uE1E7', up8: '\uE240', dn8: '\uE241', up16: '\uE242', dn16: '\uE243' };
const VALUES = [[4, 'whole'], [3, 'half', 1], [2, 'half'], [1.5, 'black', 1], [1, 'black'], [0.75, 'black', 1, 1], [0.5, 'black', 0, 1], [0.375, 'black', 1, 2], [0.25, 'black', 0, 2], [0.125, 'black', 0, 3]];
const SHARPS = { t: [38, 35, 39, 36, 33, 37, 34], b: [24, 21, 25, 22, 19, 23, 20] };
const FLATS = { t: [34, 37, 33, 36, 32, 35, 31], b: [20, 23, 19, 22, 18, 21, 17] };

export class View {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.mode = 'both'; this.names = true; }

  resize() {
    const r = this.cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2.5);
    this.w = r.width; this.h = r.height; this.dpr = d;
    this.cv.width = Math.round(r.width * d); this.cv.height = Math.round(r.height * d);
    this.layout();
  }

  setSong(song) {
    this.song = song;
    this.focus = null;
    this.engrave();
    this.layout();
  }

  // ne montre que les touches utiles au passage travaillé : elles sont plus grandes
  setFocus(notes) { this.focus = notes?.length ? notes : null; this.layout(); }

  layout() {
    if (!this.song || !this.w) return;
    const { w, h } = this;
    // étendue du clavier : celle du morceau, arrondie à des octaves pratiques
    const zone = this.focus || this.song.notes;
    let lo = Infinity, hi = 0;
    for (const n of zone) { lo = Math.min(lo, n.midi); hi = Math.max(hi, n.midi); }
    lo -= 1; hi += 1;
    while (hi - lo < 16) { if (lo > 24) lo--; hi++; }
    while (isBlack(lo) || ![0, 5].includes(lo % 12)) lo--;
    while (isBlack(hi) || ![4, 11].includes(hi % 12)) hi++;
    this.lo = Math.max(21, lo); this.hi = Math.min(108, hi);
    const whites = [];
    for (let m = this.lo; m <= this.hi; m++) if (!isBlack(m)) whites.push(m);
    const kw = this.kw = w / whites.length;
    this.keys = new Map();
    whites.forEach((m, i) => this.keys.set(m, { x: i * kw, w: kw }));
    for (let m = this.lo; m <= this.hi; m++) if (isBlack(m)) { const x = this.keys.get(m - 1).x + kw, o = { 1: -0.1, 3: 0.1, 6: -0.12, 8: 0, 10: 0.12 }[m % 12]; this.keys.set(m, { x: x + (o - 0.31) * kw, w: kw * 0.62, black: true }); }
    this.kh = this.mode === 'sheet' && h < 380 ? 0 : Math.max(64, Math.min(h * 0.26, kw * 5.4, 190));
    this.ky = h - this.kh;
    this.sh = this.mode === 'keys' ? 0 : this.mode === 'sheet' ? this.ky - 6 : Math.round((h - this.kh) * (h < 420 ? 0.62 : 0.54));

    // portée : l'espace vertical dépend de la tessiture réelle
    const e = this.ext, top = Math.max(3, e.tTop), gap = Math.max(5.5, e.tBot + e.bTop + 1.5), bot = Math.max(2.5, e.bBot);
    const total = top + 4 + gap + 4 + bot;
    this.sp = Math.max(4, Math.min(13, this.sh / total));
    const extra = (this.sh - total * this.sp) / 2;
    this.yT = Math.max(0, extra) + (top + 4) * this.sp;       // ligne du bas de la portée du haut
    this.yB = this.yT + (gap + 4) * this.sp;
    this.ppb = Math.max(this.sp * 5, Math.min(this.sp * 2.1 / this.dense, this.sp * 15));
    this.cursor = Math.max(this.sp * 11, w * 0.24);
    const fast = this.dense * 60 / this.song.bpm;
    this.pps = Math.max(90, Math.min(260, Math.max((this.ky - this.sh) / 2.2, Math.min(26 / fast, (this.ky - this.sh) / 1.1))));
    // abscisse de chaque mesure, avec un peu d'air après la barre
    let x = 0;
    this.mx = this.song.measures.map((m) => { const v = x; x += m.len * this.ppb + this.sp * 1.7; return v; });
    this.mx.push(x);
  }

  noteX(b, i = this.song.measureAt(b)) { return this.mx[i] + (b - this.song.measures[i].beat) * this.ppb; }
  // position du curseur : continue, même au passage des barres de mesure
  headX(b) {
    const i = this.song.measureAt(b), m = this.song.measures[i], q = Math.min(this.dense, m.len / 2), left = m.beat + m.len - b;
    return left < q ? this.mx[i + 1] - (left / q) * (q * this.ppb + this.sp * 1.7) : this.noteX(b, i);
  }

  // --- gravure ---------------------------------------------------------
  engrave() {
    const s = this.song, L = s.notes.filter((n) => n.hand === 'L').map((n) => n.midi).sort((a, b) => a - b);
    this.lowClef = L.length && L[L.length >> 1] > 62 ? 't' : 'b';
    this.chords = [];
    this.ext = { tTop: 0, tBot: 0, bTop: 0, bBot: 0 };
    const gaps = [];
    for (const hand of ['R', 'L']) {
      const ref = hand === 'R' || this.lowClef === 't' ? 30 : 18, list = [];
      for (const n of s.notes) {
        if (n.hand !== hand) continue;
        const c = list[list.length - 1];
        if (c && n.beat - c.beat < 0.04) c.notes.push(n); else list.push({ beat: n.beat, m: n.m, hand, notes: [n] });
        const up = (n.d - ref) / 2 - 4, down = (ref - n.d) / 2;
        const [a, b] = hand === 'R' ? ['tTop', 'tBot'] : ['bTop', 'bBot'];
        this.ext[a] = Math.max(this.ext[a], up + 1); this.ext[b] = Math.max(this.ext[b], down + 1);
      }
      let state = new Map(), cur = -1;
      list.forEach((c, i) => {
        const m = s.measures[c.m], next = Math.min(list[i + 1]?.beat ?? Infinity, m.beat + m.len);
        const gap = next - c.beat, dur = Math.max(...c.notes.map((n) => n.dur));
        if (list[i + 1]) gaps.push(list[i + 1].beat - c.beat);
        const q = dur < gap && dur > gap * 0.6 ? gap : dur;
        let v = VALUES[0], bd = Infinity;
        for (const x of VALUES) for (const f of [1, 2 / 3]) { if (f !== 1 && (x[2] || x[0] > 1)) continue; const d = Math.abs(Math.log(q / (x[0] * f))) + (f === 1 ? 0 : 0.03); if (d < bd) { bd = d; v = x; } }
        c.head = v[1]; c.dot = v[2]; c.flags = v[3] || 0; c.ref = ref;
        c.notes.sort((a, b) => a.d - b.d);
        const lo = c.notes[0].d, hi = c.notes[c.notes.length - 1].d;
        c.up = (lo + hi) / 2 < ref + 4;
        // altérations, mémorisées dans la mesure
        if (c.m !== cur) { state = new Map(); cur = c.m; }
        let col = 0, prevD = 99;
        for (const n of [...c.notes].reverse()) {
          const keyAlt = keyAlter(n.step, m.fifths), now = state.get(n.d) ?? keyAlt;
          n.acc = n.alter !== now ? n.alter : null;
          if (n.acc !== null) { state.set(n.d, n.alter); col = prevD - n.d < 6 ? (col + 1) % 3 : 0; n.accCol = col; prevD = n.d; }
        }
        // secondes : une tête de l'autre côté de la hampe
        let shifted = false;
        const o = c.up ? c.notes : [...c.notes].reverse();
        o.forEach((n, k) => { shifted = k > 0 && Math.abs(n.d - o[k - 1].d) === 1 && !shifted; n.shift = shifted; });
      });
      // ligatures par temps
      for (let i = 0; i < list.length;) {
        const c = list[i], m = s.measures[c.m], u = beatUnit(m), slot = (x) => Math.floor((x.beat - m.beat + 0.03) / u);
        let j = i + 1;
        if (c.flags) while (j < list.length && list[j].m === c.m && list[j].flags && slot(list[j]) === slot(c)) j++;
        if (j - i > 1) {
          const g = list.slice(i, j), avg = g.reduce((a, x) => a + (x.notes[0].d + x.notes[x.notes.length - 1].d) / 2, 0) / g.length;
          const beam = { up: avg < ref + 4, list: g, tip: 0 };
          beam.tip = beam.up ? Math.max(...g.map((x) => x.notes[x.notes.length - 1].d)) + 6 : Math.min(...g.map((x) => x.notes[0].d)) - 6;
          g.forEach((x) => { x.up = beam.up; x.beam = beam; });
        }
        i = j;
      }
      this.chords.push(...list);
    }
    this.chords.sort((a, b) => a.beat - b.beat);
    gaps.sort((a, b) => a - b);
    this.dense = Math.max(0.12, gaps[Math.floor(gaps.length * 0.12)] || 1);
  }

  // --- rendu -----------------------------------------------------------
  draw(eng) {
    if (!this.song || !this.w) return;
    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.mode !== 'sheet') this.drawFall(eng); 
    if (this.mode !== 'keys') this.drawSheet(eng);
    if (this.kh) this.drawKeys(eng);
    if (eng.counting) {
      const s = this.song, m = s.measures[s.measureAt(s.toBeat(eng.from))], len = eng.mlen(m), u = len / eng.count;
      const n = Math.min(eng.count, Math.max(1, Math.floor((eng.pos - (eng.from - len)) / u) + 1));
      g.font = '700 92px Gabarito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const y = this.mode === 'sheet' ? this.sh / 2 : (this.sh + this.ky) / 2;
      g.fillStyle = C.ink; g.beginPath(); g.arc(this.w / 2, y, 70, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.fillText(n, this.w / 2, y + 6);
    }
  }

  active(eng, n) { return (eng.opt.hands === 'both' || n.hand === eng.opt.hands) && n.t >= eng.startT - 0.02 && n.t < eng.endT - 0.02; }

  drawSheet(eng) {
    const { g, w, sp, song: s } = this, beat = s.toBeat(eng.pos), off = this.cursor - this.headX(beat), X = (b, i) => off + this.noteX(b, i);
    const line = (y0, y1, x) => { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); };
    const text = (t, x, y, k = 4) => { g.font = `${sp * k}px Bravura`; g.fillText(t, x, y); };
    g.save();
    g.beginPath(); g.rect(0, 0, w, this.sh); g.clip();
    g.fillStyle = eng.opt.loop ? C.lane : C.paper; g.fillRect(0, 0, w, this.sh);
    if (eng.opt.loop) { const a = X(s.measures[eng.opt.loop[0]].beat), z = s.measures[eng.opt.loop[1]], b = off + this.mx[z.i + 1]; g.fillStyle = C.paper; g.fillRect(a - sp * 1.3, 0, b - a, this.sh); }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.strokeStyle = C.rule; g.lineWidth = Math.max(0.8, sp * 0.09);
    for (const y of [this.yT, this.yB]) for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, y - i * sp); g.lineTo(w, y - i * sp); g.stroke(); }

    const m0 = Math.max(0, this.mx.findIndex((v) => v + off > 0) - 1), sigW = (f) => (3.6 + Math.abs(f) * 0.95) * sp;
    const cur = s.measures[s.measureAt(beat)];
    const headW = sigW(cur.fifths) + sp * 1.6;
    for (let i = m0; i < s.measures.length; i++) {
      const m = s.measures[i], x = X(m.beat, i) - sp * 1.3;
      if (x > w) break;
      g.strokeStyle = C.ink; g.lineWidth = 1;
      line(this.yT - 4 * sp, this.yB, x);
      g.fillStyle = C.soft; g.font = `600 ${Math.max(12, sp * 1.3)}px Figtree, sans-serif`;
      g.fillText(i + 1, x + 4, Math.max(13, this.yT - 4 * sp - sp * 1.2));
      const p = s.measures[i - 1];
      if (!p || p.num !== m.num || p.den !== m.den) {
        g.fillStyle = C.ink; g.textAlign = 'right';
        const dg = (v) => [...String(v)].map((c) => String.fromCharCode(0xe080 + +c)).join('');
        for (const y of [this.yT, this.yB]) { text(dg(m.num), x - sp * 0.3, y - 3 * sp); text(dg(m.den), x - sp * 0.3, y - sp); }
        g.textAlign = 'left';
      }
    }

    const expected = eng.playing && eng.opt.mode === 'learn' ? eng.steps[eng.stepIdx] : null;
    for (const c of this.chords) {
      const x = X(c.beat, c.m);
      if (x > w + 60) break;
      if (x < -this.ppb * 4 - 60) continue;
      const y0 = c.hand === 'R' ? this.yT : this.yB, Y = (d) => y0 - (d - c.ref) * sp / 2;
      const on = this.active(eng, c.notes[0]);
      g.globalAlpha = on ? 1 : 0.28;
      // durée tenue
      for (const n of c.notes) {
        const st = eng.state.get(n.id);
        n.col = st === 'hit' ? C.hitS : st === 'miss' ? C.miss : c.hand === 'R' ? C.Rs : C.Ls;
        if (n.dur > 0.4) { g.globalAlpha *= 0.22; g.fillStyle = n.col; g.fillRect(x + sp * 0.6, Y(n.d) - sp * 0.22, Math.max(0, n.dur * this.ppb - sp), sp * 0.44); g.globalAlpha = on ? 1 : 0.28; }
        if (expected && expected.notes.includes(n) && st !== 'hit') { g.fillStyle = '#ffd84d'; g.beginPath(); g.arc(x + sp * 0.6, Y(n.d), sp * 1.15, 0, 7); g.fill(); }
      }
      const lo = c.notes[0].d, hi = c.notes[c.notes.length - 1].d;
      g.strokeStyle = C.ink; g.lineWidth = Math.max(0.9, sp * 0.13);
      const ledger = (d) => { g.beginPath(); g.moveTo(x - sp * 0.4, Y(d)); g.lineTo(x + sp * 1.6, Y(d)); g.stroke(); };
      for (let d = c.ref - 2; d >= lo; d -= 2) ledger(d);
      for (let d = c.ref + 10; d <= hi; d += 2) ledger(d);
      if (c.head !== 'whole') {
        const tip = c.beam ? c.beam.tip : c.up ? Math.max(hi + 7, c.ref + 4) : Math.min(lo - 7, c.ref + 4);
        const sx = c.up ? x + sp * 1.12 : x + sp * 0.06;
        line(Y(c.up ? lo : hi), Y(tip), sx);
        if (c.flags && !c.beam) { g.fillStyle = C.ink; text(c.flags > 1 ? (c.up ? G.up16 : G.dn16) : c.up ? G.up8 : G.dn8, sx - sp * 0.06, Y(tip)); }
        if (c.beam && c.beam.list[0] === c) {
          g.fillStyle = C.ink;
          const bl = c.beam.list, dir = c.up ? 1 : -1, bx = (k) => X(k.beat, k.m) + sp * (c.up ? 1.12 : 0.06), yy = Y(tip);
          for (let lv = 0; lv < 3; lv++) for (let i = 0; i < bl.length; i++) {
            if (bl[i].flags <= lv) continue;
            const y = yy + dir * lv * sp * 0.75 - (c.up ? 0 : sp * 0.5);
            const nx = bl[i + 1];
            if (nx && nx.flags > lv) g.fillRect(bx(bl[i]) - 0.6, y, bx(nx) - bx(bl[i]) + 1.2, sp * 0.5);
            else if (!(bl[i - 1] && bl[i - 1].flags > lv)) g.fillRect(bx(bl[i]) - (i ? sp : 0), y, sp, sp * 0.5);
          }
        }
      }
      for (const n of c.notes) {
        const nx = x + (n.shift ? (c.up ? 1.12 : -1.12) * sp : 0);
        g.fillStyle = n.col;
        text(G[c.head], nx, Y(n.d));
        if (c.dot) text(G.dot, x + sp * 1.5, Y(n.d) - (n.d % 2 === 0 ? sp * 0.5 : 0));
        if (n.acc !== null) { g.fillStyle = C.ink; text(n.acc === 0 ? G.nat : n.acc === 1 ? G.sharp : n.acc === -1 ? G.flat : n.acc > 0 ? G.dsharp : G.dflat, x - sp * (1.2 + n.accCol * 1.05), Y(n.d)); }
      }
      g.globalAlpha = 1;
    }

    // clés et armure, fixes à gauche
    g.fillStyle = C.paper; g.fillRect(0, 0, headW, this.sh);
    g.strokeStyle = C.rule; g.lineWidth = Math.max(0.8, sp * 0.09);
    for (const y of [this.yT, this.yB]) for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, y - i * sp); g.lineTo(headW, y - i * sp); g.stroke(); }
    const fade = g.createLinearGradient(headW, 0, headW + sp * 2.5, 0);
    fade.addColorStop(0, '#fff'); fade.addColorStop(1, '#ffffff00');
    g.fillStyle = fade; g.fillRect(headW, 0, sp * 2.5, this.sh);
    g.fillStyle = C.ink;
    [['t', this.yT], [this.lowClef, this.yB]].forEach(([k, y]) => {
      text(k === 't' ? G.g : G.f, sp * 0.6, y - (k === 't' ? 1 : 3) * sp);
      const f = cur.fifths, tab = (f > 0 ? SHARPS : FLATS)[k], ref = k === 't' ? 30 : 18;
      for (let i = 0; i < Math.abs(f); i++) text(f > 0 ? G.sharp : G.flat, sp * (3.7 + i * 0.95), y - (tab[i] - ref) * sp / 2);
    });
    // curseur
    g.fillStyle = C.ink; g.globalAlpha = 0.8; g.fillRect(this.cursor + sp * 0.6 - 1, 0, 2, this.sh); g.globalAlpha = 1;
    g.restore();
  }

  drawFall(eng) {
    const { g, w } = this, s = this.song, y0 = this.sh, y1 = this.ky, H = y1 - y0;
    g.save();
    g.beginPath(); g.rect(0, y0, w, H); g.clip();
    g.fillStyle = C.lane; g.fillRect(0, y0, w, H);
    g.fillStyle = C.lane2;
    for (const [m, k] of this.keys) if (!k.black && [0, 5].includes(m % 12)) { const e = m % 12 ? 4 : 3; g.fillRect(k.x, y0, 1, H); if (m % 12 === 0) g.fillRect(k.x, y0, k.w * e, H); }
    const Y = (t) => y1 - (t - eng.pos) * this.pps, tMax = eng.pos + H / this.pps;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    for (const m of s.measures) { if (m.t < eng.pos - 0.1) continue; if (m.t > tMax) break; g.fillStyle = C.grid; g.fillRect(0, Y(m.t), w, 1); g.fillStyle = C.soft; g.font = '600 12px Figtree, sans-serif'; g.fillText(m.i + 1, 6, Y(m.t) - 5); }
    g.textAlign = 'center';
    for (const pass of [false, true]) for (const n of s.notes) {
      if (n.t > tMax) break;
      const k = this.keys.get(n.midi);
      if (n.end < eng.pos - 0.05 || !k || !!k.black !== pass) continue;
      const st = eng.state.get(n.id), on = this.active(eng, n);
      g.globalAlpha = on ? 1 : 0.3;
      g.fillStyle = st === 'hit' ? C.hit : st === 'miss' ? C.miss : k.black ? C[n.hand + 'b'] : C[n.hand];
      const b = Y(n.t), t = Math.min(Y(n.end), b - 10), x = k.x + (k.black ? 0 : k.w * 0.08), bw = k.black ? k.w : k.w * 0.84;
      g.beginPath(); g.roundRect(x, t + 1, bw, b - t - 2, Math.min(9, bw / 3)); g.fill();
      if (this.names && bw > 15 && b - t > 15) { g.fillStyle = '#fff'; g.font = `700 ${Math.min(16, bw * 0.5)}px Figtree, sans-serif`; g.fillText(nameFr(n), x + bw / 2, b - 6); }
    }
    g.globalAlpha = 1;
    g.restore();
  }

  drawKeys(eng) {
    const { g, w, kh, ky } = this, wait = new Map();
    g.fillStyle = C.ink; g.fillRect(0, ky - 4, w, 4);
    if (eng.opt.mode === 'learn') { const s = eng.steps?.[eng.stepIdx]; if (s) for (const n of s.notes) if (!eng.playing || eng.need.has(n.midi)) wait.set(n.midi, n); }
    const sounding = new Map();
    if (eng.playing && eng.opt.mode !== 'learn') for (const n of eng.sound) { if (n.t > eng.pos) break; if (n.end > eng.pos) sounding.set(n.midi, n); }
    const col = (m, black) => {
      const p = eng.pressed.get(m);
      if (p) return p.kind === 'wrong' ? C.wrong : p.kind === 'hit' ? C.hit : '#cdbfd3';
      const n = wait.get(m) || sounding.get(m);
      return n ? (black ? C[n.hand + 'b'] : C[n.hand]) : null;
    };
    const fs = Math.max(9, Math.min(17, this.kw * 0.42));
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (const [m, k] of this.keys) {
      if (k.black) continue;
      const c = col(m, false);
      g.fillStyle = c || '#ffffff'; g.fillRect(k.x, ky, k.w, kh);
      g.fillStyle = c ? '#0003' : '#e6dde8'; g.fillRect(k.x, ky + kh - 5, k.w, 5);
      g.fillStyle = '#cbbfd0'; g.fillRect(k.x + k.w - 0.5, ky, 1, kh);
      if (this.names && (this.kw >= 20 || m % 12 === 0)) { g.fillStyle = c ? '#fff' : '#8a7893'; g.font = `${c ? 800 : 500} ${fs}px Figtree, sans-serif`; g.fillText(nameFr(spell(m)), k.x + k.w / 2, ky + kh - 11); }
    }
    for (const [m, k] of this.keys) {
      if (!k.black) continue;
      const c = col(m, true), bh = kh * 0.62;
      g.fillStyle = '#1c0b27'; g.beginPath(); g.roundRect(k.x, ky, k.w, bh, [0, 0, 3, 3]); g.fill();
      g.fillStyle = c || '#3a2149'; g.beginPath(); g.roundRect(k.x + 1.5, ky, k.w - 3, bh - (c ? 2 : 6), [0, 0, 3, 3]); g.fill();
    }
    // nom des touches à jouer, dans une étiquette lisible
    if (this.names) for (const [m, n] of wait) {
      const k = this.keys.get(m);
      if (!k || (!k.black && this.kw >= 20)) continue;
      if (k.w >= 30) { g.fillStyle = '#fff'; g.font = '800 16px Figtree, sans-serif'; g.fillText(nameFr(n), k.x + k.w / 2, ky + kh * 0.62 - 14); continue; }
      const t = nameFr(n), y = ky - (k.black ? 30 : 54);
      g.font = '800 14px Figtree, sans-serif';
      const tw = g.measureText(t).width + 12, x = Math.max(2, Math.min(w - tw - 2, k.x + k.w / 2 - tw / 2));
      g.fillStyle = C[n.hand]; g.beginPath(); g.roundRect(x, y, tw, 21, 6); g.fill();
      g.fillStyle = '#fff'; g.fillText(t, x + tw / 2, y + 15.5);
    }
  }

  keyAt(x, y) {
    if (y < this.ky || !this.kh) return null;
    const hit = (b) => { for (const [m, k] of this.keys) if (!!k.black === b && x >= k.x && x < k.x + k.w) return m; return null; };
    return (y < this.ky + this.kh * 0.62 ? hit(true) : null) ?? hit(false);
  }
}

function keyAlter(step, f) {
  const o = 'FCGDAEB', i = o.indexOf(step);
  return f > 0 ? (i < f ? 1 : 0) : 6 - i < -f ? -1 : 0;
}
