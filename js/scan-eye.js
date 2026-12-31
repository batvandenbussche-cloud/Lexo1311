// Regarde une page de musique et dit quels signes elle porte, et où. Tout se passe sur l'appareil.
// Le réseau : copista-2m, de KobiMusic (kobi.music), licence Apache 2.0, converti pour le navigateur par MusicOCR.
export const SPACE = 13.3; // l'interligne que le réseau lit le mieux, en pixels

// --- l'image ---
// une photo a des ombres : on divise par la clarté du papier autour, pour que le papier soit blanc partout
export function clean({ data, w, h }) {
  const B = Math.max(16, Math.round(Math.min(w, h) / 40)), gw = Math.ceil(w / B) + 1, gh = Math.ceil(h / B) + 1, paper = new Float32Array(gw * gh), H = new Uint32Array(256);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    H.fill(0); let n = 0; const x0 = Math.max(0, i * B - B), x1 = Math.min(w, i * B + B), y0 = Math.max(0, j * B - B), y1 = Math.min(h, j * B + B);
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { H[Math.min(255, Math.max(0, data[y * w + x] * 255 | 0))]++; n++; }
    let k = 255, s = 0; while (k > 0 && (s += H[k]) < n * 0.25) k--; paper[j * gw + i] = Math.max(0.12, k / 255);
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const v = y / B, j = Math.min(gh - 2, v | 0), b = v - j; for (let x = 0; x < w; x++) { const u = x / B, i = Math.min(gw - 2, u | 0), a = u - i, p = (paper[j * gw + i] * (1 - a) + paper[j * gw + i + 1] * a) * (1 - b) + (paper[(j + 1) * gw + i] * (1 - a) + paper[(j + 1) * gw + i + 1] * a) * b; out[y * w + x] = Math.min(1, data[y * w + x] / p); } }
  // l'encre bien noire : une photo pâle devient aussi nette qu'un imprimé
  H.fill(0); let n = 0; for (let i = 0; i < out.length; i += 7) if (out[i] < 0.75) { H[out[i] * 255 | 0]++; n++; }
  let k = 0, s = 0; while (k < 190 && (s += H[k]) < n * 0.2) k++; const dark = Math.min(0.6, k / 255);
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, Math.max(0, (out[i] - dark) / (0.94 - dark)));
  return { data: out, w, h };
}
// change la taille sans perdre les lignes fines
export function resize({ data, w, h }, k) {
  const W = Math.max(1, Math.round(w * k)), Hh = Math.max(1, Math.round(h * k)), taps = (n, N) => { const s = n / N, r = Math.max(1, s), out = []; for (let i = 0; i < N; i++) { const c = (i + 0.5) * s, a = Math.max(0, Math.floor(c - r)), b = Math.min(n - 1, Math.ceil(c + r) - 1), ws = []; let t = 0; for (let j = a; j <= b; j++) { const v = Math.max(0, 1 - Math.abs(j + 0.5 - c) / r); ws.push(v); t += v; } out.push([a, ws.map((v) => v / t)]); } return out; };
  const tx = taps(w, W), ty = taps(h, Hh), mid = new Float32Array(W * h), out = new Float32Array(W * Hh);
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) { const [a, ws] = tx[x]; let s = 0; for (let j = 0; j < ws.length; j++) s += data[y * w + a + j] * ws[j]; mid[y * W + x] = s; }
  for (let y = 0; y < Hh; y++) { const [a, ws] = ty[y]; for (let j = 0; j < ws.length; j++) { const q = ws[j], o = (a + j) * W; for (let x = 0; x < W; x++) out[y * W + x] += mid[o + x] * q; } }
  return { data: out, w: W, h: Hh };
}
// l'interligne : la distance qui revient le plus souvent entre deux traits fins, de haut en bas
export const spaceOf = (img) => staves(img).sp;
// l'écart entre deux lignes de portée, et combien de fois une colonne le croise
function staves({ data, w, h }) {
  const max = Math.min(120, h >> 3), H = new Float32Array(max + 1);
  for (let x = 4; x < w; x += 5) { let last = -1, thick = 0, prev = 0; for (let y = 0; y < h; y++) { if (data[y * w + x] < 0.55) thick++; else if (thick) { const mid = y - thick / 2; if (thick < max / 6) { const d = last < 0 ? 0 : mid - last; if (d >= 5 && d <= max) { if (prev && Math.abs(d - prev) < Math.max(1.2, d * 0.09)) H[Math.round(d)] += 1; prev = d; } else prev = 0; last = mid; } else { last = -1; prev = 0; } thick = 0; } } }
  let best = 0, v = 0; for (let d = 5; d < max; d++) { const s = H[d - 1] + H[d] + H[d + 1]; if (s > v) { v = s; best = d; } }
  if (v < 40) return { sp: 0, seen: 0 }; let t = 0, s = 0; for (let d = best - 2; d <= best + 2; d++) if (H[d]) { t += H[d]; s += d * H[d]; } return { sp: s / t, seen: (v * 5) / w };
}

