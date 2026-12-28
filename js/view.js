// Dessin sur canvas : portée défilante, notes qui tombent, clavier.
import { beatUnit, nameFr, spell } from './song.js';
import { backdrop } from './cover.js';

export const C = {
  paper: '#ffffff', ink: '#17131a', rule: '#b3adb5', lane: '#e4dfe3', night: '#121014', soft: '#716a75',
  R: '#ff6f8b', Rb: '#ee4468', Rs: '#d42a50', L: '#5cb3ff', Lb: '#3a90f5', Ls: '#1f5fd0', hit: '#4be3a0', hitS: '#1b8f57', miss: '#a79bad', wrong: '#ffa02e',
};
const BLACK = [1, 3, 6, 8, 10], isBlack = (m) => BLACK.includes(m % 12);
// rang d'une touche parmi les blanches (une noire prend le rang de la blanche à sa gauche)
const white = (m) => Math.floor(m / 12) * 7 + [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][m % 12];
const G = { g: '\uE050', f: '\uE062', flat: '\uE260', nat: '\uE261', sharp: '\uE262', dsharp: '\uE263', dflat: '\uE264', whole: '\uE0A2', half: '\uE0A3', black: '\uE0A4', dot: '\uE1E7', up8: '\uE240', dn8: '\uE241', up16: '\uE242', dn16: '\uE243' };
const VALUES = [[4, 'whole'], [3, 'half', 1], [2, 'half'], [1.5, 'black', 1], [1, 'black'], [0.75, 'black', 1, 1], [0.5, 'black', 0, 1], [0.375, 'black', 1, 2], [0.25, 'black', 0, 2], [0.125, 'black', 0, 3]];
const SHARPS = { t: [38, 35, 39, 36, 33, 37, 34], b: [24, 21, 25, 22, 19, 23, 20] };
const FLATS = { t: [34, 37, 33, 36, 32, 35, 31], b: [20, 23, 19, 22, 18, 21, 17] };

