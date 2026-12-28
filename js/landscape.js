// Le paysage d'un morceau : ses reliefs suivent la mélodie, ses couleurs suivent les progrès.

export const PALETTES = {
  couchant: { sky: ['#ff8f73', '#ffd3a1', '#ffeecb'], sun: '#fff6d6', far: '#f0798c', mid: '#b83a6e', near: '#67235f', tree: '#4a1750', ground: '#35123f', roof: '#ffb45e', wall: '#fff0dc', ink: '#35123f', sunAt: [0.74, 0.34] },
  lagon: { sky: ['#5cc3d6', '#b6e6dc', '#fdf2c8'], sun: '#ffffff', far: '#6cbccb', mid: '#2590a4', near: '#0f5f78', tree: '#0a4a61', ground: '#073a4d', roof: '#ff7d6b', wall: '#ffffff', ink: '#073a4d', sunAt: [0.7, 0.28], sea: true },
  prairie: { sky: ['#ffd15c', '#ffe9a8', '#fff8de'], sun: '#ff7f50', far: '#b5d36f', mid: '#5dab58', near: '#247150', tree: '#175a42', ground: '#123f35', roof: '#e8503a', wall: '#fff8e8', ink: '#123f35', sunAt: [0.78, 0.36] },
  nuit: { sky: ['#0d1c4d', '#234b8f', '#6c9bd0'], sun: '#fff3c4', far: '#4b77b8', mid: '#2a4f94', near: '#17306b', tree: '#102456', ground: '#0a173d', roof: '#ff9d7a', wall: '#dfe9ff', ink: '#ffffff', sunAt: [0.76, 0.22], stars: true },
};
export const NAMES = Object.keys(PALETTES);
export const paletteFor = (id) => NAMES[[...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % NAMES.length];

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const BINS = 260;

function contour(notes, dur, pick, sigma) {
  const v = new Array(BINS).fill(null);
  for (const n of notes) { const a = Math.floor(n.t / dur * BINS), b = Math.floor(Math.min(n.ring, n.t + 1.5) / dur * BINS); for (let i = a; i <= Math.min(b, BINS - 1); i++) v[i] = v[i] === null ? n.midi : pick(v[i], n.midi); }
  let last = v.find((x) => x !== null) ?? 60;
  for (let i = 0; i < BINS; i++) if (v[i] === null) v[i] = last; else last = v[i];
  const s = v.map((_, i) => { let a = 0, w = 0; for (let k = -Math.ceil(sigma * 3); k <= sigma * 3; k++) { const g = Math.exp(-k * k / (2 * sigma * sigma)), x = v[Math.max(0, Math.min(BINS - 1, i + k))]; a += x * g; w += g; } return a / w; });
  const lo = Math.min(...s), hi = Math.max(...s);
  return s.map((x) => (hi - lo < 1 ? 0.5 : (x - lo) / (hi - lo)));
}

export function relief(song) {
  const R = song.notes.filter((n) => n.hand === 'R'), L = song.notes.filter((n) => n.hand === 'L'), d = song.duration;
  const r = R.length ? R : L, l = L.length ? L : R;
  return { far: contour(r, d, Math.max, 3.2), mid: contour(r, d, Math.min, 7), near: contour(l, d, Math.min, 9) };
}

const at = (c, x) => { const f = Math.max(0, Math.min(1, x)) * (BINS - 1), i = Math.floor(f); return c[i] + ((c[i + 1] ?? c[i]) - c[i]) * (f - i); };
const rand = (i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

// o : { land, pal, dpr, passages: [{x0, x1, p, done}], sel, detail, top }
export function paint(cv, o) {
  const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (!w || !h) return null;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const g = cv.getContext('2d'), P = PALETTES[o.pal] || PALETTES.couchant, L = o.land;
  g.scale(dpr, dpr);
  const base = o.top ?? 0.3; // part du haut laissée au ciel
  const span = 1 - base, big = w > 260 && o.detail !== false;
  const Y = {
    far: (x) => h * (base + span * (0.5 - 0.42 * at(L.far, x))),
    mid: (x) => h * (base + span * (0.66 - 0.24 * at(L.mid, x))),
    near: (x) => h * (base + span * (0.86 - 0.2 * at(L.near, x))),
  };

  // ciel, astre, étoiles, oiseaux
  const sky = g.createLinearGradient(0, 0, 0, h * (base + span * 0.6));
  P.sky.forEach((c, i) => sky.addColorStop(i / (P.sky.length - 1), c));
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // écran étroit avec un titre : l'astre se couche derrière les montagnes, loin du texte
  const low = o.text && w < 620;
  const r = Math.max(9, Math.min(h * 0.13, 58)), sx = w * (low ? 0.8 : P.sunAt[0]), sy = h * (low ? base + 0.03 : P.sunAt[1]);
  for (const [k, a] of [[2.5, 0.13], [1.7, 0.2]]) { g.globalAlpha = a; g.fillStyle = P.sun; g.beginPath(); g.arc(sx, sy, r * k, 0, 7); g.fill(); }
  g.globalAlpha = 1; g.fillStyle = P.sun; g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill();
  if (P.stars) for (let i = 0; i < w / 14; i++) { g.globalAlpha = 0.3 + rand(i) * 0.7; g.fillStyle = '#fff'; const q = 0.6 + rand(i + 50) * 1.3; g.beginPath(); g.arc(rand(i + 99) * w, rand(i + 7) * h * 0.5, q, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  if (big && !low) {
    g.strokeStyle = P.ink; g.lineWidth = 1.8; g.lineCap = 'round'; g.globalAlpha = 0.55;
    for (let i = 0; i < 4; i++) { const x = sx - r * 2.6 - i * 26 + rand(i) * 12, y = sy + r * 0.5 + rand(i + 3) * 30 - i * 7, s = 6 + rand(i + 8) * 3; g.beginPath(); g.moveTo(x - s, y - s * 0.5); g.quadraticCurveTo(x - s * 0.3, y - s * 0.7, x, y); g.quadraticCurveTo(x + s * 0.3, y - s * 0.7, x + s, y - s * 0.5); g.stroke(); }
    g.globalAlpha = 1;
  }

  const hill = (c, fn, col, shade) => {
    c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w; x += 3) c.lineTo(x, fn(x / w));
    c.lineTo(w, fn(1)); c.lineTo(w, h); c.closePath();
    const gr = c.createLinearGradient(0, h * base, 0, h);
    gr.addColorStop(0, col); gr.addColorStop(1, shade);
    c.fillStyle = gr; c.fill();
  };
  const hs = Math.max(9, Math.min(h * 0.075, 30));
  const scene = (c, q) => {
    hill(c, Y.far, q.far, mix(q.far, q.mid, 0.4));
    if (P.sea) { const y = h * (base + span * 0.56); c.fillStyle = mix(q.far, '#ffffff', 0.5); c.fillRect(0, y, w, h); c.fillStyle = mix(q.far, '#ffffff', 0.75); for (let i = 0; i < w / 26; i++) c.fillRect(rand(i) * w, y + 5 + rand(i + 5) * h * 0.13, 10 + rand(i + 9) * 34, 1.6); }
    hill(c, Y.mid, q.mid, mix(q.mid, q.near, 0.45));
    // arbres au loin
    if (big) for (let i = 0; i < w / 17; i++) { const x = rand(i + 200) * w, y = Y.mid(x / w) + 3, s = 5 + rand(i + 31) * 7; c.fillStyle = mix(q.mid, q.near, 0.55); c.beginPath(); c.ellipse(x, y - s, s * 0.36, s, 0, 0, 7); c.fill(); }
    hill(c, Y.near, q.near, q.ground);
    if (big) for (let i = 0; i < w / 30; i++) {
      const x = rand(i + 400) * w, y = Y.near(x / w) + 4, s = 9 + rand(i + 77) * 13;
      if (o.passages?.some((p) => Math.abs((p.x0 + p.x1) / 2 * w - x) < hs * 1.3)) continue;
      c.fillStyle = q.tree; c.fillRect(x - 1.2, y - s * 0.6, 2.4, s * 0.7);
      c.beginPath(); if (i % 3) c.ellipse(x, y - s * 1.15, s * 0.33, s * 0.85, 0, 0, 7); else c.arc(x, y - s * 0.95, s * 0.52, 0, 7); c.fill();
    }
    if (o.passages && w > 200) for (const p of o.passages) {
      const x = (p.x0 + p.x1) / 2, X = x * w, y = Y.near(x) + 5, s = Math.min(hs, (p.x1 - p.x0) * w * 0.55);
      if (s < 5) continue;
      c.fillStyle = q.wall; c.fillRect(X - s * 0.5, y - s * 0.72, s, s * 0.8);
      c.fillStyle = mix(q.wall, q.near, 0.22); c.fillRect(X + s * 0.14, y - s * 0.72, s * 0.36, s * 0.8);
      c.fillStyle = q.roof; c.beginPath(); c.moveTo(X - s * 0.66, y - s * 0.68); c.lineTo(X - s * 0.16, y - s * 1.26); c.lineTo(X + s * 0.36, y - s * 1.26); c.lineTo(X + s * 0.64, y - s * 0.68); c.closePath(); c.fill();
      c.fillStyle = mix(q.roof, q.near, 0.4); c.fillRect(X + s * 0.18, y - s * 1.42, s * 0.14, s * 0.3);
      c.fillStyle = mix(q.near, q.wall, 0.15); c.fillRect(X - s * 0.32, y - s * 0.46, s * 0.26, s * 0.26);
    }
    c.fillStyle = q.ground; c.fillRect(0, h * 0.955, w, h);
  };

  // dans la brume, puis en couleurs là où c'est appris
  const mist = P.sky[P.sky.length - 1], pale = {};
  for (const k of ['far', 'mid', 'near', 'tree', 'ground', 'roof', 'wall']) pale[k] = mix(P[k], mist, { far: 0.72, mid: 0.68, near: 0.62, tree: 0.55, ground: 0.5, roof: 0.6, wall: 0.4 }[k]);
  scene(g, pale);
  const ps = o.passages || [];
  if (!ps.length || ps.some((p) => p.p > 0)) {
    const off = document.createElement('canvas'); off.width = cv.width; off.height = cv.height;
    const c = off.getContext('2d'); c.scale(dpr, dpr);
    scene(c, P);
    if (ps.length) {
      const m = c.createLinearGradient(0, 0, w, 0), soft = Math.min(0.03, 0.4 / ps.length);
      for (const p of ps) { const a = `rgba(0,0,0,${(p.p ** 0.8).toFixed(3)})`; m.addColorStop(Math.min(1, p.x0 + (p.x0 > 0 ? soft : 0)), a); m.addColorStop(Math.max(0, p.x1 - (p.x1 < 1 ? soft : 0)), a); }
      c.globalCompositeOperation = 'destination-in'; c.fillStyle = m; c.fillRect(0, 0, w, h);
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(off, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // fenêtres allumées
  for (const p of ps) {
    if (!p.done || w <= 200) continue;
    const x = (p.x0 + p.x1) / 2, X = x * w, y = Y.near(x) + 5, s = Math.min(hs, (p.x1 - p.x0) * w * 0.55);
    const gl = g.createRadialGradient(X - s * 0.19, y - s * 0.33, 0, X - s * 0.19, y - s * 0.33, s * 1.3);
    gl.addColorStop(0, '#ffe06acc'); gl.addColorStop(1, '#ffe06a00');
    g.fillStyle = gl; g.fillRect(X - s * 2, y - s * 2, s * 4, s * 3.2);
    g.fillStyle = '#ffe98f'; g.fillRect(X - s * 0.32, y - s * 0.46, s * 0.26, s * 0.26);
  }
  // passage choisi
  if (o.sel != null && ps[o.sel]) {
    const p = ps[o.sel], x = (p.x0 + p.x1) / 2 * w, top = Y.near((p.x0 + p.x1) / 2) - Math.min(hs, (p.x1 - p.x0) * w * 0.55) * 1.5 - 8;
    g.font = '700 17px Gabarito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const t = String(o.sel + 1), tw = Math.max(34, g.measureText(t).width + 20);
    const X = Math.max(tw / 2 + 6, Math.min(w - tw / 2 - 6, x));
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(X - tw / 2, top - 38, tw, 30, 15); g.fill();
    g.beginPath(); g.moveTo(x - 7, top - 10); g.lineTo(x + 7, top - 10); g.lineTo(x, top); g.closePath(); g.fill();
    g.fillStyle = '#2a1238'; g.fillText(t, X, top - 22);
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(p.x0 * w + 2, h * 0.955 + 3, Math.max(4, (p.x1 - p.x0) * w - 4), Math.max(3, h * 0.045 - 7), 3); g.fill();
  }
  return P;
}

// Le même paysage, de nuit : décor discret derrière les notes qui défilent.
export function nightScene(w, h, dpr, land, pal) {
  const P = PALETTES[pal] || PALETTES.nuit, cv = document.createElement('canvas'), g = cv.getContext('2d'), D = '#0d0719';
  cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
  g.scale(dpr, dpr);
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, D); sky.addColorStop(1, mix(P.near, D, 0.45));
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w / 11; i++) { g.globalAlpha = 0.12 + rand(i) * 0.4; g.fillStyle = '#fff'; g.beginPath(); g.arc(rand(i + 99) * w, rand(i + 7) * h * 0.75, 0.5 + rand(i + 50) * 0.9, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  [['far', 0.62, 0.36, P.mid, 0.72], ['mid', 0.78, 0.24, P.near, 0.66], ['near', 0.93, 0.18, P.ground, 0.6]].forEach(([k, y, a, c, t]) => {
    g.fillStyle = mix(c, D, t); g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w + 4; x += 4) g.lineTo(x, h * (y - a * at(land[k], x / w)));
    g.lineTo(w, h); g.fill();
  });
  return cv;
}