// une page de travers ou courbée : on suit la pente des lignes de portée d'un bout à l'autre, et on la remet droite
export function flatten(img, sp = SPACE) {
  const { data, w, h } = img, B = Math.round(2.4 * sp), n = Math.floor(w / B), P = [], R = Math.floor(sp * 0.46), win = Math.round(9 * sp), step = Math.round(4.5 * sp), pts = [];
  for (let i = 0; i < n; i++) { const p = new Float32Array(h); for (let y = 0; y < h; y++) { let s = 0; const o = y * w + i * B; for (let x = 0; x < B; x++) s += 1 - data[o + x]; p[y] = (s / B) ** 2; } P.push(p); }
  for (let i = 0; i + 1 < n; i++) for (let y0 = R + 1; y0 + win + R + 1 < h; y0 += step) {
    const a = P[i], b = P[i + 1], c = []; let ea = 0, eb = 0; for (let y = y0; y < y0 + win; y++) { ea += a[y] * a[y]; eb += b[y] * b[y]; } if (Math.min(ea, eb) < 0.6) continue;
    let k = 0; for (let s = -R; s <= R; s++) { let v = 0; for (let y = y0; y < y0 + win; y++) v += a[y] * b[y + s]; c.push(v); if (v > c[k]) k = c.length - 1; }
    if (k === 0 || k === c.length - 1) continue; const q = c[k] / Math.sqrt(ea * eb); if (q < 0.5) continue;
    const den = c[k - 1] - 2 * c[k] + c[k + 1], sub = den < 0 ? 0.5 * (c[k - 1] - c[k + 1]) / den : 0; pts.push([(i + 1) * B / w * 2 - 1, (y0 + win / 2) / h * 2 - 1, (k - R + sub) / B, q]);
  }
  if (pts.length < 40) return img;
  // la pente varie doucement sur la page : un petit polynôme, en écartant ce qui n'est pas une ligne
  const terms = (X, Y) => [1, X, Y, X * X, X * Y, Y * Y, X * X * X, X * X * Y], N = 8; let A = null, use = pts;
  for (let it = 0; it < 4; it++) {
    const M = Array.from({ length: N }, () => new Float64Array(N + 1)); for (const [X, Y, m, q] of use) { const t = terms(X, Y); for (let i = 0; i < N; i++) { for (let j = 0; j < N; j++) M[i][j] += q * t[i] * t[j]; M[i][N] += q * t[i] * m; } } for (let i = 0; i < N; i++) M[i][i] += 0.05 * (i ? 1 : 0.01);
    for (let i = 0; i < N; i++) { let p = i; for (let j = i + 1; j < N; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; for (let j = 0; j < N; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let c = i; c <= N; c++) M[j][c] -= f * M[i][c]; } } A = M.map((l, i) => l[N] / l[i]);
    const off = pts.map((p) => Math.abs(terms(p[0], p[1]).reduce((s, v, i) => s + v * A[i], 0) - p[2])), cut = Math.max(0.006, [...off].sort((a, b) => a - b)[off.length >> 1] * 2.5); use = pts.filter((p, i) => off[i] <= cut); if (use.length < 30) return img;
  }
  const slope = (x, y) => { const t = terms(x / w * 2 - 1, y / h * 2 - 1); let s = 0; for (let i = 0; i < N; i++) s += t[i] * A[i]; return Math.max(-0.2, Math.min(0.2, s)); };
  let most = 0; for (const X of [0, w / 2, w]) for (const Y of [0, h / 2, h]) most = Math.max(most, Math.abs(slope(X, Y))); if (most < 0.004) return img;
  const out = new Float32Array(w * h).fill(1), mid = w >> 1, G = 8, rows = Math.ceil(h / G) + 1;
  for (const dir of [1, -1]) {
    const at = Float64Array.from({ length: rows }, (_, j) => j * G);
    for (let x = dir > 0 ? mid : mid - 1; x >= 0 && x < w; x += dir) {
      for (let j = 0; j < rows; j++) at[j] += dir * slope(x, at[j]);
      for (let y = 0; y < h; y++) { const j = y / G | 0, f = y / G - j, v = at[j] * (1 - f) + at[j + 1] * f, k = Math.floor(v), t = v - k; if (k >= 0 && k + 1 < h) out[y * w + x] = data[k * w + x] * (1 - t) + data[(k + 1) * w + x] * t; }
    }
  }
  return { data: out, w, h };
}

