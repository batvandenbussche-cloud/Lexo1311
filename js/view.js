// Dessin sur canvas : portée défilante, notes qui tombent, clavier.
import { beatUnit, nameFr, spell } from './song.js';
import { backdrop } from './cover.js';

export const C = {
  paper: '#ffffff', ink: '#17131a', wait: '#8b8490', rule: '#b3adb5', lane: '#e4dfe3', night: '#121014', soft: '#716a75',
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
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.mode = 'both'; this.veil = 0; this.names = true; this.fingers = false; this.labels = false; this.hands = 'both'; this.halos = new Map(); this.sparks = []; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; }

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

  // sans aide, plus de notes qui tombent : la partition seule, et le clavier pour montrer une note si l'on bloque
  get look() { return this.veil >= 2 ? 'sheet' : this.mode; }
  // ne montre que les touches utiles au passage travaillé : elles sont plus grandes
  setFocus(notes) { this.focus = notes?.length ? notes : null; this.layout(); }
  // change d'extrait en faisant glisser le clavier
  frame(notes, hands) { const old = this.cam; this.hands = hands; this.setFocus(notes); if (old && this.w && this.look !== 'sheet') { this.cam = old; this.placeKeys(); } }
  // en travail : une étiquette « nom + doigt » par note à jouer
  // les étiquettes grandissent avec les touches
  get big() { return Math.max(1, Math.min(1.7, this.kw / 32)); }
  get tags() { return this.labels && (this.names || this.fingers); }
  // pareil, mais le clavier glisse et zoome en douceur
  glide(notes) { if (notes.length && this.w) { this.focus = notes; this.aim(); } }

  // écart entre deux notes qui se suivent vite, dans ce qu'on travaille
  tight(times) { const g = []; times.forEach((t, i) => { const d = t - times[i - 1]; if (i && d > 0.03) g.push(d); }); g.sort((a, b) => a - b); return g[Math.floor(g.length * 0.15)] || 1; }

  // hauteur d'un instant au-dessus du clavier. En « attends-moi », chaque note a la même place, même si elles vont vite :
  // le nom et le doigt restent lisibles, et les prochaines notes sont toujours visibles.
  scale(eng, H) {
    const st = eng.steps || [], rate = eng.opt.rate || 1, row = this.tags ? Math.round(9 + 19 * this.big) : 26, tap = this.taps(eng);
    if (this.sc?.st !== st || this.sc.H !== H || this.sc.row !== row || this.sc.rate !== rate || this.sc.mode !== eng.opt.mode || this.sc.tap !== tap) {
      const fast = this.tight(st.map((s) => s.t)), base = H / 2.8;
      this.sc = { st, H, row, rate, mode: eng.opt.mode, tap, knots: null };
      // le rythme à taper : une note deux fois plus longue prend deux fois plus de place
      if (tap) this.pps = Math.max(H / 4, Math.min(H / 1.1, 24 / fast));
      else if (this.tags && eng.opt.mode === 'learn' && st.length) {
        let y = 0;
        this.sc.knots = st.map((s, i) => { if (i) y += Math.max(row * (this.tags && st[i - 1].notes.length > 3 && this.kw < 30 ? 1.75 : 1), Math.min(row * 2.4, (s.t - st[i - 1].t) * base)); return [s.t, y]; });
        this.pps = base;
      } else this.pps = Math.max(90, Math.min(this.tags ? Math.max(base, H / (1.4 * rate)) : 320, Math.max(base, Math.min(row / fast, H / (this.tags ? 1.4 * rate : 1.3)))));
    }
    return this.sc.knots;
  }
  height(t, k = this.sc?.knots) {
    if (!k) return t * this.pps;
    if (t <= k[0][0]) return (t - k[0][0]) * this.pps;
    let lo = 0, hi = k.length - 1;
    if (t >= k[hi][0]) return k[hi][1] + (t - k[hi][0]) * this.pps;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (k[m][0] <= t) lo = m; else hi = m; }
    return k[lo][1] + (t - k[lo][0]) / (k[hi][0] - k[lo][0]) * (k[hi][1] - k[lo][1]);
  }
  // l'inverse : à quel instant correspond une hauteur
  timeAt(y, k = this.sc?.knots) {
    if (!k) return y / this.pps;
    if (y <= 0) return k[0][0] + y / this.pps;
    const n = k.length - 1;
    if (y >= k[n][1]) return k[n][0] + (y - k[n][1]) / this.pps;
    const i = k.findIndex((q) => q[1] > y);
    return k[i - 1][0] + (y - k[i - 1][1]) / (k[i][1] - k[i - 1][1]) * (k[i][0] - k[i - 1][0]);
  }
  taps(eng) { return eng.opt.mode === 'learn' && (eng.opt.tap ?? null) !== null; }
  slide(pos, dy) { return this.timeAt(this.height(pos) + dy); }

  // étendue visée, en touches blanches : de quoi reconnaître l’endroit du piano, et pas seulement les touches à jouer
  aim() {
    let lo = Infinity, hi = 0;
    for (const n of this.focus || this.song.notes) { lo = Math.min(lo, n.midi); hi = Math.max(hi, n.midi); }
    this.goal = this.span(lo, hi);
  }
  span(lo, hi) {
    const first = white(21), last = white(108) + 1, w = this.w, a = white(lo), b = white(hi) + 1;
    // si l’on joue sur l’écran, les touches restent larges pour les doigts
    const min = this.near?.() ? (w < 600 ? 10 : w < 900 ? 15 : 22) : w < 600 ? 15 : w < 900 ? 22 : w < 1300 ? 29 : 36;
    const n = Math.min(last - first, Math.max(min, b - a + 2)), fit = (x) => Math.max(first, Math.min(last - n, x)), mid = fit(Math.round((a + b - n) / 2));
    // le clavier commence par un Do quand c’est possible : on s’y retrouve tout de suite
    const c = white(24), near = [Math.floor, Math.ceil].map((f) => fit(c + 7 * f((mid - c) / 7))).filter((x) => x <= a && x + n >= b).sort((x, y) => Math.abs(x - mid) - Math.abs(y - mid));
    const x = near.length ? near[0] : mid;
    return [x, x + n];
  }
  // le clavier suit la musique : il ne bouge que si les prochaines notes sortent du cadre, ou s'il peut nettement s'agrandir
  follow(notes) {
    if (!notes.length || !this.w) return;
    const m = notes.map((n) => n.midi), g = this.span(Math.min(...m), Math.max(...m)), [a, b] = this.goal;
    if (white(Math.min(...m)) >= a && white(Math.max(...m)) < b && g[1] - g[0] > (b - a) * 0.72) return;
    this.focus = notes; this.goal = g;
  }

  // et il y va en glissant, même quand seule la partition est affichée : la touche qui aide doit toujours être à l'écran
  pan() {
    const now = performance.now(), dt = Math.min(0.05, (now - (this.panned || now)) / 1000);
    this.panned = now;
    if (Math.abs(this.cam[0] - this.goal[0]) + Math.abs(this.cam[1] - this.goal[1]) <= 0.01) return;
    const e = this.calm ? 1 : 1 - Math.exp(-dt * 3.2);
    this.cam = this.cam.map((v, i) => v + (this.goal[i] - v) * e);
    this.placeKeys();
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
    this.kh = this.bare || (this.look === 'sheet' && h < 380 && !this.veil) ? 0 : Math.max(64, Math.min(h * 0.26, per * 5.4, 230));
    // sous les touches, le piano entier en tout petit : on voit où l’on est
    this.mh = this.kh && h >= 330 ? 22 : 0;
    this.ky = h - this.kh - this.mh;
    this.sh = this.look === 'keys' ? 0 : this.look === 'sheet' ? this.ky - 6 : Math.round(this.ky * (h < 420 ? 0.5 : this.tags && h < 700 ? 0.42 : 0.34));

    // portée : l'espace vertical dépend de la tessiture réelle
    const e = this.ext, top = Math.max(3, e.tTop), gap = Math.max(5.5, e.tBot + e.bTop + 1.5), bot = Math.max(2.5, e.bBot);
    const total = top + 4 + gap + 4 + bot;
    // lignes « nom, doigt » : au-dessus pour la main droite, en dessous pour la gauche
    let row = this.tags && !this.bare ? (this.names ? 15 : 0) + (this.fingers ? 16 : 0) + 3 : 0;
    if ((this.sh - row * (this.hands === 'both' ? 2 : 1) - 13) / total < 5) row = 0; // portée trop basse : les notes qui tombent portent déjà le texte
    const up = this.hands !== 'L' ? row + (row ? 13 : 0) : 0, dn = this.hands !== 'R' ? row : 0;
    this.sp = Math.max(4, Math.min(13, (this.sh - up - dn) / total));
    const extra = up + (this.sh - up - dn - total * this.sp) / 2;
    this.yN = up ? 13 : Math.max(15, extra + this.sp * 0.9);          // numéros de mesure
    this.rowR = up ? 13 + 15 : 0; this.rowL = dn ? this.sh - row + 11 : 0;
    this.yT = Math.max(0, extra) + (top + 4) * this.sp;       // ligne du bas de la portée du haut
    this.yB = this.yT + (gap + 4) * this.sp;
    this.ppb = Math.max(this.sp * 5, Math.min(this.sp * 2.1 / this.dense, this.sp * 15));
    if (row) this.ppb = Math.max(this.ppb, Math.min(170, (this.names ? 33 : 18) / this.tight((this.focus || this.song.notes).filter((n) => this.hands === 'both' || n.hand === this.hands).map((n) => n.beat))));
    this.cursor = Math.max(8 + this.sp * 12, w * 0.24);
    if (this.bare) { // aperçu fixe : tout le passage dans la largeur, si possible
      const n = this.song.measures.filter((m) => m.beat >= this.bare[0] - 0.01 && m.beat < this.bare[1] - 0.01).length, f = Math.abs(this.song.measures[this.song.measureAt(this.bare[0] + 0.01)].fifths);
      this.cursor = this.sp * (8.2 + f * 0.95) + 8;
      this.ppb = Math.max(this.sp * 1.9, Math.min(this.sp * 9, (w - this.cursor - n * this.sp * 1.7 - this.sp) / (this.bare[1] - this.bare[0])));
    }
    this.sc = null;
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
    this.pan();
    if (this.look !== 'sheet') this.drawFall(eng);
    if (this.look !== 'keys') this.drawSheet(eng);
    if (this.kh) this.drawKeys(eng);
    if (eng.counting) {
      const s = this.song, m = s.measures[s.measureAt(s.toBeat(eng.from))], len = eng.mlen(m), u = len / eng.count;
      const n = Math.min(eng.count, Math.max(1, Math.floor((eng.pos - (eng.from - len)) / u) + 1));
      g.font = '700 92px Gabarito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const y = this.look === 'sheet' ? this.sh / 2 : (this.sh + this.ky) / 2;
      g.fillStyle = '#fbf7ef'; g.beginPath(); g.arc(this.w / 2, y, 70, 0, 7); g.fill();
      g.fillStyle = C.ink; g.fillText(n, this.w / 2, y + 6);
    }
  }

  active(eng, n) { return (eng.opt.hands === 'both' || n.hand === eng.opt.hands) && n.t >= eng.startT - 0.02 && n.t < eng.endT - 0.02 && (!eng.opt.only || eng.opt.only.has(n.id)); }
  // notes d'un accord écrites à l'écran. De mémoire, il ne reste que les repères, et ce qui vient d'être joué
  shown(eng, c) { return !(eng.opt.veil >= 3) || eng.opt.mode === 'listen' ? c.notes : c.notes.filter((n) => this.active(eng, n) && eng.sees(n)); }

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

    // la note à jouer est entourée, sauf quand l'aide s'efface
    const expected = eng.playing && eng.opt.mode === 'learn' && eng.lit !== false ? eng.steps[eng.stepIdx] : null, pale = !!eng.opt.only;
    for (const c of this.chords) {
      const x = X(c.beat, c.m);
      if (x > w + 60) break;
      if (x < -this.ppb * 4 - 60) continue;
      const ns = this.shown(eng, c);
      if (!ns.length) continue;
      const y0 = c.staff === 'R' ? this.yT : this.yB, Y = (d) => y0 - (d - c.ref) * sp / 2;
      const dim = (n) => (this.active(eng, n) ? 1 : pale ? 0.45 : 0.28), on = Math.max(...ns.map(dim));
      // durée tenue
      for (const n of ns) {
        const st = eng.state.get(n.id), a = dim(n);
        n.col = st === 'hit' ? C.hitS : st === 'miss' ? C.miss : pale && a < 1 ? C.wait : c.hand === 'R' ? C.Rs : C.Ls;
        if (n.dur > 0.4) { g.globalAlpha = a * 0.22; g.fillStyle = n.col; g.fillRect(x + sp * 0.6, Y(n.d) - sp * 0.22, Math.max(0, n.dur * this.ppb - sp), sp * 0.44); }
        if (expected && st !== 'hit' && expected.notes.includes(n)) { g.globalAlpha = 1; g.fillStyle = '#ffe07a'; g.beginPath(); g.arc(x + sp * 0.6, Y(n.d), sp * 1.15, 0, 7); g.fill(); }
      }
      g.globalAlpha = on;
      const lo = ns[0].d, hi = ns[ns.length - 1].d;
      g.strokeStyle = C.ink; g.lineWidth = Math.max(0.9, sp * 0.13);
      const ledger = (d) => { g.beginPath(); g.moveTo(x - sp * 0.4, Y(d)); g.lineTo(x + sp * 1.6, Y(d)); g.stroke(); };
      for (let d = c.ref - 2; d >= lo; d -= 2) ledger(d);
      for (let d = c.ref + 10; d <= hi; d += 2) ledger(d);
      if (c.head !== 'whole') {
        // les voisines de barre, si elles sont écrites. Seule de son groupe, une note reprend son crochet
        const bl = c.beam?.list, bi = bl ? bl.indexOf(c) : 0, seen = (k) => (k && this.shown(eng, k).length ? k : null), pv = bl && seen(bl[bi - 1]), nx = bl && seen(bl[bi + 1]), joined = !!(pv || nx);
        const tip = joined ? c.beam.tip : c.up ? Math.max(hi + 7, c.ref + 4) : Math.min(lo - 7, c.ref + 4);
        const sx = c.up ? x + sp * 1.12 : x + sp * 0.06;
        line(Y(c.up ? lo : hi), Y(tip), sx);
        if (c.flags && !joined) { g.fillStyle = C.ink; text(c.flags > 1 ? (c.up ? G.up16 : G.dn16) : c.up ? G.up8 : G.dn8, sx - sp * 0.06, Y(tip)); }
        if (joined) {
          // chaque note tire la barre jusqu'à la suivante
          g.fillStyle = C.ink;
          const dir = c.up ? 1 : -1, bx = (k) => X(k.beat, k.m) + sp * (c.up ? 1.12 : 0.06), yy = Y(tip);
          for (let lv = 0; lv < c.flags; lv++) {
            const y = yy + dir * lv * sp * 0.75 - (c.up ? 0 : sp * 0.5);
            if (nx && nx.flags > lv) g.fillRect(bx(c) - 0.6, y, bx(nx) - bx(c) + 1.2, sp * 0.5);
            else if (!(pv && pv.flags > lv)) g.fillRect(bx(c) - (pv ? sp : 0), y, sp, sp * 0.5);
          }
        }
      }
      if (c.first) { g.save(); g.textAlign = 'left'; g.fillStyle = c.hand === 'L' ? C.Ls : C.Rs; g.font = 'italic 700 14px Figtree, sans-serif'; g.fillText(c.hand === 'L' ? 'm.g.' : 'm.d.', x + sp * 1.7, this.yN); g.restore(); }
      for (const n of ns) {
        const nx = x + (n.shift ? (c.up ? 1.12 : -1.12) * sp : 0);
        g.globalAlpha = dim(n); g.fillStyle = n.col;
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
    if (this.rowR || this.rowL) this.drawRows(eng, X, headW);
    g.restore();
  }

  // touches qui sonnent en ce moment : touche -> couleur
  lights(eng) {
    const lit = new Map();
    if (eng.playing && eng.opt.mode !== 'learn') for (const n of eng.sound) { if (n.t > eng.pos) break; if (Math.max(n.end, n.t + 0.12) > eng.pos) lit.set(n.midi, { id: n.id, c: C[n.hand] }); }
    // le rythme se tape où l'on veut : c'est la barre qui répond
    for (const [m, p] of eng.pressed) if (p.kind === 'hit' || p.kind === 'wrong') lit.set(this.taps(eng) ? eng.opt.tap : m, { id: p, c: p.kind === 'hit' ? C.hit : C.wrong, wrong: p.kind === 'wrong' });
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
    g.save();
    g.beginPath(); g.rect(0, y0, w, H); g.clip();
    const size = `${w}x${H}`;
    if ((!this.night || this.nightSize !== size) && this.img) { this.night = backdrop(w, H, this.dpr, this.img); this.nightSize = size; }
    if (this.night) g.drawImage(this.night, 0, y0, w, H); else { g.fillStyle = C.night; g.fillRect(0, y0, w, H); }
    g.fillStyle = '#ffffff12';
    for (const [m, k] of this.keys) if (!k.black && [0, 5].includes(m % 12)) g.fillRect(k.x, y0, 1, H);
    this.scale(eng, H);
    const h0 = this.height(eng.pos), Y = (t) => y1 - this.height(t) + h0, tMax = this.timeAt(h0 + H);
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
    if (this.taps(eng)) { this.drawTaps(eng, Y, tMax); this.drawSparks(lit, dt, y1); g.restore(); this.lit = lit; return; }
    const pale = !!eng.opt.only;
    for (const pass of [false, true]) for (const n of s.notes) {
      if (n.t > tMax) break;
      const k = this.keys.get(n.midi);
      if (n.end < eng.pos - 0.05 || !k || !!k.black !== pass) continue;
      // note à note : ce qui est joué disparaît, on ne voit que ce qui reste à jouer
      if (eng.opt.mode === 'learn' && eng.state.get(n.id) === 'hit') continue;
      const st = eng.state.get(n.id), on = this.active(eng, n), now2 = eng.playing && n.t <= eng.pos && st !== 'miss' && eng.opt.mode !== 'learn';
      const c = st === 'hit' ? C.hit : st === 'miss' ? C.miss : pale && !on ? C.wait : k.black ? C[n.hand + 'b'] : C[n.hand];
      const b = Y(n.t), t = Math.min(Y(n.end) + 3, b - 12), x = k.x + (k.black ? 0 : k.w * 0.07), bw = k.black ? k.w : k.w * 0.86, r = Math.min(10, bw / 2.4);
      // note courte à jouer : la tête ovale suffit
      if (this.tags && on && !st && b - t < 30 * this.big) continue;
      if (on && st !== 'miss') for (const [e, a] of [[7, 0.1], [3, 0.2]]) { g.globalAlpha = now2 ? a * 2 : a; g.fillStyle = c; g.beginPath(); g.roundRect(x - e, t - e, bw + 2 * e, b - t + 2 * e, r + e); g.fill(); }
      g.globalAlpha = on ? 1 : pale ? 0.38 : 0.28;
      g.fillStyle = c; g.beginPath(); g.roundRect(x, t, bw, b - t, r); g.fill();
      if (on) {
        // reflet : la note paraît éclairée de l'intérieur
        const v = g.createLinearGradient(x, 0, x + bw, 0);
        v.addColorStop(0, '#ffffff66'); v.addColorStop(0.35, '#ffffff1a'); v.addColorStop(1, '#00000022');
        g.fillStyle = v; g.fill();
        if (now2) { g.globalAlpha = 0.35; g.fillStyle = '#fff'; g.fill(); g.globalAlpha = 1; }
      }
      const tagged = this.tags && on && st !== 'hit' && st !== 'miss';
      if (!tagged && this.names && bw > 15 && b - t > 17) { g.fillStyle = C.night; g.font = `800 ${Math.min(17, bw * 0.52)}px Figtree, sans-serif`; g.fillText(nameFr(n), x + bw / 2, b - 7); }
      // doigté : au-dessus du nom, ou à côté quand la note est trop courte
      if (!this.labels && this.fingers && on && n.f && bw > 9 && eng.opt.mode !== 'listen' && st !== 'miss') {
        const tall = this.names && bw > 15 ? 25 : 6, fz = Math.min(16, Math.max(12, bw * 0.6)), inside = b - t > tall + 11 && bw > 11;
        g.font = `700 ${fz}px Figtree, sans-serif`;
        if (inside) { g.fillStyle = C.night; g.globalAlpha = 0.72; g.fillText(n.f, x + bw / 2, b - tall); } else { g.fillStyle = '#fff'; g.fillText(n.f, x + bw + fz * 0.55, (b + t) / 2 + fz * 0.36); }
        g.globalAlpha = 1;
      }
    }
    g.globalAlpha = 1;
    if (this.tags) this.drawTags(eng, Y, y0, tMax);
    this.drawSparks(lit, dt, y1);
    g.restore();
    this.lit = lit;
  }

  // le rythme seul : une barre par note, toutes sur la même touche, aussi longues que les notes de la partition
  drawTaps(eng, Y, tMax) {
    const { g } = this, k = this.keys.get(eng.opt.tap) || { x: this.w / 2 - 22, w: 44 }, st = eng.steps;
    const bw = Math.max(44, Math.min(96, k.w * 1.6)), x = Math.max(4, Math.min(this.w - bw - 4, k.x + k.w / 2 - bw / 2));
    for (let i = Math.max(0, eng.stepIdx); i < st.length && st[i].t < tMax; i++) {
      const s = st[i], next = st[i + 1]?.t ?? Infinity, end = Math.min(next, Math.max(...s.notes.map((n) => n.end)));
      const b = Y(s.t) - 2, t = Math.min(b - 14, Y(Math.max(end, s.t + 0.05)) + 2), hand = s.notes[0].hand, cur = i === eng.stepIdx;
      for (const [e, a] of [[7, 0.1], [3, 0.2]]) { g.globalAlpha = a; g.fillStyle = C[hand]; g.beginPath(); g.roundRect(x - e, t - e, bw + 2 * e, b - t + 2 * e, 12 + e); g.fill(); }
      g.globalAlpha = 1; g.fillStyle = C[hand]; g.beginPath(); g.roundRect(x, t, bw, b - t, 10); g.fill();
      if (cur) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); }
    }
  }

  // le nom et le doigt sont écrits dans la note ; une note trop fine s'arrondit en petite tête ovale autour du texte
  drawTags(eng, Y, y0, tMax) {
    const { g, w } = this, st = eng.steps, now = eng.opt.mode === 'learn' && eng.lit !== false ? eng.stepIdx : -1;
    let i = st.findIndex((s) => s.t > eng.pos - 0.25);
    if (i < 0) return;
    let last = i; while (st[last + 1] && st[last + 1].t < tMax) last++;
    const z = this.big, fz = Math.round(12 * z), h = Math.round(18 * z), font = (k) => { g.font = `${k} ${fz}px Figtree, sans-serif`; };
    g.textAlign = 'left'; g.textBaseline = 'middle';
    for (; last >= i; last--) {
      const s = st[last], b = Y(s.t), room = st[last + 1] ? b - Y(st[last + 1].t) : 99, cur = last === now;
      const list = s.notes.filter((n) => !eng.state.has(n.id) && this.keys.has(n.midi)).sort((a, c) => a.midi - c.midi);
      if (!list.length || b < y0 + 8) continue;
      const chips = list.map((n) => {
        const k = this.keys.get(n.midi), f = this.fingers && n.f ? String(n.f) : '', t = this.names && (room > h - 3 || !f) ? nameFr(n) : '';
        font(700); const tw = t ? g.measureText(t).width : 0;
        font(800); const fw = f ? g.measureText(f).width : 0, inner = tw + fw + (t && f ? 3 * z : 0);
        return { n, t, f, tw, inner, x: k.x + k.w / 2, w: Math.max(inner + 11 * z, h, k.black ? k.w : k.w * 0.86) };
      });
      // un accord serré s'écarte juste assez pour rester lisible
      // et un gros accord se pose sur deux étages, pour que chaque note reste au-dessus de sa touche
      const tight = chips.some((c, j) => j && c.x - chips[j - 1].x < (c.w + chips[j - 1].w) / 2 - 4), by = tight && chips.length > 2 && room > 2 * h ? 2 : 1;
      let shift = 0;
      chips.forEach((c, j) => { const p = chips[j - by], x = c.x; c.up = by === 2 && j % 2 ? h + 2 : 0; if (p) c.x = Math.max(c.x, p.x + (p.w + c.w) / 2 + 1); shift += c.x - x; });
      shift /= chips.length;
      const L = Math.min(...chips.map((c) => c.x - c.w / 2)) - shift, R = Math.max(...chips.map((c) => c.x + c.w / 2)) - shift, fix = L < 2 ? 2 - L : R > w - 2 ? w - 2 - R : 0;
      for (const c of chips) {
        const x = c.x - shift + fix, y = b - h - c.up, col = C[c.n.hand], x1 = x - c.inner / 2;
        g.fillStyle = cur ? '#fff' : col; g.beginPath(); g.roundRect(x - c.w / 2, y, c.w, h, h / 2); g.fill();
        if (cur) { g.strokeStyle = C[c.n.hand + 'b']; g.lineWidth = 2; g.stroke(); }
        const cy = y + h / 2 + 1;
        if (c.t) { font(700); g.fillStyle = C.night; g.fillText(c.t, x1, cy); }
        if (c.f) { font(800); g.fillStyle = cur ? C[c.n.hand + 's'] : c.t ? '#fff' : C.night; if (c.t && !cur) { g.strokeStyle = C[c.n.hand + 's']; g.lineWidth = 3; g.lineJoin = 'round'; g.strokeText(c.f, x1 + c.tw + 3 * z, cy); } g.fillText(c.f, c.t ? x1 + c.tw + 3 * z : x1, cy); }
      }
    }
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  }

  // sous la portée : le nom puis le doigt, à l'aplomb de la note
  drawRows(eng, X, x0) {
    const { g, w, sp } = this, free = { R: -99, L: -99 }, freeD = { R: -99, L: -99 };
    g.textAlign = 'center'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineJoin = 'round';
    const put = (t, x, y) => { g.strokeText(t, x, y); g.fillText(t, x, y); };
    for (const [k, c] of this.chords.entries()) {
      const y = c.hand === 'R' ? this.rowR : this.rowL;
      const ns = y ? this.shown(eng, c).filter((n) => this.active(eng, n)) : [];
      if (!ns.length) continue;
      const x = X(c.beat, c.m) + sp * 0.6;
      if (x > w + 30) break;
      if (x < x0) continue;
      let nx = Infinity; for (let j = k + 1; j < this.chords.length; j++) if (this.chords[j].hand === c.hand && this.chords[j].beat > c.beat + 0.03) { nx = X(this.chords[j].beat, this.chords[j].m) + sp * 0.6; break; }
      const o = ns.sort((a, b) => a.midi - b.midi), done = eng.state.get(o[0].id) === 'hit';
      const names = o.map(nameFr).join(' '), digits = o.map((n) => n.f || '').join(' '), line = y + (this.names ? 15 : 0);
      g.globalAlpha = done ? 0.4 : 1;
      if (this.names) {
        g.font = '700 13px Figtree, sans-serif'; g.fillStyle = C.ink;
        const tw = g.measureText(names).width;
        if (x - tw / 2 > free[c.hand] + 1 && (o.length === 1 || tw < (nx - x) * 1.7)) { put(names, x, y); free[c.hand] = x + tw / 2; }
      }
      if (this.fingers) { g.font = '800 15px Figtree, sans-serif'; g.fillStyle = C[c.hand + 's']; const dw = g.measureText(digits).width; if (o.length === 1 || x - dw / 2 > freeD[c.hand] + 5) { put(digits, x, line); freeD[c.hand] = x + dw / 2; } }
      g.globalAlpha = 1;
    }
    g.textAlign = 'left';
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
    if (eng.opt.mode === 'learn' && eng.lit !== false) {
      const s = eng.steps?.[eng.stepIdx];
      if (s && this.taps(eng)) wait.set(eng.opt.tap, { ...spell(eng.opt.tap), midi: eng.opt.tap, hand: s.notes[0].hand });
      else if (s) for (const n of s.notes) if (!eng.playing || eng.need.has(n.midi)) wait.set(n.midi, n);
    }
    // en rythme, le morceau attend la personne : montrer la touche où reprendre
    if (eng.held) for (const n of eng.upNext()) wait.set(n.midi, n);
    const lit = this.look === 'sheet' ? this.lights(eng) : this.lit || new Map();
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
      if (this.names && (this.kw >= 20 || m % 12 === 0)) { g.fillStyle = c ? C.night : '#6d665f'; g.font = `${c ? 800 : 500} ${fs}px Figtree, sans-serif`; g.fillText(nameFr(wait.get(m) || spell(m)), k.x + k.w / 2, ky + kh - 13); }
    }
    for (const [m, k] of this.keys) {
      if (!k.black) continue;
      const c = col(m, true), bh = kh * 0.62;
      g.fillStyle = '#050405'; g.beginPath(); g.roundRect(k.x, ky, k.w, bh, [0, 0, 4, 4]); g.fill();
      g.fillStyle = c || '#2b282d'; g.beginPath(); g.roundRect(k.x + 1.5, ky, k.w - 3, bh - (c ? 2 : 7), [0, 0, 4, 4]); g.fill();
    }
    if (this.mh) this.drawMap(wait, lit);
    // liseré lumineux entre les notes et le clavier
    g.fillStyle = '#fbf7ef'; g.fillRect(0, ky - 2, w, 2);
    // nom des touches à jouer, dans une étiquette lisible
    if (this.fingers) for (const [m, n] of wait) {
      const k = this.keys.get(m);
      const r = Math.min(14, (k?.w || 0) * 0.46);
      if (!n.f || r < 7) continue;
      const cy = ky + (k.black ? kh * 0.62 - r - (k.w >= 30 && this.names ? 34 : 8) : kh - 34 - r);
      g.fillStyle = C.night; g.beginPath(); g.arc(k.x + k.w / 2, cy, r, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = `800 ${r * 1.3}px Figtree, sans-serif`; g.textBaseline = 'middle'; g.fillText(n.f, k.x + k.w / 2, cy + 1); g.textBaseline = 'alphabetic';
    }
    if (this.names && !(this.tags && this.look !== 'sheet')) for (const [m, n] of wait) {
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

  // le piano entier, de la première à la dernière touche : la partie affichée est claire, les touches à jouer sont colorées
  drawMap(wait, lit) {
    const { g, w } = this, first = white(21), y = this.ky + this.kh + 5, H = this.mh - 5, kw = w / (white(108) + 1 - first), [a, b] = this.cam;
    g.fillStyle = C.night; g.fillRect(0, y - 5, w, this.mh);
    for (const black of [false, true]) for (let m = 21; m <= 108; m++) {
      if (isBlack(m) !== black) continue;
      const i = white(m), n = wait.get(m), c = lit.get(m)?.c || (n ? C[n.hand] : null), inside = i >= a - 0.5 && i < b - 0.5;
      const x = (i - first) * kw + (black ? kw * 0.7 : 0), bw = black ? kw * 0.6 : kw - Math.min(1, kw * 0.12);
      g.fillStyle = c || (black ? '#17131a' : inside ? '#f8f4ed' : '#6f6874');
      g.fillRect(x, y, bw, black ? H * 0.58 : H);
    }
    // le Do du milieu, repéré par un point sur le petit piano comme sur le grand
    const dot = (x, cy, r) => { g.fillStyle = '#17131a'; g.beginPath(); g.arc(x, cy, r, 0, 7); g.fill(); };
    dot((white(60) - first + 0.5) * kw, y + H - 4, Math.min(2.6, kw * 0.3));
    const k = this.keys.get(60);
    if (k && !wait.has(60) && !lit.has(60)) dot(k.x + k.w / 2, this.ky + this.kh - (this.names ? 34 : 14), 3.2);
  }

  keyAt(x, y) {
    if (y < this.ky || !this.kh || y >= this.ky + this.kh) return null;
    const hit = (b) => { for (const [m, k] of this.keys) if (!!k.black === b && x >= k.x && x < k.x + k.w) return m; return null; };
    return (y < this.ky + this.kh * 0.62 ? hit(true) : null) ?? hit(false);
  }
}

function keyAlter(step, f) {
  const o = 'FCGDAEB', i = o.indexOf(step);
  return f > 0 ? (i < f ? 1 : 0) : 6 - i < -f ? -1 : 0;
}
