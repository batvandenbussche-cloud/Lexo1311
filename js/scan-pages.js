// Une photo ou un PDF de partition devient des notes. Ici, tout ce qui touche à l'appareil : ouvrir les pages, répartir le travail.
const LONG = 2800, MOST = 40;
export const isPage = (f, head = '') => head.startsWith('%PDF') || /^image\//.test(f.type) || f.type === 'application/pdf' || /\.(pdf|jpe?g|png|heic|heif|webp)$/i.test(f.name);

// l'image en gris, un octet par point
function gray(canvas) {
  const { width: w, height: h } = canvas, px = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, page = new Uint8Array(w * h);
  for (let i = 0; i < page.length; i++) page[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8;
  canvas.width = canvas.height = 0; return { page, w, h };
}
const sheetOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); return [c, g]; };
async function photo(file) {
  const url = URL.createObjectURL(file), i = new Image();
  try { i.src = url; await (i.decode ? i.decode() : new Promise((ok, no) => { i.onload = ok; i.onerror = no; })); } catch { URL.revokeObjectURL(url); throw new Error('je n’arrive pas à ouvrir cette image. Essaie en JPEG ou en PNG.'); }
  const k = Math.min(2, LONG / Math.max(i.naturalWidth, i.naturalHeight)), [c, g] = sheetOf(i.naturalWidth * k, i.naturalHeight * k);
  g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(url); return gray(c);
}

// le titre et le tempo écrits dans un PDF : les plus grandes lettres du haut de la page, et « = 120 »
export function wordsOf(items, height, meta = '') {
  const l = items.filter((i) => i.str.trim()).map((i) => ({ s: i.str.trim(), size: Math.hypot(i.transform[2], i.transform[3]), x: i.transform[4], y: height - i.transform[5] }));
  const words = l.filter((i) => i.y < height * 0.3 && /[\p{L}]{3}/u.test(i.s) && !/[\ue000-\uf8ff]/.test(i.s) && !/^(piano|andante|allegro|moderato|adagio)$/i.test(i.s)).sort((a, b) => b.size - a.size || a.y - b.y), big = words[0], named = meta.trim();
  const title = named && !/untitled|sans titre|microsoft|\.(pdf|docx?|mscz|musx?|sib|ly)$|^[\w-]*\d{4,}[\w-]*$/i.test(named) ? named : big ? l.filter((i) => Math.abs(i.y - big.y) < 3 && i.size > big.size * 0.55 && i.s !== '').sort((a, b) => a.x - b.x).map((i) => i.s).join(' ').replace(/\s+/g, ' ') : '';
  let bpm = 0;
  for (const i of l) {
    const m = /(?:^|[^\d])=\s*(?:ca?\.?\s*|c\.\s*|≈\s*)?(\d{2,3})(?!\d)/.exec(i.s); if (!m || i.y > height * 0.6 && bpm) continue;
    const row = l.filter((q) => q !== i && Math.abs(q.y - i.y) < i.size && q.x < i.x && i.x - q.x < 4 * i.size).map((q) => q.s).join('') + i.s.slice(0, m.index + 1);
    const v = +m[1] * (/[\uecb7\ue1e7.]/.test(row) ? 1.5 : 1) * (/[\ueca3\ue1d3]/.test(row) ? 2 : /[\ueca7\ue1d7]/.test(row) ? 0.5 : 1);
    if (v >= 24 && v <= 300) { bpm = v; break; }
  }
  return { title: title.slice(0, 80), bpm };
}
async function pdf(data) {
  const at = new URL('../assets/scan/', import.meta.url).href, lib = await import(`${at}pdf.min.mjs`); lib.GlobalWorkerOptions.workerSrc = `${at}pdf.worker.min.mjs`;
  let doc;
  try { doc = await lib.getDocument({ data: new Uint8Array(data), isEvalSupported: false, verbosity: 0 }).promise; } catch (e) { throw new Error(e?.name === 'PasswordException' ? 'ce PDF est protégé par un mot de passe.' : 'ce PDF est abîmé, ou il n’a pas fini de se télécharger.'); }
  if (doc.numPages > MOST) { const n = doc.numPages; doc.destroy(); throw new Error(`ce PDF a ${n} pages. Garde un seul morceau, ${MOST} pages au plus.`); }
  let title = '', bpm = 0;
  try { const p = await doc.getPage(1), v = p.getViewport({ scale: 1 }); ({ title, bpm } = wordsOf((await p.getTextContent()).items, v.height, (await doc.getMetadata())?.info?.Title || '')); } catch { /* sans texte : une page scannée */ }
  const pages = Array.from({ length: doc.numPages }, (_, i) => async () => {
    const p = await doc.getPage(i + 1), v1 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: LONG / Math.max(v1.width, v1.height) }), [c, g] = sheetOf(v.width, v.height);
    await p.render({ canvasContext: g, viewport: v }).promise; p.cleanup(); return gray(c);
  });
  return { pages, title, bpm, close: () => doc.destroy() };
}