// tout ce qu'il faut faire à une page avant de la lire ; null si on n'y voit pas de portées
export function prepare(page) {
  const big = clean(page), s = spaceOf(big); if (!s || s < 5.5) return { sp: s, img: null };
  let img = flatten(resize(big, SPACE / s)); const t = spaceOf(img); if (t && Math.abs(t / SPACE - 1) > 0.025 && Math.abs(t / SPACE - 1) < 0.3) img = resize(img, SPACE / t);
  return { sp: s, img };
}

// un quart de tour
export function turn({ data, w, h }) { const out = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[x * h + h - 1 - y] = data[y * w + x]; return { data: out, w: h, h: w }; }
// une photo couchée : les portées ne se croisent que dans le bon sens
export function upright(page) { const side = turn(page); return staves(side).seen > 1.5 * staves(page).seen ? side : page; }

// --- le réseau ---
const NOTES = ['note_quarter', 'note_eighth', 'note_16th', 'note_32nd'];
export async function eye(ort, trunk, judge, meta) {
  const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }, T = await ort.InferenceSession.create(trunk, opt), V = await ort.InferenceSession.create(judge, opt), C = [...meta.classes, '_'], heads = NOTES.map((c) => C.indexOf(c)), box = C.indexOf('measure');
  const attr = (at, o, name) => { const a = meta.attrs[name]; let b = 0; for (let i = 1; i < a.size; i++) if (at[o + a.offset + i] > at[o + a.offset + b]) b = i; return a.vocab[b]; };
  // une bande de la page, d'une portée à l'autre
  async function strip(img, y0, y1) {
    const W = Math.ceil(img.w / 32) * 32, h = y1 - y0, H = Math.ceil(h / 32) * 32, x = new Float32Array(W * H).fill(1); for (let y = 0; y < h; y++) x.set(img.data.subarray((y0 + y) * img.w, (y0 + y + 1) * img.w), y * W);
    const { f, obj, reg } = await T.run({ image: new ort.Tensor('float32', x, [1, 1, H, W]) }), gw = obj.dims[3], gh = obj.dims[2], o = obj.data, g = reg.data, S = gw * gh, picks = [];
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const v = o[j * gw + i]; if (v < -1.73) continue; let top = true; for (let b = Math.max(0, j - 1); top && b <= Math.min(gh - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(gw - 1, i + 1); a++) if (o[b * gw + a] > v) { top = false; break; } if (top) picks.push([v, j, i]); }
    picks.sort((a, b) => b[0] - a[0]); if (picks.length > 4000) picks.length = 4000; const n = picks.length; if (!n) return [];
    const cy = new BigInt64Array(n), cx = new BigInt64Array(n); picks.forEach(([, j, i], k) => { cy[k] = BigInt(j); cx[k] = BigInt(i); });
    const r = await V.run({ f, reg, cy: new ort.Tensor('int64', cy, [1, n]), cx: new ort.Tensor('int64', cx, [1, n]) }), cls = r.cls.data, fine = r.refine.data, at = r.attr.data, K = r.cls.dims[2], A = r.attr.dims[2], out = [];
    for (let k = 0; k < n; k++) {
      const [v, j, i] = picks[k], b = j * gw + i, G = [0, 1, 2, 3].map((q) => g[q * S + b] + fine[k * 4 + q]), w = 4 * Math.exp(G[0]), hh = 4 * Math.exp(G[1]), p = 1 / (1 + Math.exp(-v)); let c = 0, c1 = heads[0], X = (i + G[2]) * 4, Y = (j + G[3]) * 4, bw = w, bh = hh;
      for (let q = 1; q < K; q++) if (cls[k * K + q] > cls[k * K + c] && !(q === box && w < 34 && hh < 34)) c = q;
      for (const q of heads) if (cls[k * K + q] > cls[k * K + c1]) c1 = q;
      // une tête de note cachée au milieu d'un grand signe : le noir plein la trahit
      if ((!C[c].startsWith('note_') || w > 30) && p > 0.5 && cls[k * K + c1] > cls[k * K + c] - 3.2) { let s = 0, m = 0; for (let y = Math.max(0, j * 4 - 3); y < Math.min(h, j * 4 + 4); y++) for (let xx = Math.max(0, i * 4 - 4); xx < Math.min(img.w, i * 4 + 5); xx++) { s += 1 - x[y * W + xx]; m++; } if (s > 0.9 * m) { c = c1; X = i * 4; Y = j * 4; bw = 17.5; bh = 15.5; } }
      if (C[c] === '_') continue;
      let e = 0; for (let q = 0; q < K; q++) e += Math.exp(cls[k * K + q] - cls[k * K + c]); const o1 = k * A;
      out.push({ c: C[c], p, q: 1 / e, x: X, y: Y + y0, w: bw, h: bh, pos: +attr(at, o1, 'staff_position') || 0, stem: attr(at, o1, 'stem_dir'), voice: attr(at, o1, 'voice_slot'), grace: attr(at, o1, 'grace') !== '<na>' });
    }
    for (const t of [f, obj, reg, ...Object.values(r)]) t.dispose?.(); return out;
  }
  // rend les signes d'une page ; tick : l'avancée, de 0 à 1
  return async (img, tick = () => {}) => {
    // de grandes pages en bandes qui se recouvrent, pour ne pas remplir la mémoire d'un petit appareil
    const TALL = 1280, LAP = 320, out = [], cuts = []; for (let y = 0; ; y += TALL - LAP) { cuts.push(y); if (y + TALL >= img.h) break; }
    for (let k = 0; k < cuts.length; k++) { const y = cuts[k], end = Math.min(img.h, y + TALL), lo = k ? y + LAP / 2 : -1e9, hi = k + 1 < cuts.length ? end - LAP / 2 : 1e9; for (const o of await strip(img, y, end)) if (o.y >= lo && o.y < hi) out.push(o); tick((k + 1) / cuts.length); }
    return out.concat(eights(img, out));
  };
}