export class View {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.mode = 'both'; this.names = true; this.fingers = false; this.halos = new Map(); this.sparks = []; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; }

  setScene(img) { if (img !== this.img) { this.img = img; this.night = null; } this.sparks = []; }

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
  // pareil, mais le clavier glisse et zoome en douceur
  glide(notes) { if (notes.length && this.w) { this.focus = notes; this.aim(); } }

  // étendue visée, en touches blanches, arrondie à des repères pratiques
  aim() {
    let lo = Infinity, hi = 0;
    for (const n of this.focus || this.song.notes) { lo = Math.min(lo, n.midi); hi = Math.max(hi, n.midi); }
    lo -= 1; hi += 1;
    while (hi - lo < 16) { if (lo > 24) lo--; hi++; }
    while (isBlack(lo) || ![0, 5].includes(lo % 12)) lo--;
    while (isBlack(hi) || ![4, 11].includes(hi % 12)) hi++;
    this.goal = [white(Math.max(21, lo)), white(Math.min(108, hi)) + 1];
  }

  placeKeys() {
    const [a, b] = this.cam, kw = this.kw = this.w / (b - a);
    this.keys = new Map();
    for (let m = 21; m <= 108; m++) {
      const x = (white(m) - a) * kw;
      if (x > this.w || x + 2 * kw < 0) continue;
      if (isBlack(m)) this.keys.set(m, { x: x + kw + ({ 1: -0.1, 3: 0.1, 6: -0.12, 8: 0, 10: 0.12 }[m % 12] - 0.31) * kw, w: kw * 0.62, black: true });
      else this.keys.set(m, { x, w: kw });
    }
  }

  layout() {
    if (!this.song || !this.w) return;
    const { w, h } = this;
    this.aim();
    this.cam = [...this.goal];
    this.placeKeys();
    // hauteur stable, même quand le clavier zoome
    const per = w / Math.min(24, this.goal[1] - this.goal[0]);
    this.kh = this.bare || (this.mode === 'sheet' && h < 380) ? 0 : Math.max(64, Math.min(h * 0.26, per * 5.4, 230));
    this.ky = h - this.kh;
    this.sh = this.mode === 'keys' ? 0 : this.mode === 'sheet' ? this.ky - 6 : Math.round((h - this.kh) * (h < 420 ? 0.52 : 0.42));

    // portée : l'espace vertical dépend de la tessiture réelle
    const e = this.ext, top = Math.max(3, e.tTop), gap = Math.max(5.5, e.tBot + e.bTop + 1.5), bot = Math.max(2.5, e.bBot);
    const total = top + 4 + gap + 4 + bot;
    this.sp = Math.max(4, Math.min(13, this.sh / total));
    const extra = (this.sh - total * this.sp) / 2;
    this.yN = Math.max(15, extra + this.sp * 0.9);          // numéros de mesure
    this.yT = Math.max(0, extra) + (top + 4) * this.sp;       // ligne du bas de la portée du haut
    this.yB = this.yT + (gap + 4) * this.sp;
    this.ppb = Math.max(this.sp * 5, Math.min(this.sp * 2.1 / this.dense, this.sp * 15));
    this.cursor = Math.max(8 + this.sp * 12, w * 0.24);
    if (this.bare) { // aperçu fixe : tout le passage dans la largeur, si possible
      const n = this.song.measures.filter((m) => m.beat >= this.bare[0] - 0.01 && m.beat < this.bare[1] - 0.01).length, f = Math.abs(this.song.measures[this.song.measureAt(this.bare[0] + 0.01)].fifths);
      this.cursor = this.sp * (8.2 + f * 0.95) + 8;
      this.ppb = Math.max(this.sp * 1.9, Math.min(this.sp * 9, (w - this.cursor - n * this.sp * 1.7 - this.sp) / (this.bare[1] - this.bare[0])));
    }
    const fast = this.dense * 60 / this.song.bpm;
    this.pps = Math.max(90, Math.min(320, Math.max((this.ky - this.sh) / 2.8, Math.min(26 / fast, (this.ky - this.sh) / 1.3))));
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
    const s = this.song, L = s.notes.filter((n) => (n.staff || n.hand) === 'L').map((n) => n.midi).sort((a, b) => a - b);
    this.lowClef = L.length && L[L.length >> 1] > 62 ? 't' : 'b';
    this.chords = [];
    this.ext = { tTop: 0, tBot: 0, bTop: 0, bBot: 0 };
    const gaps = [];
    // une voix par main et par portée : une main qui croise garde ses propres hampes
    for (const [staff, hand] of ['RR', 'RL', 'LL', 'LR']) {
      const ref = staff === 'R' || this.lowClef === 't' ? 30 : 18, list = [];
      for (const n of s.notes) {
        if (n.hand !== hand || (n.staff || n.hand) !== staff) continue;
        const c = list[list.length - 1];
        if (c && n.beat - c.beat < 0.04) c.notes.push(n); else list.push({ beat: n.beat, m: n.m, hand, staff, notes: [n] });
        const up = (n.d - ref) / 2 - 4, down = (ref - n.d) / 2;
        const [a, b] = staff === 'R' ? ['tTop', 'tBot'] : ['bTop', 'bBot'];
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
      if (staff !== hand) for (const c of list) { c.up = c.notes[0].d >= ref + 4 ? true : c.up; }
      // l'indication n'est écrite qu'au début d'un croisement
      if (staff !== hand) list.forEach((c, i) => { c.first = !i || c.m - list[i - 1].m > 2; });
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
    g.fillStyle = C.night; g.fillRect(0, 0, this.w, this.h);
    if (this.mode !== 'sheet') this.drawFall(eng);
    if (this.mode !== 'keys') this.drawSheet(eng);
    if (this.kh) this.drawKeys(eng);
    if (eng.counting) {
      const s = this.song, m = s.measures[s.measureAt(s.toBeat(eng.from))], len = eng.mlen(m), u = len / eng.count;
      const n = Math.min(eng.count, Math.max(1, Math.floor((eng.pos - (eng.from - len)) / u) + 1));
      g.font = '700 92px Gabarito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const y = this.mode === 'sheet' ? this.sh / 2 : (this.sh + this.ky) / 2;
      g.fillStyle = '#fbf7ef'; g.beginPath(); g.arc(this.w / 2, y, 70, 0, 7); g.fill();
      g.fillStyle = C.ink; g.fillText(n, this.w / 2, y + 6);
    }
  }

  active(eng, n) { return (eng.opt.hands === 'both' || n.hand === eng.opt.hands) && n.t >= eng.startT - 0.02 && n.t < eng.endT - 0.02; }

  drawSheet(eng) {
    const { g, w, sp, song: s } = this, beat = s.toBeat(eng.pos), off = this.cursor - this.headX(beat), X = (b, i) => off + this.noteX(b, i);
    const line = (y0, y1, x) => { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); };
    const text = (t, x, y, k = 4) => { g.font = `${sp * k}px Bravura`; g.fillText(t, x, y); };
    g.save();
    g.beginPath(); if (this.bare) g.rect(0, 0, w, this.h); else g.roundRect(8, 0, w - 16, this.sh, 18); g.clip();
    // hors de l'extrait travaillé, le papier est gris
    const lp = eng.opt.loop, rg = eng.opt.range || (lp && [s.measures[lp[0]].beat, s.measures[lp[1]].beat + s.measures[lp[1]].len]);
    g.fillStyle = rg ? C.lane : C.paper; g.fillRect(0, 0, w, this.bare ? this.h : this.sh);
    if (rg) { const end = s.measures[s.measureAt(rg[1] - 0.12)], full = rg[1] >= end.beat + end.len - 0.01, a = X(rg[0]), b = full ? off + this.mx[end.i + 1] - sp * 1.3 : X(rg[1]) + (rg[1] - Math.floor(rg[1]) < 0.1 ? sp * 1.6 : -sp * 0.6); g.fillStyle = C.paper; g.fillRect(a - sp * 1.3, 0, b - a + sp * 1.3, this.bare ? this.h : this.sh); }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.strokeStyle = C.rule; g.lineWidth = Math.max(0.8, sp * 0.09);
    for (const y of [this.yT, this.yB]) for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, y - i * sp); g.lineTo(w, y - i * sp); g.stroke(); }

    const m0 = Math.max(0, this.mx.findIndex((v) => v + off > 0) - 1), sigW = (f) => (3.6 + Math.abs(f) * 0.95) * sp;
    const cur = s.measures[s.measureAt(beat)];
    const pad = 8 + sp * 0.3, headW = pad + sigW(cur.fifths) + sp * 1.6;
    for (let i = m0; i < s.measures.length; i++) {
      const m = s.measures[i], x = X(m.beat, i) - sp * 1.3;
      if (x > w) break;
      g.strokeStyle = C.ink; g.lineWidth = 1;
      line(this.yT - 4 * sp, this.yB, x);
      g.fillStyle = C.soft; g.font = `600 ${Math.max(12, sp * 1.3)}px Figtree, sans-serif`;
      g.fillText(i + 1, x + 4, this.yN);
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
      const y0 = c.staff === 'R' ? this.yT : this.yB, Y = (d) => y0 - (d - c.ref) * sp / 2;
      const on = this.active(eng, c.notes[0]);
      g.globalAlpha = on ? 1 : 0.28;
      // durée tenue
      for (const n of c.notes) {
        const st = eng.state.get(n.id);
        n.col = st === 'hit' ? C.hitS : st === 'miss' ? C.miss : c.hand === 'R' ? C.Rs : C.Ls;
        if (n.dur > 0.4) { g.globalAlpha *= 0.22; g.fillStyle = n.col; g.fillRect(x + sp * 0.6, Y(n.d) - sp * 0.22, Math.max(0, n.dur * this.ppb - sp), sp * 0.44); g.globalAlpha = on ? 1 : 0.28; }
        if (expected && expected.notes.includes(n) && st !== 'hit') { g.fillStyle = '#ffe07a'; g.beginPath(); g.arc(x + sp * 0.6, Y(n.d), sp * 1.15, 0, 7); g.fill(); }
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
      if (c.first) { g.save(); g.textAlign = 'left'; g.fillStyle = c.hand === 'L' ? C.Ls : C.Rs; g.font = 'italic 700 14px Figtree, sans-serif'; g.fillText(c.hand === 'L' ? 'm.g.' : 'm.d.', x + sp * 1.7, this.yN); g.restore(); }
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
      text(k === 't' ? G.g : G.f, pad + sp * 0.6, y - (k === 't' ? 1 : 3) * sp);
      const f = cur.fifths, tab = (f > 0 ? SHARPS : FLATS)[k], ref = k === 't' ? 30 : 18;
      for (let i = 0; i < Math.abs(f); i++) text(f > 0 ? G.sharp : G.flat, pad + sp * (3.7 + i * 0.95), y - (tab[i] - ref) * sp / 2);
    });
    // curseur
    if (this.bare) { g.restore(); return; }
    g.fillStyle = C.ink; g.globalAlpha = 0.8; g.fillRect(this.cursor + sp * 0.6 - 1, 0, 2, this.sh); g.globalAlpha = 1;
    g.restore();
  }

  // touches qui sonnent en ce moment : touche -> couleur
  lights(eng) {
    const lit = new Map();
    if (eng.playing && eng.opt.mode !== 'learn') for (const n of eng.sound) { if (n.t > eng.pos) break; if (Math.max(n.end, n.t + 0.12) > eng.pos) lit.set(n.midi, { id: n.id, c: C[n.hand] }); }
    for (const [m, p] of eng.pressed) if (p.kind === 'hit' || p.kind === 'wrong') lit.set(m, { id: p, c: p.kind === 'hit' ? C.hit : C.wrong, wrong: p.kind === 'wrong' });
    return lit;
  }

  // halo rond, préparé une fois par couleur : bien plus léger qu'un flou
  halo(c) {
    if (!this.halos.has(c)) {
      const cv = document.createElement('canvas'), g = cv.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      cv.width = cv.height = 128;
      r.addColorStop(0, '#ffffff'); r.addColorStop(0.16, c); r.addColorStop(0.45, c + '55'); r.addColorStop(1, c + '00');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
      this.halos.set(c, cv);
    }
    return this.halos.get(c);
  }

  drawFall(eng) {
    const { g, w } = this, s = this.song, y0 = Math.max(0, this.sh - 24), y1 = this.ky, H = y1 - y0;
    const now = performance.now(), dt = Math.min(0.05, (now - (this.tick || now)) / 1000);
    this.tick = now;
    if (Math.abs(this.cam[0] - this.goal[0]) + Math.abs(this.cam[1] - this.goal[1]) > 0.01) {
      const e = this.calm ? 1 : 1 - Math.exp(-dt * 3.2);
      this.cam = this.cam.map((v, i) => v + (this.goal[i] - v) * e);
      this.placeKeys();
    }
    g.save();
    g.beginPath(); g.rect(0, y0, w, H); g.clip();
    const size = `${w}x${H}`;
    if ((!this.night || this.nightSize !== size) && this.img) { this.night = backdrop(w, H, this.dpr, this.img); this.nightSize = size; }
    if (this.night) g.drawImage(this.night, 0, y0, w, H); else { g.fillStyle = C.night; g.fillRect(0, y0, w, H); }
    g.fillStyle = '#ffffff12';
    for (const [m, k] of this.keys) if (!k.black && [0, 5].includes(m % 12)) g.fillRect(k.x, y0, 1, H);
    const Y = (t) => y1 - (t - eng.pos) * this.pps, tMax = eng.pos + H / this.pps;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = '600 12px Figtree, sans-serif';
    for (const m of s.measures) { if (m.t < eng.pos - 0.1) continue; if (m.t > tMax) break; g.fillStyle = '#ffffff26'; g.fillRect(0, Y(m.t), w, 1); g.fillStyle = '#cfc8d1'; g.fillText(m.i + 1, 6, Y(m.t) - 5); }

    // colonnes de lumière au-dessus des touches qui sonnent
    const lit = this.lights(eng);
    for (const [m, l] of lit) {
      const k = this.keys.get(m);
      if (!k) continue;
      const b = g.createLinearGradient(0, y1, 0, y1 - H * 0.62);
      b.addColorStop(0, l.c + '66'); b.addColorStop(1, l.c + '00');
      g.fillStyle = b; g.fillRect(k.x, y1 - H * 0.62, k.w, H * 0.62);
    }

    g.textAlign = 'center';
    for (const pass of [false, true]) for (const n of s.notes) {
      if (n.t > tMax) break;
      const k = this.keys.get(n.midi);
      if (n.end < eng.pos - 0.05 || !k || !!k.black !== pass) continue;
      const st = eng.state.get(n.id), on = this.active(eng, n), now2 = eng.playing && n.t <= eng.pos && st !== 'miss' && eng.opt.mode !== 'learn';
      const c = st === 'hit' ? C.hit : st === 'miss' ? C.miss : k.black ? C[n.hand + 'b'] : C[n.hand];
      const b = Y(n.t), t = Math.min(Y(n.end) + 3, b - 12), x = k.x + (k.black ? 0 : k.w * 0.07), bw = k.black ? k.w : k.w * 0.86, r = Math.min(10, bw / 2.4);
      if (on && st !== 'miss') for (const [e, a] of [[7, 0.1], [3, 0.2]]) { g.globalAlpha = now2 ? a * 2 : a; g.fillStyle = c; g.beginPath(); g.roundRect(x - e, t - e, bw + 2 * e, b - t + 2 * e, r + e); g.fill(); }
      g.globalAlpha = on ? 1 : 0.28;
      g.fillStyle = c; g.beginPath(); g.roundRect(x, t, bw, b - t, r); g.fill();
      if (on) {
        // reflet : la note paraît éclairée de l'intérieur
        const v = g.createLinearGradient(x, 0, x + bw, 0);
        v.addColorStop(0, '#ffffff66'); v.addColorStop(0.35, '#ffffff1a'); v.addColorStop(1, '#00000022');
        g.fillStyle = v; g.fill();
        if (now2) { g.globalAlpha = 0.35; g.fillStyle = '#fff'; g.fill(); g.globalAlpha = 1; }
      }
      if (this.names && bw > 15 && b - t > 17) { g.fillStyle = C.night; g.font = `800 ${Math.min(17, bw * 0.52)}px Figtree, sans-serif`; g.fillText(nameFr(n), x + bw / 2, b - 7); }
      // doigté : au-dessus du nom, ou à côté quand la note est trop courte
      if (this.fingers && on && n.f && bw > 9 && eng.opt.mode !== 'listen' && st !== 'miss') {
        const tall = this.names && bw > 15 ? 25 : 6, fz = Math.min(16, Math.max(12, bw * 0.6)), inside = b - t > tall + 11 && bw > 11;
        g.font = `700 ${fz}px Figtree, sans-serif`;
        if (inside) { g.fillStyle = C.night; g.globalAlpha = 0.72; g.fillText(n.f, x + bw / 2, b - tall); } else { g.fillStyle = '#fff'; g.fillText(n.f, x + bw + fz * 0.55, (b + t) / 2 + fz * 0.36); }
        g.globalAlpha = 1;
      }
    }
    g.globalAlpha = 1;
    this.drawSparks(lit, dt, y1);
    g.restore();
    this.lit = lit;
  }

  drawSparks(lit, dt, y1) {
    const { g } = this;
    g.globalCompositeOperation = 'lighter';
    for (const [m, l] of lit) {
      const k = this.keys.get(m);
      if (!k) continue;
      const cx = k.x + k.w / 2, fresh = this.lit?.get(m)?.id !== l.id, z = Math.max(34, Math.min(120, k.w * 3));
      g.globalAlpha = 0.85; g.drawImage(this.halo(l.c), cx - z / 2, y1 - z / 2, z, z);
      if (this.calm || l.wrong) continue;
      const add = fresh ? 9 : Math.random() < dt * 22 ? 1 : 0;
      for (let i = 0; i < add && this.sparks.length < 170; i++) this.sparks.push({ x: cx + (Math.random() - 0.5) * k.w * 0.8, y: y1 - 3, vx: (Math.random() - 0.5) * 70, vy: -50 - Math.random() * 150, a: 1, k: 0.9 + Math.random() * 0.9, r: 1.4 + Math.random() * 2.2, c: l.c });
    }
    this.sparks = this.sparks.filter((p) => {
      p.a -= dt * p.k; p.vy += 90 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.a <= 0) return false;
      const z = p.r * 5;
      g.globalAlpha = p.a; g.drawImage(this.halo(p.c), p.x - z / 2, p.y - z / 2, z, z);
      return true;
    });
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  drawKeys(eng) {
    const { g, w, kh, ky } = this, wait = new Map();
    if (eng.opt.mode === 'learn') { const s = eng.steps?.[eng.stepIdx]; if (s) for (const n of s.notes) if (!eng.playing || eng.need.has(n.midi)) wait.set(n.midi, n); }
    const lit = this.mode === 'sheet' ? this.lights(eng) : this.lit || new Map();
    const col = (m, black) => {
      const l = lit.get(m), n = wait.get(m);
      if (l) return l.c;
      if (eng.pressed.has(m)) return '#c9c2b8';
      return n ? (black ? C[n.hand + 'b'] : C[n.hand]) : null;
    };
    const fs = Math.max(9, Math.min(17, this.kw * 0.42)), ivory = g.createLinearGradient(0, ky, 0, ky + kh);
    ivory.addColorStop(0, '#d8d3cc'); ivory.addColorStop(0.14, '#f8f4ed'); ivory.addColorStop(1, '#fffdf8');
    g.fillStyle = C.night; g.fillRect(0, ky, w, kh);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (const [m, k] of this.keys) {
      if (k.black) continue;
      const c = col(m, false), d = c ? 0 : 5;
      g.beginPath(); g.roundRect(k.x + 0.75, ky, k.w - 1.5, kh - 1, [0, 0, 5, 5]); g.fillStyle = '#aba49b'; g.fill();
      g.beginPath(); g.roundRect(k.x + 0.75, ky, k.w - 1.5, kh - 1 - d, [0, 0, 5, 5]); g.fillStyle = c || ivory; g.fill();
      if (this.names && (this.kw >= 20 || m % 12 === 0)) { g.fillStyle = c ? C.night : '#6d665f'; g.font = `${c ? 800 : 500} ${fs}px Figtree, sans-serif`; g.fillText(nameFr(spell(m)), k.x + k.w / 2, ky + kh - 13); }
    }
    for (const [m, k] of this.keys) {
      if (!k.black) continue;
      const c = col(m, true), bh = kh * 0.62;
      g.fillStyle = '#050405'; g.beginPath(); g.roundRect(k.x, ky, k.w, bh, [0, 0, 4, 4]); g.fill();
      g.fillStyle = c || '#2b282d'; g.beginPath(); g.roundRect(k.x + 1.5, ky, k.w - 3, bh - (c ? 2 : 7), [0, 0, 4, 4]); g.fill();
    }
    // liseré lumineux entre les notes et le clavier
    g.fillStyle = '#fbf7ef'; g.fillRect(0, ky - 2, w, 2);
    // nom des touches à jouer, dans une étiquette lisible
    if (this.fingers) for (const [m, n] of wait) {
      const k = this.keys.get(m);
      if (!k || !n.f || this.kw < 15) continue;
      const r = Math.min(14, k.w * 0.4), cy = ky + (k.black ? kh * 0.62 - r - (k.w >= 30 && this.names ? 34 : 8) : kh - 34 - r);
      g.fillStyle = C.night; g.beginPath(); g.arc(k.x + k.w / 2, cy, r, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = `800 ${r * 1.3}px Figtree, sans-serif`; g.textBaseline = 'middle'; g.fillText(n.f, k.x + k.w / 2, cy + 1); g.textBaseline = 'alphabetic';
    }
    if (this.names) for (const [m, n] of wait) {
      const k = this.keys.get(m);
      if (!k || (!k.black && this.kw >= 20)) continue;
      if (k.w >= 30) { g.fillStyle = C.night; g.font = '800 16px Figtree, sans-serif'; g.fillText(nameFr(n), k.x + k.w / 2, ky + kh * 0.62 - 14); continue; }
      const t = nameFr(n), y = ky - (k.black ? 30 : 54);
      g.font = '800 14px Figtree, sans-serif';
      const tw = g.measureText(t).width + 12, x = Math.max(2, Math.min(w - tw - 2, k.x + k.w / 2 - tw / 2));
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x, y, tw, 21, 6); g.fill();
      g.fillStyle = C.night; g.fillText(t, x + tw / 2, y + 15.5);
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