// des fichiers, dans l'ordre : photos et PDF peuvent se suivre
export async function open(files) {
  const all = { pages: [], title: '', bpm: 0, ends: [] };
  for (const f of files) {
    const head = String.fromCharCode(...new Uint8Array(await f.slice(0, 5).arrayBuffer()));
    if (head.startsWith('%PDF') || f.type === 'application/pdf') { const d = await pdf(await f.arrayBuffer()); all.pages.push(...d.pages); all.title ||= d.title; all.bpm ||= d.bpm; all.ends.push(d.close); } else all.pages.push(() => photo(f));
  }
  return all;
}

// progress(part, page, pages)
export async function toNotes(book, { progress = () => {}, signal, team = 1 } = {}) {
  const N = book.pages.length, crew = [], part = new Float32Array(N), out = [];
  const show = (i) => progress(0.06 + 0.94 * part.reduce((a, v) => a + v, 0) / N, i + 1, N);
  const ask = (k, msg, move = [], tick) => new Promise((ok, no) => {
    const halt = () => no(new DOMException('arrêté', 'AbortError')); if (signal?.aborted) { halt(); return; }
    signal?.addEventListener('abort', halt, { once: true });
    k.onerror = (e) => { e.preventDefault?.(); no(new Error('fil')); };
    k.onmessage = ({ data }) => { if (data.tick !== undefined) { tick?.(data.tick); return; } signal?.removeEventListener('abort', halt); if (data.error) no(new Error(data.error)); else ok(data); };
    k.postMessage(msg, move);
  });
  try {
    for (let i = 0; i < Math.min(team, N); i++) crew.push(new Worker(new URL('./scan-worker.js', import.meta.url), { type: 'module' }));
    try { await Promise.all(crew.map((k) => ask(k, { start: true }))); } catch (e) { if (e.name === 'AbortError') throw e; throw new Error('la lecture n’a pas pu se lancer. Vérifie ta connexion, puis réessaie.'); }
    let next = 0;
    await Promise.all(crew.map(async (k) => { while (next < N) { const i = next++; show(i); const g = await book.pages[i](); out[i] = (await ask(k, g, [g.page.buffer], (v) => { part[i] = Math.max(part[i], v * 0.98); show(i); })).signs; part[i] = 1; show(i); } }));
    if (!out.some((l) => l.some((o) => o.c.startsWith('note_')))) throw new Error('je n’y vois pas de portées. Prends la page entière, bien droite et bien éclairée.');
    const r = await ask(crew[0], { pages: out, bpm: book.bpm });
    if (!r.raw.tracks.some((t) => t.notes.length)) throw new Error('je n’y vois pas de notes. Prends la page entière, bien droite et bien éclairée.');
    return r;
  } finally { for (const k of crew) k.terminate(); for (const f of book.ends) f(); }
}