// --- « 8 » suivi d'un trait en pointillé : une octave plus haut. Le réseau ne connaît pas ce signe ---
export function eights({ data, w, h }, objs, sp = SPACE) {
  const seen = new Uint8Array(w * h), ink = (i) => data[i] < 0.5, out = [], bars = objs.filter((o) => o.c.startsWith('barLine')), stack = [], pace = [];
  for (let y0 = 0; y0 < h; y0++) for (let x0 = 0; x0 < w; x0++) {
    const i0 = y0 * w + x0; if (seen[i0] || !ink(i0)) continue;
    let a = x0, b = x0, c = y0, d = y0, n = 0; const list = []; stack.push(i0); seen[i0] = 1;
    while (stack.length) { const i = stack.pop(), x = i % w, y = (i / w) | 0; n++; if (n < 900) list.push(i); if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) { const j = v * w + u; if (!seen[j] && ink(j)) { seen[j] = 1; stack.push(j); } } }
    const W = b - a + 1, H = d - c + 1; if (W < 0.5 * sp || W > 2 * sp || H < 0.95 * sp || H > 2.4 * sp || W > 1.15 * H || n > 900) continue;
    // deux trous l'un au-dessus de l'autre
    const g = new Uint8Array((W + 2) * (H + 2)); for (const i of list) g[((i / w | 0) - c + 1) * (W + 2) + i % w - a + 1] = 1;
    const holes = []; for (let s = 0; s < g.length; s++) { if (g[s]) continue; const st = [s]; g[s] = 2; let m = 0, sy = 0; while (st.length) { const j = st.pop(), x = j % (W + 2), y = j / (W + 2) | 0; m++; sy += y; for (const [u, v] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (u >= 0 && v >= 0 && u < W + 2 && v < H + 2 && !g[v * (W + 2) + u]) { g[v * (W + 2) + u] = 2; st.push(v * (W + 2) + u); } } if (s && m > 3) holes.push(sy / m); }
    if (holes.length !== 2 || Math.abs(holes[0] - holes[1]) < 0.3 * H) continue;
    // une lettre ou un chiffre juste à sa gauche : c'est du texte (« 108 », « Nagoya »)
    let word = false; for (let x = Math.max(0, a - Math.round(0.8 * sp)); x < a - 1 && !word; x++) for (let y = c; y <= d; y++) if (ink(y * w + x)) { word = true; break; } if (word) continue;
    // un « B » a le dos droit, un « 8 » l'a rond
    let back = 0; for (let y = c; y <= d; y++) for (let x = a; x <= a + 0.16 * W; x++) if (ink(y * w + x)) { back++; break; } if (back > 0.8 * H) continue;
    // à sa droite : des tirets sur une même ligne, ou le petit crochet qui ferme le signe
    const cx = (a + b) / 2, cy = (c + d) / 2, close = objs.filter((o) => o.c.startsWith('spanEnd_') && o.x > b && Math.abs(o.y - cy) < 1.6 * sp).sort((p, q) => p.x - q.x)[0]; let far = 0, many = 0, line = 0, best = null;
    for (let y = Math.max(2, Math.round(c - 0.4 * sp)); y < Math.min(h - 2, d + 0.4 * sp); y++) { let x = b + 2, k = 0, end = 0, gap = 0; const runs = []; while (x < w && gap < (k ? 2 : 3.6) * sp) { if (!ink(y * w + x)) { gap++; x++; continue; } let z = x; while (z < w && ink(y * w + z)) z++; const up = Math.max(0, y - Math.ceil(0.34 * sp)), dn = Math.min(h - 1, y + Math.ceil(0.34 * sp)), m = (x + z) >> 1; if (z - x >= 0.2 * sp && z - x < 3 * sp && !ink(up * w + m) && !ink(dn * w + m)) { k++; end = z; gap = 0; runs.push([x, z]); } else gap += z - x; x = z; } // de vrais tirets : même longueur, mêmes écarts ; les lettres d'un titre, non. Après « 8va », les lettres passent d'abord
      for (let cut = 0; k > 1; k--, runs.shift(), cut++) { if (dashes(runs, sp)) break; if (cut > 3) k = 1; }
      if (k > many) { many = k; far = end; line = y; best = runs; } }
    const text = many < 2 && !close; if (text) continue;
    const end = Math.max(many > 1 ? far : 0, close && (many < 2 ? close.x - b < 12 * sp : close.x - far < 3 * sp) ? close.x + close.w / 2 : 0); if (!end) continue;
    // autour des tirets, rien d'autre : sinon c'est un titre
    if (many > 1) { let dirt = 0, all = 0; const from = Math.round(b + (far - b > 5 * sp ? 2.6 : 0.3) * sp); for (let x = from; x < far - 0.4 * sp; x++) for (let y = c; y <= d; y++) if (Math.abs(y - line) > 0.35 * sp) { all++; if (ink(y * w + x)) dirt++; } if (dirt > 0.06 * all) continue; }
    if (bars.some((o) => Math.abs(o.y - cy) < 2.05 * sp)) continue; // sur une portée : un chiffre de mesure
    if (many > 5) pace.push((best[many - 1][0] - best[0][0]) / (many - 1));
    out.push({ c: 'octave_8', p: 0.9, q: 1, x: (a + end) / 2, y: cy, w: end - a, h: H, pos: 0, whole: true, stem: '', voice: '', grace: false });
  }
  // le même pointillé ailleurs dans la page, sans « 8 » lisible devant : le signe continue
  const P = pace.sort((p, q) => p - q)[pace.length >> 1];
  if (P) for (let y = 2, last = -99; y < h - 2; y++) {
    let runs = []; const shut = () => { if (runs.length > 6 && dashes(runs, sp) && y - last > sp) { const a = runs[0][0], b = runs[runs.length - 1][1], n = runs.length - 1; if (Math.abs((runs[n][0] - a) / n / P - 1) < 0.06 && !out.some((o) => Math.abs(o.y - y) < 1.5 * sp && o.x - o.w / 2 < b && o.x + o.w / 2 > a) && !bars.some((o) => Math.abs(o.y - y) < 2.05 * sp)) { last = y; out.push({ c: 'octave_8', p: 0.8, q: 1, x: (a - 3 * sp + b) / 2, y, w: b - a + 3 * sp, h: 1.5 * sp, pos: 0, whole: true, stem: '', voice: '', grace: false }); } } runs = []; };
    for (let x = 0; x < w;) { if (!ink(y * w + x)) { x++; continue; } let z = x; while (z < w && ink(y * w + z)) z++; if (z - x < 0.2 * sp || z - x > P || (runs.length && Math.abs((x - runs[runs.length - 1][0]) / P - 1) > 0.25)) shut(); if (z - x >= 0.2 * sp && z - x < P) runs.push([x, z]); x = z; }
    shut();
  }
  return out;
}

const dashes = (runs, sp) => { const len = runs.slice(0, runs.length > 2 ? -1 : 2).map(([p, q]) => q - p), gaps = runs.slice(1).map(([p], i) => p - runs[i][1]), even = (l) => Math.max(...l) < 1.5 * Math.min(...l) + 0.12 * sp; return even(len) && even(gaps) && Math.min(...len) >= 0.3 * sp; };
