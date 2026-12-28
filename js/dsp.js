// Détection de notes de piano dans un signal audio.
// On connaît les notes attendues : on vérifie donc leur attaque plutôt que de tout transcrire.

const LO = 21, HI = 108;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

function makeFFT(n) {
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

export class Detector {
  constructor(rate) {
    this.rate = rate;
    this.ffts = SIZES.map(makeFFT);
    this.hist = [];           // instantanés récents {t, spec[3]}
    this.pool = [];
    this.lastHit = new Float64Array(128).fill(-9);
    this.seen = new Float64Array(128).fill(-9);
    this.floor = 1e-4;        // bruit de fond estimé
    this.level = 0;
    this.lastHeard = -9;
  }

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

  // amplitude (et montée récente) d'une fréquence
  rise(now, old, k, f) {
    const p = this.peak(now.spec[k], SIZES[k], f);
    if (!p) return 0;
    const size = SIZES[k], c = Math.round(f * size / this.rate), w = Math.max(1, Math.round(c * 0.022));
    let o = 0;
    for (let i = Math.max(1, c - w); i <= Math.min(size / 2 - 1, c + w); i++) if (old.spec[k][i] > o) o = old.spec[k][i];
    return Math.max(0, p - o);
  }

  analyse(m, now, old) {
    const k = this.band(m), f0 = hz(m), B = m > 80 ? 0.0012 : 0.0003;
    const n = Math.min(HARM, Math.floor(Math.min(6000, this.rate / 2.2) / f0) || 1);
    const amp = [], up = [];
    for (let h = 1; h <= n; h++) {
      const f = f0 * h * Math.sqrt(1 + B * h * h);
      amp.push(this.peak(now.spec[k], SIZES[k], f));
      up.push(this.rise(now, old, k, f));
    }
    return { k, f0, n, amp, up };
  }

  // known : notes déjà expliquées (attendues ou tout juste jouées)
  attack(m, now, old, known) {
    const a = this.analyse(m, now, old), thr = Math.max(this.floor * (m >= 72 ? 2.5 : 3.5), now.max * (m >= 72 ? 0.006 : 0.012));
    // les notes aiguës ont peu d'harmoniques audibles
    const need = m >= 84 ? 1 : m >= 72 || a.n < 4 ? 2 : 3;
    let ok = 0, sumUp = 0, sumAmp = 0;
    for (let h = 0; h < Math.min(a.n, 5); h++) {
      sumUp += a.up[h]; sumAmp += a.amp[h];
      if (a.amp[h] > thr && a.up[h] > a.amp[h] * 0.2) ok++;
    }
    if (ok < need || sumUp < sumAmp * 0.25) return 0;
    // la fondamentale doit bouger, sauf dans le grave où les micros l'entendent mal
    if (m >= 50 && !(a.amp[0] > thr && a.up[0] > a.amp[0] * 0.15)) return 0;
    if (m >= 50 && m < 84 && a.up[0] < 0.06 * Math.max(...a.up.slice(1), 0) && !known.has(m + 12)) return 0;
    if (m < 50 && !(a.up[0] > thr || a.up[2] > thr)) return 0;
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
    // cette « note » n'est-elle que l'harmonique d'une note plus grave ?
    for (const [d, semis] of [[2, 12], [3, 19], [4, 24]]) {
      const low = m - semis;
      if (low < LO || known.has(low)) continue;
      const k = this.band(low);
      let ghost = 0, cnt = 0;
      for (let j = 1; j <= 2 * d; j++) if (j % d && !this.covered(a.f0 * j / d, m, known)) { ghost += this.rise(now, old, k, a.f0 * j / d); cnt++; }
      const own = a.up[0] + (a.up[1] || 0);
      if (cnt && ghost / cnt > 0.32 * own / 2) return 0;
    }
    return sumUp;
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

  // buf : BUFFER derniers échantillons ; expected : notes MIDI attendues
  process(buf, t, expected = []) {
    const snap = this.pool.pop() || { spec: SIZES.map((s) => new Float32Array(s / 2)) };
    snap.t = t;
    this.ffts.forEach((f, i) => f(buf, snap.spec[i]));
    let max = 0, e = 0;
    const s0 = snap.spec[0];
    for (let i = 4; i < s0.length / 3; i++) if (s0[i] > max) max = s0[i];
    for (let i = buf.length - 2048; i < buf.length; i++) e += buf[i] * buf[i];
    snap.max = max;
    this.level = Math.sqrt(e / 2048);
    // bruit : médiane approchée d'une zone sans beaucoup d'harmoniques, suivie lentement
    let q = 0, c = 0;
    for (let i = 60; i < 400; i += 3) { q += Math.min(s0[i], this.floor * 4); c++; }
    this.floor = Math.min(0.004, Math.max(2e-5, this.floor * 0.98 + (q / c) * 0.02));

    const hist = this.hist;
    hist.push(snap);
    while (hist.length > 2 && t - hist[0].t > 0.26) this.pool.push(hist.shift());
    const hits = [];
    let heard = null;
    if (hist.length < 5 || this.level < 0.0008) return { hits, heard, level: this.level };

    // référence : l'instant d'avant l'attaque
    const back = [0.09, 0.13, 0.2];
    const ref = back.map((d) => { let r = hist[0]; for (const h of hist) if (t - h.t >= d) r = h; return r; });
    const set = new Set(expected);
    const recent = [];
    for (let m = LO; m <= HI; m++) if (t - this.lastHit[m] < 0.35) recent.push(m);
    const known = new Set([...set, ...recent]);
    for (const m of set) {
      if (t - this.lastHit[m] < 0.16) continue;
      if (this.attack(m, snap, ref[this.band(m)], known)) {
        if (t - this.seen[m] < 0.045) hits.push(m);
        this.seen[m] = t;
      }
    }
    for (const m of hits) this.lastHit[m] = t;

    // rien d'attendu : quelle note entend-on ? (simple indication)
    if (!hits.length && t - this.lastHeard > 0.18) {
      let best = 0;
      for (let m = LO + 7; m <= HI; m++) {
        if (t - this.lastHit[m] < 0.3) continue;
        const s = this.attack(m, snap, ref[this.band(m)], new Set());
        if (s > best) { best = s; heard = m; }
      }
      if (best < this.floor * 12) heard = null;
      if (heard !== null) this.lastHeard = t;
    }
    return { hits, heard, level: this.level };
  }
}
