// L'oreille : un petit réseau de neurones qui reconnaît les notes de piano au micro, même avec la télé, des voix ou l'eau qui coule.
// Il a appris sur de vrais pianos enregistrés, dans de vraies pièces et avec de vrais bruits (voir tools/ear). Tout se passe sur l'appareil.
// Toutes les 20 ms, il rend pour chaque touche : la chance qu'elle vienne d'être frappée, et la chance qu'elle sonne.

const SIZES = [4096, 8192, 16384], BINS = 300, KEYS = 88, PAD = 60, WIDE = PAD + BINS + 140;
const HARM = [0.5, 1, 2, 3, 4, 5, 6, 7, 8, 10], FAR = [-24, -19, -12, -7, 7, 12, 19, 24], DIL = [1, 2, 4, 8];
const C = 32, M = 12;
export const LONGEST = 16384;

// transformée de Fourier d'un signal réel : deux fois moins de travail en rangeant les échantillons par paires
function spectrum(n) {
  const h = n / 2, cos = new Float32Array(h), sin = new Float32Array(h), rev = new Uint16Array(h), win = new Float32Array(n), re = new Float32Array(h), im = new Float32Array(h), bits = Math.log2(h);
  for (let i = 0; i < h; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  // la fenêtre monte lentement et retombe vite : une attaque se voit plus tôt
  const d = Math.floor(n * 0.15), u = n - d;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += win[i] = i < u ? 0.5 - 0.5 * Math.cos(Math.PI * i / u) : 0.5 + 0.5 * Math.cos(Math.PI * (i - u + 1) / d);
  for (let i = 0; i < n; i++) win[i] /= sum / 2;
  // rend l'énergie de chaque fréquence, de 0 à n/2
  return (buf, off, out) => {
    for (let i = 0, j = off; i < h; i++, j += 2) { const r = rev[i]; re[r] = buf[j] * win[2 * i]; im[r] = buf[j + 1] * win[2 * i + 1]; }
    for (let s = 0; s < h; s += 2) { const a = re[s], b = im[s], c = re[s + 1], e = im[s + 1]; re[s] = a + c; im[s] = b + e; re[s + 1] = a - c; im[s + 1] = b - e; }
    for (let size = 4; size <= h; size *= 2) {
      const half = size / 2, step = n / size;
      for (let j = 0, k = 0; j < half; j++, k += step) {
        const c = cos[k], s = sin[k];
        for (let a = j; a < h; a += size) { const b = a + half, x = re[b], y = im[b], tr = x * c + y * s, ti = y * c - x * s; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; }
      }
    }
    out[0] = (re[0] + im[0]) ** 2; out[h] = (re[0] - im[0]) ** 2;
    for (let k = 1; k <= h / 2; k++) {
      const j = h - k, er = (re[k] + re[j]) / 2, ei = (im[k] - im[j]) / 2, or = (im[k] + im[j]) / 2, oi = (re[j] - re[k]) / 2, c = cos[k], s = sin[k], tr = or * c + oi * s, ti = oi * c - or * s;
      out[k] = (er + tr) ** 2 + (ei + ti) ** 2; out[j] = (er - tr) ** 2 + (ti - ei) ** 2;
    }
  };
}
// trois cases par demi-ton, du La le plus grave jusqu'à 9 kHz. tune : l'accord du piano, en demi-tons
function bank(n, rate, tune = 0) {
  const from = new Uint16Array(BINS), len = new Uint16Array(BINS), w = [], st = 2 ** (1 / 36), df = rate / n;
  for (let i = 0; i < BINS; i++) {
    const x = 27.5 * 2 ** ((i - 3) / 36 + tune / 12), h = Math.max(x * (st - 1), df), a = Math.max(0, Math.ceil((x - h) / df)), b = Math.min(n / 2, Math.floor((x + h) / df));
    let f = -1, l = 0;
    for (let k = a; k <= b; k++) { const v = 1 - Math.abs(k * df - x) / h; if (v > 0) { if (f < 0) f = k; w.push(v); l++; } }
    from[i] = Math.max(0, f); len[i] = l;
  }
  return { from, len, w: Float32Array.from(w) };
}

// out = A·x + b, une ligne de A par sortie
function mul(A, b, x, n, out, o) {
  for (let r = 0, p = 0; r < C; r++) {
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, i = 0;
    for (; i + 3 < n; i += 4, p += 4) { s0 += A[p] * x[i]; s1 += A[p + 1] * x[i + 1]; s2 += A[p + 2] * x[i + 2]; s3 += A[p + 3] * x[i + 3]; }
    for (; i < n; i++, p++) s0 += A[p] * x[i];
    out[o + r] = s0 + s1 + s2 + s3 + b[r];
  }
}

export class Ear {
  // weights : le fichier assets/ear.bin
  constructor(rate, weights) {
    this.rate = rate; this.hop = Math.round(rate / 50);
    this.ffts = SIZES.map(spectrum); this.pow = SIZES.map((n) => new Float32Array(n / 2 + 1));
    const w = new Float32Array(weights); let p = 0;
    const get = (n) => w.subarray(p, p += n);
    const H = HARM.length * 15, N = M * (11 + FAR.length);
    this.w = { inA: get(C * H), inB: get(C), key: get(KEYS * C), tA: get(C * 3 * C), tB: get(C), rA: get(M * C), rB: get(M), nA: get(C * N), nB: get(C), dw: DIL.map(() => get(3 * C)), pA: DIL.map(() => get(C * C)), pB: DIL.map(() => get(C)), oA: get(2 * C), oB: get(2) };
    if (p !== w.length) throw new Error('oreille : fichier inattendu');
    this.off = HARM.map((h) => 3 + Math.round(36 * Math.log2(h)) - 2 + PAD);
    this.tune(0); this.reset();
  }
  // l'accord du piano, en demi-tons : un vieux piano est souvent un peu trop bas
  tune(t) { this.tuned = t; this.banks = SIZES.map((n) => bank(n, this.rate, t)); this.pitch = []; this.ripe = []; }
  // l'oreille s'accorde toute seule : chaque note bien franche dit de combien le piano s'écarte du diapason
  listen() {
    for (let k = 12; k < 64; k++) if (this.on[k] > 0.9 && !this.ripe.some((x) => x.k === k)) this.ripe.push({ k, n: this.n + 8 });
    while (this.ripe.length && this.ripe[0].n <= this.n) { const d = this.apart(this.ripe.shift().k); if (d !== null) { this.pitch.push(d); if (this.pitch.length > 16) this.pitch.shift(); } }
    if (this.pitch.length < 6 || this.ripe.length) return;
    // les écarts se lisent sur un cercle : un demi-ton de trop, c'est la touche d'à côté
    let c = 0, s = 0; for (const d of this.pitch) { c += Math.cos(2 * Math.PI * d); s += Math.sin(2 * Math.PI * d); }
    let t = Math.atan2(s, c) / (2 * Math.PI); if (t > 0.42) t -= 1;
    if (Math.hypot(c, s) / this.pitch.length > 0.75 && Math.abs(t - this.tuned) > 0.07) this.tune(t);
  }
  // l'écart d'une touche qui sonne, d'après ses premières harmoniques
  apart(k) {
    const P = this.pow[2], df = this.rate / SIZES[2], out = [];
    for (let h = 1; h < 5; h++) {
      const f = 27.5 * 2 ** (k / 12) * h; if (f < 180 || f > 2600) continue;
      const a = Math.floor(f * 0.957 / df), b = Math.ceil(f * 1.045 / df); let i = a, m = 0;
      for (let j = a; j <= b; j++) { m += P[j]; if (P[j] > P[i]) i = j; }
      if (i === a || i === b || P[i] < 4 * (m - P[i] - P[i - 1] - P[i + 1]) / (b - a)) continue;
      const x = Math.log(P[i - 1]), y = Math.log(P[i]), z = Math.log(P[i + 1]);
      out.push(12 * Math.log2((i + 0.5 * (x - z) / (x - 2 * y + z)) * df / f));
    }
    return out.length ? out.sort((x, y) => x - y)[out.length >> 1] : null;
  }
  reset() {
    this.buf = new Float32Array(LONGEST * 2); this.fill = 0; this.next = LONGEST; this.lev = null; this.n = 0;
    this.x = SIZES.map(() => new Float32Array(WIDE)); this.db = SIZES.map(() => new Float32Array(BINS));
    this.h0 = Array.from({ length: 3 }, () => new Float32Array(KEYS * C));
    this.past = DIL.map((d) => Array.from({ length: 2 * d + 1 }, () => new Float32Array(KEYS * C)));
    this.red = new Float32Array((KEYS + 48) * M); this.tmp = new Float32Array(256); this.v = new Float32Array(C); this.u = new Float32Array(C);
    this.on = new Float32Array(KEYS); this.up = new Float32Array(KEYS);
  }
  // samples : la suite du son. each est appelé après chaque tranche de 20 ms, avec le nombre d'échantillons arrivés depuis
  hear(samples, each) {
    for (let i = 0; i < samples.length;) {
      const need = this.next - this.fill, k = Math.min(samples.length - i, need);
      if (this.fill + k > this.buf.length) { const cut = this.fill - LONGEST; this.buf.copyWithin(0, cut, this.fill); this.fill -= cut; this.next -= cut; }
      this.buf.set(samples.subarray(i, i + k), this.fill); this.fill += k; i += k;
      if (k === need) { this.frame(this.fill); this.listen(); this.next += this.hop; each(this, samples.length - i); }
    }
  }
  frame(end) {
    let mean = 0;
    for (let j = 0; j < 3; j++) {
      const P = this.pow[j], { from, len, w } = this.banks[j], db = this.db[j];
      this.ffts[j](this.buf, end - SIZES[j], P);
      for (let i = 0, q = 0; i < BINS; i++) { let s = 0; for (let k = from[i], e = k + len[i]; k < e; k++, q++) s += P[k] * w[q]; mean += db[i] = 10 * Math.log10(s + 1e-11); }
    }
    mean /= 3 * BINS;
    this.lev = this.lev === null ? mean : this.lev + (1 - Math.exp(-0.01)) * (mean - this.lev);
    for (let j = 0; j < 3; j++) { const x = this.x[j], db = this.db[j]; for (let i = 0; i < BINS; i++) { const v = (db[i] - this.lev) / 20; x[PAD + i] = v < -2 ? -2 : v > 5 ? 5 : v; } }
    this.think();
    this.n++;
  }
  think() {
    const { w, x, tmp, v, u, red } = this, [x0, x1, x2] = x, n = this.n, h = this.h0[n % 3], h1 = this.h0[(n + 2) % 3], h2 = this.h0[(n + 1) % 3], L = HARM.length;
    // 1. les harmoniques de chaque touche
    for (let k = 0; k < KEYS; k++) {
      for (let a = 0, q = 0; a < L; a++) for (let c = 0; c < 3; c++) { const y = c === 0 ? x0 : c === 1 ? x1 : x2, o = this.off[a] + 3 * k; for (let i = 0; i < 5; i++) tmp[q++] = y[o + i]; }
      const o = k * C;
      mul(w.inA, w.inB, tmp, L * 15, h, o);
      for (let c = 0; c < C; c++) { const s = h[o + c] + w.key[o + c]; h[o + c] = s > 0 ? s : 0; }
    }
    // 2. ce qui vient de changer
    const g = this.past[0][n % 3];
    for (let k = 0; k < KEYS; k++) {
      const o = k * C;
      for (let c = 0; c < C; c++) { tmp[c] = h2[o + c]; tmp[C + c] = h1[o + c]; tmp[2 * C + c] = h[o + c]; }
      mul(w.tA, w.tB, tmp, 3 * C, v, 0);
      const z = (k + 24) * M;
      for (let c = 0; c < C; c++) g[o + c] = h[o + c] + (v[c] > 0 ? v[c] : 0);
      for (let m = 0, p = 0; m < M; m++) { let s = w.rB[m]; for (let c = 0; c < C; c++, p++) s += w.rA[p] * g[o + c]; red[z + m] = s > 0 ? s : 0; }
    }
    // 3. les touches voisines, et celles qui partagent des harmoniques
    for (let k = 0; k < KEYS; k++) {
      const o = k * C, z = (k + 24) * M;
      let q = 0;
      for (let i = z - 5 * M; i < z + 6 * M; i++) tmp[q++] = i >= 24 * M && i < (24 + KEYS) * M ? red[i] : 0;
      for (const f of FAR) for (let m = 0; m < M; m++) tmp[q++] = red[z + f * M + m];
      mul(w.nA, w.nB, tmp, q, v, 0);
      for (let c = 0; c < C; c++) if (v[c] > 0) g[o + c] += v[c];
    }
    // 4. la mémoire des dernières 600 ms
    let cur = g;
    for (let l = 0; l < DIL.length; l++) {
      const d = DIL[l], P = this.past[l], R = P.length, a = P[(n + R - 2 * d) % R], b = P[(n + R - d) % R], D = w.dw[l], out = l + 1 < DIL.length ? this.past[l + 1][n % this.past[l + 1].length] : null;
      for (let k = 0; k < KEYS; k++) {
        const o = k * C;
        for (let c = 0; c < C; c++) u[c] = D[c * 3] * a[o + c] + D[c * 3 + 1] * b[o + c] + D[c * 3 + 2] * cur[o + c];
        mul(w.pA[l], w.pB[l], u, C, v, 0);
        if (out) for (let c = 0; c < C; c++) out[o + c] = cur[o + c] + (v[c] > 0 ? v[c] : 0);
        else {
          let s = w.oB[0], t = w.oB[1];
          for (let c = 0; c < C; c++) { const y = cur[o + c] + (v[c] > 0 ? v[c] : 0); s += w.oA[c] * y; t += w.oA[C + c] * y; }
          this.on[k] = 1 / (1 + Math.exp(-s)); this.up[k] = 1 / (1 + Math.exp(-t));
        }
      }
      cur = out;
    }
  }
}
