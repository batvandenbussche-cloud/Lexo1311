// Détection de notes de piano dans un signal audio.
// On connaît les notes attendues : on vérifie donc leur attaque plutôt que de tout transcrire.

const LO = 21, HI = 108;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export function makeFFT(n) {
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint32Array(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  const win = new Float32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
  const re = new Float32Array(n), im = new Float32Array(n);
  // Spectre d'amplitude des n derniers échantillons de buf.
  return (buf, out) => {
    const off = buf.length - n;
    for (let i = 0; i < n; i++) { re[rev[i]] = buf[off + i] * win[i]; im[i] = 0; }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2, step = n / size;
      for (let s = 0; s < n; s += size) for (let j = 0, k = 0; j < half; j++, k += step) {
        const a = s + j, b = a + half;
        const tr = re[b] * cos[k] + im[b] * sin[k], ti = im[b] * cos[k] - re[b] * sin[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    for (let i = 0; i < n / 2; i++) out[i] = 2 * Math.hypot(re[i], im[i]) / sum;
  };
}

const SIZES = [4096, 8192, 16384];
export const BUFFER = 16384;
const HARM = 6;
// seuils : son inexpliqué qui trahit une note plus grave ; part minimale d'harmoniques impaires
const GHOST = 0.25, ODD = 0.2;
const BAND = (i) => Math.floor(Math.log2(Math.max(1, i)) * 3);

export class Detector {
  constructor(rate) {
    this.rate = rate;
    this.ffts = SIZES.map(makeFFT);
    this.hist = [];           // instantanés récents {t, spec[3]}
    this.pool = [];
    this.lastHit = new Float64Array(128).fill(-9);
    this.seen = new Float64Array(128).fill(-9);
    // bruit de fond, tiers d'octave par tiers d'octave : une pièce ronfle dans le grave, un ventilateur souffle dans l'aigu
    this.noise = SIZES.map((n) => new Float32Array(BAND(n / 2) + 1));
    this.level = 0;
    this.lastHeard = -9;
    this.wait = [];           // notes entendues, en cours de vérification
    this.careful = true;      // chaque note est vérifiée avant d'être acceptée
    this.power = 0;           // force habituelle des notes de la personne
    this.fuss = 0;            // sons qui ne tiennent pas comme une touche de piano : télé, conversation
    this.last = 0;
  }
  // pièce bruyante : on ne croit plus une note sur sa seule attaque
  get busy() { return this.fuss > 1.5; }

  // fenêtre : longue dans le grave (précision), courte dans l'aigu (rapidité)
  band(m) { return m >= 66 ? 0 : m >= 47 ? 1 : 2; }

  peak(spec, size, f) {
    const c = f * size / this.rate, w = Math.max(1, c * 0.022);
    const a = Math.max(1, Math.round(c - w)), b = Math.min(size / 2 - 2, Math.round(c + w));
    let best = 0, bi = -1;
    for (let i = a; i <= b; i++) if (spec[i] > best) { best = spec[i]; bi = i; }
    if (bi < 0) return 0;
    // un vrai sommet, pas le flanc d'une note voisine
    return best >= spec[bi - 1] && best >= spec[bi + 1] ? best : 0;
  }

  // Entre les notes, le spectre montre le bruit : on garde un niveau bas de chaque bande. Il descend vite et monte lentement.
  listen(spec, k) {
    const n = this.noise[k], half = SIZES[k] / 2, tmp = [];
    for (let i = 4; i < half;) {
      const b = BAND(i); let e = i; while (e < half && BAND(e) === b) e++;
      const step = Math.max(1, Math.floor((e - i) / 24)); tmp.length = 0;
      for (let j = i; j < e; j += step) tmp.push(spec[j]);
      tmp.sort((x, y) => x - y);
      const q = tmp[Math.floor(tmp.length * 0.3)];
      n[b] = n[b] === 0 ? q : q < n[b] ? n[b] * 0.8 + q * 0.2 : n[b] * 0.985 + Math.min(q, n[b] * 4) * 0.015;
      i = e;
    }
  }
  hush(k, f) { return Math.max(3e-6, this.noise[k][BAND(Math.round(f * SIZES[k] / this.rate))] || 0); }

  // amplitude (et montée récente) d'une fréquence
  rise(now, old, k, f) {
    const p = this.peak(now.spec[k], SIZES[k], f);
    if (!p) return 0;
    const size = SIZES[k], c = Math.round(f * size / this.rate), w = Math.max(1, Math.round(c * 0.022));
    let o = 0;
    for (let i = Math.max(1, c - w); i <= Math.min(size / 2 - 1, c + w); i++) if (old.spec[k][i] > o) o = old.spec[k][i];
    return Math.max(0, p - o);
  }

  analyse(m, now, old, k = this.band(m)) {
    const f0 = hz(m), B = m > 80 ? 0.0012 : 0.0003;
    const n = Math.min(HARM, Math.floor(Math.min(6000, this.rate / 2.2) / f0) || 1);
    const amp = [], up = [], bg = [];
    for (let h = 1; h <= n; h++) {
      const f = f0 * h * Math.sqrt(1 + B * h * h);
      amp.push(this.peak(now.spec[k], SIZES[k], f));
      up.push(this.rise(now, old, k, f));
      bg.push(this.hush(k, f));
    }
    return { k, f0, n, amp, up, bg };
  }

  // known : notes déjà expliquées (attendues ou tout juste jouées)
  attack(m, now, old, known, band) {
    const a = this.analyse(m, now, old, band), rel = now.max * (m >= 72 ? 0.006 : 0.012), thr = a.bg.map((b) => Math.max(b * 4.2, rel));
    // les notes aiguës ont peu d'harmoniques audibles
    // et une note douce ou lointaine n'en montre qu'une ou deux, mais nettes
    const clear = a.up[0] > a.bg[0] * 9 && a.up[0] > a.amp[0] * 0.45 && a.up[0] > now.max * 0.12;
    const need = m >= 84 ? 1 : (m >= 72 || a.n < 4 ? 2 : 3) - (clear ? 1 : 0);
    let ok = 0, sumUp = 0, sumAmp = 0;
    for (let h = 0; h < Math.min(a.n, 5); h++) {
      sumUp += a.up[h]; sumAmp += a.amp[h];
      if (a.amp[h] > thr[h] && a.up[h] > a.amp[h] * 0.2) ok++;
    }
    if (ok < need || sumUp < sumAmp * 0.25) return 0;
    // la fondamentale doit bouger, sauf dans le grave où les micros l'entendent mal
    if (m >= 50 && !(a.amp[0] > thr[0] && a.up[0] > a.amp[0] * 0.15)) return 0;
    if (m >= 50 && m < 84 && a.up[0] < 0.06 * Math.max(...a.up.slice(1), 0) && !known.has(m + 12)) return 0;
    if (m < 50 && !(a.up[0] > thr[0] || a.up[2] > thr[2])) return 0;
    // une voisine (demi-ton, ton) explique-t-elle mieux ce qu'on entend ?
    for (const d of [-1, 1, -2, 2]) {
      const o = m + d;
      if (known.has(o)) continue;
      let rival = 0;
      for (let h = 1; h <= Math.min(a.n, 5); h++) {
        const f = hz(o) * h * Math.sqrt(1 + 0.0004 * h * h);
        if (!this.covered(f, o, known)) rival += this.rise(now, old, a.k, f);
      }
      if (rival > sumUp * 0.9) return 0;
    }
    // l'octave du dessus n'a que les harmoniques paires : sans les impaires, ce n'est pas cette note
    if (m < 66 && !known.has(m + 12) && a.n >= 5 && a.up[0] + a.up[2] + a.up[4] < ODD * (a.up[1] + a.up[3])) return 0;
    // cette « note » n'est-elle que l'harmonique d'une note plus grave ?
    for (const [d, semis] of [[2, 12], [3, 19], [4, 24]]) {
      const low = m - semis;
      if (low < LO || known.has(low)) continue;
      const k = a.k; // même fenêtre que la note elle-même, sinon la comparaison est faussée
      let ghost = 0, cnt = 0;
      for (let j = 1; j <= 2 * d; j++) if (j % d && !this.covered(a.f0 * j / d, m, known)) { ghost += this.rise(now, old, k, a.f0 * j / d); cnt++; }
      const own = a.up[0] + (a.up[1] || 0);
      if (cnt && ghost / cnt > GHOST * own / 2) return 0;
    }
    return sumUp;
  }

  // une touche déjà entendue ne compte à nouveau que si le son remonte depuis : sinon une seule frappe compterait deux fois
  since(ref, from, t) {
    if (ref.t >= from) return ref;
    return this.hist.find((h) => h.t >= from && t - h.t >= 0.05) || null;
  }

  // cette fréquence appartient-elle à une autre note connue ?
  covered(f, m, known) {
    for (const o of known) {
      if (o === m) continue;
      const h = Math.round(f / hz(o));
      if (h >= 1 && h <= 6 && Math.abs(f / (h * hz(o)) - 1) < 0.028) return true;
    }
    return false;
  }

  // Quelle touche vient d'être jouée ? Chaque touche possible est notée sur toutes ses harmoniques,
  // les graves comptant plus que les aiguës : c'est ce qui évite de se tromper d'octave.
  name(spec, old) {
    const k = 1, size = SIZES[k], bin = this.rate / size, top = Math.floor(5000 / bin), up = new Float32Array(top + 2);
    for (let i = 8; i < top; i++) {
      if (spec[i] < spec[i - 1] || spec[i] < spec[i + 1]) continue; // sommets seulement
      const f = i * bin, r = spec[i] - Math.max(old[i - 1], old[i], old[i + 1]);
      if (r > this.hush(k, f) * 4) up[i] = r;
    }
    let max = 0; for (const x of up) if (x > max) max = x;
    if (!max) return null;
    // compresse : une harmonique très forte ne doit pas décider seule
    for (let i = 0; i < up.length; i++) up[i] = up[i] > max * 0.008 ? (up[i] / max) ** 0.4 : 0;
    let best = 0, who = null;
    for (let m = 28; m <= 100; m++) {
      const f0 = hz(m); let sum = 0;
      for (let h = 1; h <= 14; h++) {
        const c = f0 * h * Math.sqrt(1 + (m > 80 ? 0.0012 : 0.0003) * h * h) / bin, w = Math.max(1, c * 0.014);
        if (c > top - 2) break;
        let b = 0; for (let i = Math.round(c - w); i <= Math.round(c + w); i++) if (up[i] > b) b = up[i];
        sum += b * (f0 + 27) / (h * f0 + 320);
      }
      if (sum > best) { best = sum; who = m; }
    }
    return who;
  }

  // hauteur exacte (écart en centièmes de demi-ton) et force d'une harmonique
  tone(spec, k, f) {
    const c = f * SIZES[k] / this.rate, w = Math.max(1.5, c * 0.03);
    let b = 0, at = -1;
    for (let i = Math.max(1, Math.round(c - w)); i <= Math.min(spec.length - 2, c + w); i++) if (spec[i] > b) { b = spec[i]; at = i; }
    if (at < 1) return [0, 0];
    const l = Math.log(spec[at - 1] + 1e-9), q = Math.log(b + 1e-9), r = Math.log(spec[at + 1] + 1e-9);
    const d = Math.max(-0.5, Math.min(0.5, (l - r) / (2 * (l - 2 * q + r) || 1)));
    return [1200 * Math.log2((at + d) / c), b];
  }

  // Une touche de piano garde la même hauteur et tient. Une voix glisse et retombe. 0 : piano parfait, au-dessus de 1 : autre chose.
  doubt(c) {
    let drift = 0, off = 0, w = 0, end = 0, top = 0;
    const last = c.track[c.track.length - 1];
    for (const x of c.track) top = Math.max(top, x[0][1] + x[1][1] + x[2][1] + x[3][1]);
    for (let h = 0; h < 4; h++) {
      let lo = 1e9, hi = -1e9, A = 0;
      for (const x of c.track) A = Math.max(A, x[h][1]);
      // pendant l'attaque, la hauteur ne veut encore rien dire
      for (const x of c.track) if (x[h][1] > A * 0.4) { lo = Math.min(lo, x[h][0]); hi = Math.max(hi, x[h][0]); }
      if (A) { drift += A * (hi - lo); off += A * Math.abs(last[h][0]); w += A; }
      end += last[h][1];
    }
    if (!w) return 9;
    return drift / w / 28 + Math.max(0, off / w - 15) / 30 + Math.max(0, 0.75 - end / top) / 0.4 + Math.max(0, 0.35 - c.part) / 0.6;
  }

  // part du son nouveau qui vient bien des notes connues
  explained(snap, old, k, notes) {
    const size = SIZES[k], n = snap.spec[k], o = old.spec[k];
    let all = 0, ours = 0;
    for (let i = Math.round(60 * size / this.rate); i < 3500 * size / this.rate; i++) {
      const u = Math.max(0, n[i] - o[i]) ** 2, f = i * this.rate / size;
      if (!u) continue;
      all += u;
      for (const m of notes) { const h = f / hz(m), q = Math.round(h); if (q >= 1 && q <= 10 && Math.abs(h / q - 1) < 0.03 + 1.5 * this.rate / size / f) { ours += u; break; } }
    }
    return all ? ours / all : 0;
  }

  // suit les notes en attente ; rend celles qui sont confirmées, avec leur retard
  settle(snap, t) {
    const sure = [];
    this.wait = this.wait.filter((c) => {
      const age = t - c.t;
      if (age < (c.want ? 0.055 : 0.085)) return true;
      if (!c.want) { c.m = this.name(snap.spec[1], c.old); if (c.m === null) return false; c.k = this.band(c.m); }
      c.track = this.hist.filter((h) => h.t >= c.t - 1e-6).map((s) => [1, 2, 3, 4].map((h) => this.tone(s.spec[c.k], c.k, hz(c.m) * h)));
      const bad = this.doubt(c);
      if (bad < 1 && !c.told) { c.told = true; sure.push({ ...c, late: age, bad }); }
      if (c.want && age < 0.095) return true;
      if (!c.told && bad > 1.2) this.fuss = Math.min(6, this.fuss + 0.5);
      return false;
    });
    return sure;
  }
  watch(m, t, snap, old, notes, want, force) { const k = this.band(m); this.wait.push({ m, t, k, want, force, old: want ? null : old.spec[1].slice(), part: want ? this.explained(snap, old, k, notes) : 1 }); }

  // buf : BUFFER derniers échantillons ; expected : notes MIDI attendues
  // after : les notes attendues doivent sonner après cet instant, pas dans la résonance de la frappe d'avant
  process(buf, t, expected = [], after = -9) {
    const snap = this.pool.pop() || { spec: SIZES.map((s) => new Float32Array(s / 2)) };
    snap.t = t;
    this.ffts.forEach((f, i) => f(buf, snap.spec[i]));
    let max = 0, e = 0;
    const s0 = snap.spec[0];
    for (let i = 4; i < s0.length / 3; i++) if (s0[i] > max) max = s0[i];
    for (let i = buf.length - 2048; i < buf.length; i++) e += buf[i] * buf[i];
    snap.max = max;
    this.level = Math.sqrt(e / 2048);
    snap.spec.forEach((s, i) => this.listen(s, i));

    const hist = this.hist;
    hist.push(snap);
    while (hist.length > 2 && t - hist[0].t > 0.26) this.pool.push(hist.shift());
    const hits = [];
    let heard = null, late = 0;
    this.fuss *= Math.exp(-Math.max(0, Math.min(1, t - this.last)) / 9); this.last = t;
    const strict = this.careful || this.busy, sure = this.settle(snap, t);
    if (hist.length < 5 || this.level < 4e-5) return { hits, heard, late, level: this.level };

    // référence : l'instant d'avant l'attaque
    const back = [0.09, 0.13, 0.2];
    const ref = back.map((d) => { let r = hist[0]; for (const h of hist) if (t - h.t >= d) r = h; return r; });
    const set = new Set(expected);
    const recent = [];
    for (let m = LO; m <= HI; m++) if (t - this.lastHit[m] < 0.35) recent.push(m);
    const known = new Set([...set, ...recent]);
    for (const m of set) {
      if (t - this.lastHit[m] < 0.16) continue;
      const k = this.band(m), from = (j) => this.since(ref[j], Math.max(this.lastHit[m] + [0.09, 0.14, 0.2][j], after + [0.03, 0.1, 0.16][j]), t), r0 = from(k), r1 = k < 1 && from(1);
      // une fenêtre plus longue sort mieux une note aiguë douce du bruit
      const force = (r0 && this.attack(m, snap, r0, known)) || (r1 && this.attack(m, snap, r1, known, 1)) || 0;
      if (force > this.power * 0.08) {
        if (t - this.seen[m] < 0.045 && !this.wait.some((c) => c.want && c.m === m)) {
          this.watch(m, t, snap, ref[k], known, true, force);
          if (!strict) hits.push(m);
        }
        this.seen[m] = t;
      }
    }
    if (strict) for (const c of sure) if (c.want && set.has(c.m) && t - this.lastHit[c.m] >= 0.16) { hits.push(c.m); late = Math.max(late, c.late); this.power = this.power ? this.power * 0.8 + c.force * 0.2 : c.force; }
    for (const m of hits) this.lastHit[m] = t - late;

    // rien d'attendu : quelle note entend-on ? (simple indication)
    if (!hits.length && t - this.lastHeard > 0.18) {
      let best = 0;
      for (let m = LO + 7; m <= HI; m++) {
        if (t - this.lastHit[m] < 0.3) continue;
        const s = this.attack(m, snap, ref[this.band(m)], new Set());
        if (s > best) { best = s; heard = m; }
      }
      if (heard !== null && (best < this.hush(this.band(heard), hz(heard)) * 14 || best < snap.max * 0.3)) heard = null;
      if (heard !== null) { this.lastHeard = t; this.watch(heard, t, snap, ref[this.band(heard)], [heard], false, best); }
    }
    // le nom n'est donné qu'une fois sûr, et jamais juste après une bonne note
    heard = sure.find((c) => !c.want && !hits.length && c.force > this.power * 0.35 && c.bad < 0.7 && !this.lastHit.some((x) => x > c.t - 0.12))?.m ?? null;
    return { hits, heard, late, level: this.level };
  }
}
