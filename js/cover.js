// Pochettes : l'image du morceau, une photo choisie, ou à défaut une pochette composée avec le titre.
import { CATALOG } from './catalog.js';

const TONES = [['#ff6f8b', '#17131a', '#ffd84d'], ['#1f5fd0', '#fbf7ef', '#ffd84d'], ['#ffd84d', '#17131a', '#ff6f8b'], ['#0f6a5b', '#fbeed3', '#ff9b54'], ['#17131a', '#ffd84d', '#4a8df8'], ['#ff9b54', '#17131a', '#fff3c2']];
const made = new Map(), pics = new Map();
const byId = new Map(CATALOG.map((p) => [p.id, p]));
export const info = (rec) => byId.get(rec.id);

function compose(title) {
  if (made.has(title)) return made.get(title);
  const n = [...title].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), [bg, ink, spot] = TONES[n % TONES.length];
  const cv = document.createElement('canvas'), S = cv.width = cv.height = 480, g = cv.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  g.fillStyle = spot; g.beginPath(); g.arc(S * (0.55 + (n % 5) * 0.09), S * 0.3, S * 0.27, 0, 7); g.fill();
  g.fillStyle = bg; g.beginPath(); g.arc(S * (0.55 + (n % 5) * 0.09), S * 0.3, S * 0.05, 0, 7); g.fill();
  g.fillStyle = ink; g.textBaseline = 'alphabetic';
  let size = 84, lines;
  do {
    g.font = `700 ${size}px Gabarito, Figtree, sans-serif`; lines = [''];
    for (const w of title.split(' ')) { const l = lines[lines.length - 1], t = l ? `${l} ${w}` : w; if (l && g.measureText(t).width > S - 64) lines.push(w); else lines[lines.length - 1] = t; }
    size -= 6;
  } while (size > 26 && (lines.length > 3 || lines.some((l) => g.measureText(l).width > S - 64)));
  const h = size + 6;
  lines.slice(0, 5).forEach((l, i, a) => g.fillText(l, 32, S - 36 - (a.length - 1 - i) * h));
  const url = cv.toDataURL('image/jpeg', 0.86);
  if (document.fonts.check('700 20px Gabarito')) made.set(title, url);
  return url;
}
export const coverOf = (rec) => rec.cover || (byId.has(rec.id) ? `assets/covers/${rec.id}.jpg` : compose(rec.title));

// la peinture en grand ; à défaut, la pochette
export const sceneOf = (rec) => (byId.has(rec.id) && !rec.cover ? `assets/scenes/${rec.id}.jpg` : coverOf(rec));

const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image illisible')); i.src = src; });
export function picture(rec) {
  const src = sceneOf(rec);
  if (!pics.has(src)) { if (pics.size > 12) pics.clear(); const p = load(src); p.catch(() => pics.delete(src)); pics.set(src, p); }
  return pics.get(src);
}

// photo choisie : recadrée au carré et allégée pour tenir dans l'espace privé
export async function fromPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await load(url), k = Math.min(im.naturalWidth, im.naturalHeight), cv = document.createElement('canvas');
    if (!k) throw new Error('image vide');
    for (let S = 480; ; S -= 80) {
      cv.width = cv.height = S;
      cv.getContext('2d').drawImage(im, (im.naturalWidth - k) / 2, (im.naturalHeight - k) / 2, k, k, 0, 0, S, S);
      const out = cv.toDataURL('image/jpeg', 0.8);
      if (out.length < 90000 || S <= 240) return out;
    }
  } finally { URL.revokeObjectURL(url); }
}

// fond du défilé : la peinture, adoucie et assombrie pour que les notes ressortent
export function backdrop(w, h, dpr, img) {
  const mk = (a, b) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(a)); c.height = Math.max(1, Math.round(b)); const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; return [c, g]; };
  const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.max(w / iw, h / ih), small = Math.min(1, 260 / (iw * k));
  // un léger flou par réduction : Safari n'a pas de filtre sur canvas
  const [s, q] = mk(w * small, h * small); q.drawImage(img, (w - iw * k) / 2 * small, (h - ih * k) * 0.35 * small, iw * k * small, ih * k * small);
  const [out, g] = mk(w * dpr, h * dpr);
  g.drawImage(s, 0, 0, out.width, out.height);
  const v = g.createLinearGradient(0, 0, 0, out.height);
  v.addColorStop(0, '#0e0c10a3'); v.addColorStop(1, '#0e0c10d6');
  g.fillStyle = v; g.fillRect(0, 0, out.width, out.height);
  return out;
}
