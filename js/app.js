import { parseMidi } from './midi-file.js';
import { parseMusicXml } from './musicxml.js';
import { buildSong, defaultHands, nameFr, spell } from './song.js';
import { Piano } from './audio.js';
import { MidiInput, MicInput, midiSupported } from './inputs.js';
import { Engine } from './engine.js';
import { View } from './view.js';
import { Coach, Drill, STEPS, GOAL, weakSpot, fluency } from './coach.js';
import { addFingers } from './fingers.js';
import { CATALOG } from './catalog.js';
import { decode } from './catalog-format.js';
import { info, coverOf, sceneOf, picture, fromPhoto } from './cover.js';
import * as store from './store.js';
import { explain, plain, reason } from './prof.js';
import { chat } from './chat.js';
import { attach, prepare, quiet, speak, speaking } from './voice.js';

const $ = (id) => document.getElementById(id);
const { prefs } = store;
const piano = new Piano();
const view = new View($('cv'));
const settings = { view: 'both', names: true, fingers: true, accomp: true, metro: false, tick: true, voice: true, vol: 1.5, source: null, ...prefs.get('settings2', {}) };
const saveSettings = () => prefs.set('settings2', settings);
const ICON = {
  mic: 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0014 0M12 18v3',
  midi: 'M4 6h16v12H4zM9.3 6v7M14.7 6v7',
  touch: 'M9 11V5.5a1.8 1.8 0 013.6 0V11l5 1.2a2 2 0 011.5 2.3L18 20H9.8l-4-5.2a1.7 1.7 0 012.5-2.2z',
  self: 'M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12zM12 9.2a2.8 2.8 0 100 5.6 2.8 2.8 0 000-5.6z',
  listen: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11',
  hand: 'M7 12V6.5a1.5 1.5 0 013 0V11V4.5a1.5 1.5 0 013 0V11V5.5a1.5 1.5 0 013 0V12V8a1.5 1.5 0 013 0v6.5A6.5 6.5 0 0112.5 21C9 21 7.500 19 4.200 14.500a1.600 1.600 0 012.600-1.900z',
  both: 'M3 13l3 5h3.500v-9a1.200 1.200 0 00-2.400 0v4M21 13l-3 5h-3.500v-9a1.200 1.200 0 012.400 0v4M9.500 9V6.500M14.500 9V6.500',
  tempo: 'M8 4h8l3 16H5zM12 16l5-9M7 16h10',
  link: 'M10 14a4 4 0 005.700 0l3-3a4 4 0 00-5.700-5.700l-1 1M14 10a4 4 0 00-5.700 0l-3 3a4 4 0 005.700 5.700l1-1',
  check: 'M5 12.500l4.500 4.500L19 7.500', plus: 'M12 5v14M5 12h14',
};
function svg(d) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.append(p); return s; }
function el(tag, props = {}, ...kids) { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids); return e; }
const S = { rec: null, model: null, sel: 0, run: null };

// --- messages ---------------------------------------------------------------
let sayT;
function say(t, ms = 2600) { const s = $('say'); s.textContent = t; s.style.top = `${(view.mode === 'both' ? view.sh || 0 : 0) + 10}px`; s.classList.add('on'); clearTimeout(sayT); if (ms) sayT = setTimeout(hush, ms); else guide(t); }
// les consignes sont dites à voix haute, jamais pendant que l'on joue : le micro entendrait la voix
function guide(t) { if (settings.voice && S.run && !S.run.concert && !S.run.free && !eng.playing) speak(t); }
// fait f après ms, et après la fin de la phrase
function then(f, ms) { clearTimeout(S.auto); S.auto = setTimeout(() => (speaking() ? then(f, 150) : f()), ms); }
function hush() { $('say').classList.remove('on'); }
function sheet(d) { if (d.open) d.close('no'); d.returnValue = 'no'; d.showModal(); return new Promise((ok) => d.addEventListener('close', () => ok(d.returnValue), { once: true })); }
async function ask({ title, text = '', ok = 'D’accord', no = 'Annuler', input }) {
  $('a-title').textContent = title; $('a-text').textContent = text; $('a-ok').textContent = ok;
  $('a-no').hidden = !no; $('a-no').textContent = no || '';
  $('a-input').hidden = input === undefined; $('a-input').value = input ?? '';
  return (await sheet($('ask'))) === 'ok' ? (input === undefined ? true : $('a-input').value.trim()) : null;
}
function seg(id, value, on) {
  const set = (v) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v); };
  for (const b of $(id).children) b.onclick = () => { set(b.dataset.v); on(b.dataset.v); };
  set(value);
  return set;
}
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d && d.id !== 'result') d.close('no'); });

// --- morceaux -----------------------------------------------------------------
const models = new Map();
async function parse(kind, data) {
  const h = new Uint8Array(data, 0, 2);
  if (h[0] === 0x1f && h[1] === 0x8b) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return kind === 'mid' ? parseMidi(data) : parseMusicXml(data);
}

// les morceaux fournis n'ont une fiche enregistrée qu'une fois ouverts
const blank = new Map(), fresh = { get(id, e) { const r = store.get(id); if (r && !r.deleted) { r.title = e.title; return r; } if (!blank.has(id)) blank.set(id, { id, title: e.title, kind: 'ex', stats: {}, opt: {}, added: 0 }); return blank.get(id); } };
async function piece(id) { const r = await fetch(`assets/pieces/${id}.json`).catch(() => ({})); if (!r.ok) throw new Error('il n’est pas encore sur cet appareil. Reviens avec une connexion.'); return decode(await r.json()); }

function records() {
  const ex = CATALOG.map((e) => fresh.get(e.id, e));
  const mine = store.all().filter((r) => r.kind !== 'ex');
  return [...mine, ...ex].map((r) => { r.stats ??= {}; r.opt ??= {}; return r; }).sort((a, b) => (b.used || b.added || 0) - (a.used || a.added || 0));
}
async function modelOf(rec) {
  const key = JSON.stringify([rec.opt.level, rec.opt.tracks, rec.u && rec.kind]), had = models.get(rec.id);
  if (had && had.key === key && had.rec === rec) return had;
  const raw = had?.raw || (rec.kind === 'ex' ? await piece(rec.id) : await parse(rec.kind, rec.data));
  const tracks = rec.opt.tracks?.length === raw.tracks.length ? rec.opt.tracks : defaultHands(raw);
  const level = rec.opt.level || 'full', song = buildSong(raw, { hands: tracks, level });
  addFingers(song);
  const m = { key, rec, raw, song, tracks, level, coach: new Coach(song, rec, level) };
  models.set(rec.id, m);
  return m;
}
const pic = (rec, cls = '') => { const i = el('img', { className: `cover ${cls}`, src: coverOf(rec), alt: '', decoding: 'async' }); return i; };
// une case par passage : elle se remplit à mesure qu'il est appris
function map(node, m, sel) {
  const c = m.coach;
  node.replaceChildren(...c.passages.map((p, i) => {
    const b = el('button', { type: 'button', textContent: i + 1, className: [i === sel && 'sel', p.hard === 2 && 'hard', p.same !== null && 'twin'].filter(Boolean).join(' ') }), v = Math.round(c.progress(p) * 100);
    b.style.setProperty('--p', `${v}%`);
    b.setAttribute('aria-label', `Passage ${i + 1}, ${v} % appris${p.hard === 2 ? ', difficile' : ''}`);
    b.onclick = () => { S.sel = i; songPage(); document.querySelector('.next').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
    return b;
  }));
}
const clock = (s) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)}\u00a0min\u00a0${String(Math.round(s % 60)).padStart(2, '0')}`);
const save = (rec = S.rec) => { if (!rec) return null; if (S.model?.rec === rec) rec.pct = pct(S.model); return store.put(rec); };

// le nom de la prochaine chose à faire, et comment la lancer
const nextName = (n) => (n.whole ? 'Jouer le morceau en entier' : n.section ? `Passages ${n.section.a + 1} à ${n.section.b + 1} d’un trait` : n.review ? `Réviser le passage ${n.p.i + 1}` : `Passage ${n.p.i + 1} : ${STEPS[n.step].name.toLowerCase()}`);
function startNext(n, extra) { if (n.whole) { startWhole(); return; } S.sel = n.p.i; if (n.section) startSection(n.section); else startStep(n.p, n.step, extra); }
const pct = (m) => Math.round(m.coach.total() * 100);

// --- accueil --------------------------------------------------------------------
const LEVELS = ['', 'Débutant', 'Facile', 'Intermédiaire', 'Avancé'];
const THEMES = [
  ['Les incontournables', ['clair-de-lune-b', 'elise', 'clair-de-lune', 'gymnopedie-1', 'nocturne-2', 'marche-turque', 'ex-prelude', 'entertainer', 'roi-montagne', 'arabesque-1', 'reverie']],
  ['Que tout le monde connaît', ['bella-ciao', 'korobeiniki', 'carol', 'vive-le-vent', 'cancan', 'carmen', 'cucaracha', 'saints', 'danube', 'scarborough', 'anniversaire', 'ex-ode', 'greensleeves']],
  ['Ceux qu’on entend partout', ['campanella', 'hiver', 'gnossienne-1', 'lacrimosa', 'canon', 'fantaisie-impromptu', 'etude-noires', 'nocturne-3', 'scriabine', 'hiver-largo', 'gnossienne-3']],
  ['Pour rêver', ['nocturne-8', 'consolation-3', 'goutte-eau', 'impromptu-3', 'intermezzo', 'nocturne-19', 'nocturne-1', 'pathetique', 'valse-si']],
  ['Pour impressionner', ['sonate-clair-3', 'etude-revolution', 'prelude-rach-5', 'prelude-rach', 'appassionata-3', 'ballade-1', 'cinquieme', 'pathetique-1', 'pathetique-3', 'maple-leaf', 'valse-minute']],
  ['Pour débuter', ['ex-ode', 'anniversaire', 'menuet-sol', 'greensleeves', 'prelude-chopin-4', 'prelude-chopin-20', 'arabesque-b', 'invention-13']],
];
const byline = (r) => info(r)?.by || 'Ma partition';

function tile(rec, queue) {
  const p = info(rec), line = rec.pct ? `${rec.pct} % appris` : p ? p.by : 'Ma partition';
  const im = pic(rec);
  im.loading = 'lazy';
  const b = el('button', { className: 'open' }, im, el('b', { textContent: rec.title }), el('small', { textContent: line }));
  b.onclick = () => openSong(rec);
  const h = el('button', { className: 'hearit' }, svg('M8 5l11 7-11 7z'));
  h.firstChild.classList.add('full');
  h.setAttribute('aria-label', `Écouter ${rec.title}`);
  h.onclick = () => { S.queue = queue; listenTo(rec, 'home'); };
  const li = el('li', {}, b, h);
  if (rec.pct) { li.classList.add('has'); li.style.setProperty('--p', `${rec.pct}%`); }
  return li;
}
function shelf(title, recs) {
  const ids = recs.map((r) => r.id), ul = el('ul', { className: 'tiles' }, ...recs.map((r) => tile(r, ids)));
  const arrow = (d, label, path) => { const b = el('button', { type: 'button', className: 'round' }, svg(path)); b.setAttribute('aria-label', label); b.onclick = () => ul.scrollBy({ left: d * ul.clientWidth * 0.8, behavior: 'smooth' }); return b; };
  return el('section', { className: 'shelf' }, el('h2', { textContent: title }), el('div', { className: 'arrows' }, arrow(-1, `${title}, avant`, 'M15 5l-7 7 7 7'), arrow(1, `${title}, suite`, 'M9 5l7 7-7 7')), ul);
}
let tab = 'now';
function goTab(v) {
  tab = v;
  for (const k of ['now', 'all', 'mine']) $(`v-${k}`).hidden = k !== v;
  for (const b of document.querySelectorAll('.tabs [data-v]')) { if (b.dataset.v === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  scrollTo(0, 0);
}
for (const b of document.querySelectorAll('.tabs [data-v]')) b.onclick = () => goTab(b.dataset.v);
$('brand').onclick = (e) => { e.preventDefault(); goTab('now'); };
$('nav-add').onclick = () => $('file').click();
const TINT = { R: 'var(--right)', Rt: 'var(--right)', L: 'var(--left)', Lt: 'var(--left)' };
const stepIcon = (s) => ({ listen: ICON.listen, R: ICON.hand, L: ICON.hand, Rt: ICON.tempo, Lt: ICON.tempo, both: ICON.both, tempo: ICON.tempo, link: ICON.link }[s]);
function badge(s, done) { const i = el('i', {}, svg(done ? ICON.check : stepIcon(s))); if (TINT[s] && !done) i.style.setProperty('--c', TINT[s]); if (s === 'R' && !done) i.style.transform = 'scaleX(-1)'; return i; }

let homeJob = 0;
async function home() {
  const job = ++homeJob, recs = records(), at = new Map(recs.map((r) => [r.id, r]));
  const mine = recs.filter((r) => r.kind !== 'ex' || r.used), started = recs.some((r) => r.used);
  // progrès des fiches plus anciennes, qui ne le notaient pas encore
  for (const r of mine) if (r.pct === undefined && r.stats.coach) { try { r.pct = pct(await modelOf(r)); } catch { /* affiché sans progrès */ } }
  const top = started ? recs[0] : at.get('clair-de-lune-b');
  let m = null;
  if (started) { try { m = await modelOf(top); } catch { /* la page du morceau dira pourquoi */ } }
  if (job !== homeJob) return;
  const n = m?.coach.next();
  $('hero-top').textContent = started ? 'Reprendre' : `${CATALOG.length} morceaux gratuits, et tes propres partitions`;
  $('hero-title').textContent = started ? top.title : 'Apprends le morceau qui te fait rêver';
  $('hero-line').textContent = started ? [byline(top), top.pct ? `${top.pct} % appris` : ''].filter(Boolean).join(', ') : 'Une main à la fois, à ton rythme, jusqu’au bout.';
  $('hero-gauge').hidden = !top.pct; $('hero-gauge').style.setProperty('--p', `${top.pct || 0}%`);
  $('hero-go').textContent = started ? 'Continuer' : 'Choisir un morceau';
  $('hero-go').onclick = () => (started ? openSong(top) : goTab('all'));
  $('hero-hear').onclick = () => { S.queue = null; listenTo(top, 'home'); };
  setBg($('hero-bg'), top);
  $('how').hidden = started;
  $('day').hidden = !m;
  if (m) $('todo').replaceChildren(...m.coach.today().map((t) => {
    const b = el('button', { type: 'button' }, badge(t.whole || t.section ? 'link' : t.step), el('span', {}, el('b', { textContent: t.whole || t.section || t.review ? nextName(t) : STEPS[t.step].name }), el('small', { textContent: t.whole ? 'Du début à la fin, je t’attends' : t.section ? `Je t’attends à chaque note, environ ${m.coach.minutes(t.p, t.step)} min` : `Passage ${t.p.i + 1}, mesures ${t.p.a + 1} à ${t.p.b + 1}, environ ${m.coach.minutes(t.p, t.step)} min` })));
    b.onclick = async () => { await openSong(top); startNext(t); };
    return el('li', {}, b);
  }));
  const pick = (ids) => ids.map((id) => at.get(id)).filter(Boolean), going = mine.filter((r) => r !== top || r.kind !== 'ex');
  const scroll = [...$('shelves').querySelectorAll('.tiles')].map((u) => u.scrollLeft), kids = $('shelves').childElementCount;
  $('shelves').replaceChildren(...(going.length ? [shelf('Tes morceaux', going)] : []), ...THEMES.map(([t, ids]) => shelf(t, pick(ids))));
  if (kids === $('shelves').childElementCount) [...$('shelves').querySelectorAll('.tiles')].forEach((u, i) => { u.scrollLeft = scroll[i] || 0; });
  const add = el('button', { className: 'add', id: 'import' }, el('span', {}, svg(ICON.plus)), el('b', { textContent: 'Ajouter une partition' }), el('small', { textContent: 'Fichier MIDI ou MusicXML' }));
  add.onclick = () => $('file').click();
  $('mine').replaceChildren(el('ul', { className: 'tiles grid' }, el('li', {}, add), ...mine.map((r) => tile(r, mine.map((x) => x.id)))));
  find();
  drawWeek();
}
function setBg(img, rec) { const src = sceneOf(rec); img.classList.toggle('blur', !src.includes('/scenes/')); if (img.getAttribute('src') !== src) img.src = src; }

let level = '0';
const setLevel = seg('lv-seg', level, (v) => { level = v; find(); });
$('who').append(new Option('Tous les compositeurs', ''), ...[...new Set(CATALOG.map((p) => p.by))].sort((a, b) => a.split(' ').pop().localeCompare(b.split(' ').pop(), 'fr')).map((n) => new Option(n, n)));
$('who').onchange = () => find();
function find() {
  const q = plain($('find').value.trim()), who = $('who').value;
  const l = records().filter((r) => (level === '0' || info(r)?.lv === +level) && (!who || info(r)?.by === who) && (!q || q.split(/\s+/).every((w) => plain(`${r.title} ${byline(r)}`).includes(w))));
  if (!q) l.sort((a, b) => (info(a)?.lv || 0) - (info(b)?.lv || 0) || a.title.localeCompare(b.title, 'fr', { numeric: true }));
  const ids = l.map((r) => r.id);
  $('count').textContent = l.length > 1 ? `${l.length} morceaux` : l.length ? '1 morceau' : 'Rien à ce nom. Si tu as la partition en MIDI, ajoute-la dans « À moi ».';
  $('found').replaceChildren(el('ul', { className: 'tiles grid' }, ...l.map((r) => tile(r, ids))));
}
$('find').oninput = find;
void setLevel;
$('credits').append(...CATALOG.filter((p) => p.typ).map((p) => el('li', { textContent: `${p.title}, ${p.by} : gravure ${p.typ}, ${p.lic}. Peinture : ${p.art}.` })), ...CATALOG.filter((p) => !p.typ).map((p) => el('li', { textContent: `${p.title} : arrangement Lexo Piano. Peinture : ${p.art}.` })));
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
function drawWeek() {
  const days = prefs.get('days', {}), now = new Date(), list = [];
  let min = 0;
  for (let i = 6; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i), s = days[dayKey(d)] || 0; min += s; list.push(el('li', { textContent: 'DLMMJVS'[d.getDay()], className: s >= 30 ? 'on' : '' })); }
  $('week').hidden = min < 60;
  $('week-line').textContent = `${Math.round(min / 60)} min cette semaine`;
  $('days').replaceChildren(...list);
}

async function importFiles(files) {
  let last = null;
  for (const f of files) {
    let rec;
    if (/\.json$/i.test(f.name)) { await takeBackup(f); continue; }
    try {
      let data;
      try { data = await f.arrayBuffer(); } catch { throw new Error('le téléphone n’arrive pas à l’ouvrir. S’il est dans iCloud, ouvre-le une fois dans Fichiers pour le télécharger, puis réessaie.'); }
      if (!data.byteLength) throw new Error('il est vide. Télécharge-le de nouveau.');
      const head = String.fromCharCode(...new Uint8Array(data.slice(0, 5)));
      if (head.startsWith('%PDF') || /^image\//.test(f.type)) { await ask({ title: 'C’est l’image de la partition', text: `« ${f.name} » montre la partition, mais l’application a besoin des notes elles-mêmes. Télécharge la version MIDI (.mid) du même morceau : sur MuseScore, elle est dans le même menu que le PDF.`, no: null }); continue; }
      if (/\.msc[zx]$/i.test(f.name)) throw new Error('c’est le format interne de MuseScore. Choisis plutôt MIDI ou MusicXML au téléchargement.');
      const kind = head.startsWith('MThd') || head.startsWith('RIFF') ? 'mid' : 'xml';
      if (kind === 'xml' && !head.startsWith('PK') && !/[<\ufeff]|ÿþ|þÿ|ï»¿/.test(head)) throw new Error('ce n’est ni du MIDI ni du MusicXML.');
      const raw = await parse(kind, data), song = buildSong(raw);
      if (!song.notes.length) throw new Error('il ne contient aucune note de piano.');
      let title = f.name.replace(/\.[^.]+$/, '').replace(/^[0-9a-f]{8}-/, '').replace(/[_-]+/g, ' ').trim() || 'Sans titre';
      title = title.charAt(0).toUpperCase() + title.slice(1);
      rec = { id: `s${Date.now()}${Math.floor(Math.random() * 1e4)}`, title, kind, data, added: Date.now(), stats: {}, opt: {} };
    } catch (e) { await ask({ title: 'Je n’ai pas pu lire ce fichier', text: `« ${f.name} » : ${e.message}`, no: null }); continue; }
    // l'enregistrement peut échouer (navigation privée) : le morceau reste jouable
    if (!(await store.put(rec))) await ask({ title: 'Morceau ajouté pour cette fois', text: 'Ton navigateur refuse de l’enregistrer, sans doute parce que la navigation est privée. Tu peux le jouer maintenant, mais il faudra l’ajouter de nouveau la prochaine fois.', no: null });
    last = rec;
  }
  await home();
  if (last && files.length === 1) openSong(last);
}

// --- sauvegarde et installation -------------------------------------------------------
async function takeBackup(f) {
  try {
    const n = await store.restore(await f.text());
    models.clear(); await home();
    await ask({ title: n ? 'C’est repris' : 'Tout est déjà là', text: n ? `${n} morceau${n > 1 ? 'x' : ''} et tes progrès ont retrouvé leur place.` : 'Cet appareil a déjà une version plus récente de chaque morceau.', no: null });
  } catch (e) { await ask({ title: 'Je n’ai pas pu lire cette sauvegarde', text: e instanceof SyntaxError ? 'Le fichier est abîmé ou ce n’est pas le bon.' : e.message, no: null }); }
}
$('restore').onclick = () => $('file').click();
$('backup').onclick = async () => {
  const text = store.backup(), filename = 'lexo-piano-sauvegarde.json', done = () => ask({ title: 'Sauvegarde prête', text: 'Garde ce fichier. Sur l’autre appareil, ouvre Lexo Piano, onglet « À moi », et touche « Reprendre une sauvegarde ».', no: null });
  try {
    const d = await window.claude?.use?.('downloads');
    if (d) { await d.save({ filename, data: text }); return void done(); }
    const file = new File([text], filename, { type: 'application/json' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return void done(); }
    const a = el('a', { href: URL.createObjectURL(file), download: filename });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    done();
  } catch (e) { if (!/abort|declin|cancel/i.test(`${e.name} ${e.code} ${e.message}`)) ask({ title: 'La sauvegarde n’est pas partie', text: 'Ce navigateur a refusé de créer le fichier. Réessaie dans Safari ou Chrome.', no: null }); }
};
// installer sur l'écran d'accueil : seulement hors de Claude, et tant que ce n'est pas fait
let installer = null;
const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function offerInstall() {
  const here = window.claude || window !== top || navigator.standalone || matchMedia('(display-mode: standalone)').matches || prefs.get('noinstall', false);
  $('install').hidden = !!here || !(installer || apple);
  $('install-go').hidden = !installer;
  $('install-line').textContent = installer ? 'Une icône comme pour les autres applications, en plein écran, même sans internet.' : 'Dans Safari, touche le bouton Partager (le carré avec une flèche), puis « Sur l’écran d’accueil ». Tu auras une icône, le plein écran, et ça marche sans internet.';
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e; offerInstall(); });
addEventListener('appinstalled', () => { installer = null; $('install').hidden = true; });
$('install-go').onclick = async () => { const i = installer; installer = null; await i?.prompt(); offerInstall(); };
$('install-no').onclick = () => { prefs.set('noinstall', true); offerInstall(); };

// --- page d'un morceau -------------------------------------------------------------
function show(id) { for (const m of ['home', 'song', 'practice']) $(m).hidden = m !== id; $('nav').hidden = id !== 'home'; document.body.classList.toggle('lib', id === 'home'); if (id !== 'practice') scrollTo(0, 0); }

async function openSong(rec, keep = false) {
  let m;
  try { m = await modelOf(rec); } catch (e) { ask({ title: 'Je n’ai pas pu ouvrir ce morceau', text: e.message, no: null }); return; }
  S.rec = rec; S.model = m;
  if (!keep) { rec.used = Date.now(); save(); }
  try { sessionStorage.setItem('lexo.open', rec.id); } catch { /* sans importance */ }
  const n = m.coach.next();
  S.sel = n.whole ? Math.min(S.sel, m.coach.passages.length - 1) : n.p.i;
  if (!keep) S.sel = n.whole ? 0 : n.p.i;
  show('song');
  songPage();
}
const VERSIONS = { easy: 'La mélodie et une basse simple. Idéal pour commencer un morceau trop dur.', medium: 'Deux notes au plus par main.', full: 'Toutes les notes de la partition.' };
function songPage() {
  const { model: m, rec } = S, c = m.coach, p = c.passages[S.sel], n = c.next(), learned = c.toLearn().filter((x) => c.complete(x)).length, all = c.toLearn().length;
  $('song-title').textContent = rec.title;
  $('song-line').textContent = n.whole ? 'Tu connais tous les passages. Bravo !' : learned ? `${learned} passage${learned > 1 ? 's' : ''} sur ${all} appris, ${pct(m)} % du morceau` : all > 1 ? `${all} petits passages à apprendre, un par un` : 'Un seul petit passage à apprendre';
  $('song-gauge').style.setProperty('--p', `${pct(m)}%`);
  $('song-by').textContent = info(rec) ? `${info(rec).by}, ${LEVELS[info(rec).lv].toLowerCase()}, ${clock(m.song.duration)}` : clock(m.song.duration);
  setBg($('song-bg'), rec);
  $('add-cover').hidden = !!rec.cover || rec.kind === 'ex';
  setVersion(m.level); $('level-line').textContent = VERSIONS[m.level];
  map($('song-segs'), m, S.sel);
  $('p-title').textContent = `Passage ${S.sel + 1}`;
  const twin = p.same !== null;
  $('p-line').textContent = (p.a === p.b ? `Mesure ${p.a + 1}` : `Mesures ${p.a + 1} à ${p.b + 1}`) + (twin ? `, comme le passage ${p.same + 1}` : p.hard === 2 ? ', un des plus durs' : '');
  $('p-prev').disabled = S.sel === 0; $('p-next').disabled = S.sel === c.passages.length - 1;
  const now = c.stepFor(p), full = c.complete(p);
  $('steps').replaceChildren(...c.steps(p).map((s) => {
    const done = c.isDone(p, s), st = STEPS[s], g = GOAL[s] && Math.max(c.rate(p, s), Math.min(GOAL[s], c.rate(p, s) + 0.3));
    const b = el('button', { type: 'button' }, badge(s, done), el('span', {}, el('b', { textContent: st.name }), el('small', { textContent: st.why })), el('em', { textContent: done ? '' : g ? `${beats(m, p, c.rate(p, s))} → ${beats(m, p, g)}` : `${c.minutes(p, s)} min` }));
    if (g && !done) b.lastChild.setAttribute('aria-label', `de ${beats(m, p, c.rate(p, s))} à ${beats(m, p, g)} battements par minute`);
    b.dataset.s = s;
    b.onclick = () => startStep(p, s);
    return el('li', { className: done ? 'done' : s === now && !full ? 'now' : '' }, b);
  }));
  const mine = !n.whole && c.root(p).i === n.p.i, set = (t, on, why) => { $('go').textContent = t; $('go').onclick = on; $('go-why').textContent = why; };
  if (n.whole) set('Jouer le morceau en entier', () => startWhole(), 'Du début à la fin. Je t’attends à chaque note.');
  else if (full && n.section && S.sel >= n.section.a && S.sel <= n.section.b) set(nextName(n), () => startNext(n), 'Tu connais chacun de ces passages. Les jouer à la suite prépare le morceau entier.');
  else if (full && n.review && !mine) set(nextName(n), () => startNext(n), 'C’est le bon moment : le rejouer juste avant de l’oublier le fixe pour de bon.');
  else if (full && !(mine && n.review)) set(`Aller au passage ${n.p.i + 1}`, () => { S.sel = n.p.i; songPage(); }, 'Ce passage est appris. Touche une étape pour la refaire.');
  else if (mine && n.review) set('Réviser ce passage', () => startStep(p, 'tempo'), 'C’est le bon moment : le rejouer juste avant de l’oublier le fixe pour de bon.');
  else set(STEPS[now].go, () => startStep(p, now), `${STEPS[now].why} Environ ${c.minutes(p, now)} min.`);
  // le lendemain, on commence par l'endroit qui accrochait
  const w = c.warm(), first = w && mine && !n.whole;
  $('go-other').hidden = !first;
  if (first) {
    const seen = () => { c.data.warm = new Date().toDateString(); save(); };
    set(`Commencer par la mesure ${w.spot.m + 1}`, () => { seen(); startSpot(w.p, w.spot); }, `La dernière fois, ça accrochait là${w.p.R && w.p.L ? `, ${HANDS[w.spot.hand]}` : ''}. ${explain(reason(m.song, w.spot))[0]}`);
    $('go-other').onclick = () => { seen(); songPage(); };
  }
  const weak = c.weak();
  $('weak').hidden = !weak.length;
  $('weak-list').replaceChildren(...weak.map((w) => { const b = el('button', { type: 'button' }, el('b', { textContent: `Mesure ${w.spot.m + 1}${w.p.R && w.p.L ? `, ${HANDS[w.spot.hand]}` : ''}` }), el('small', { textContent: explain(reason(m.song, w.spot)).join(' ') })); b.onclick = () => { S.sel = w.p.i; startSpot(w.p, w.spot); }; return el('li', {}, b); }));
  peek(p, STEPS[now].hand || 'both');
}
// battements par minute à cette vitesse, dans l'unité de temps de la mesure
function beats(m, p, rate) { const me = m.song.measures[p ? p.a : 0]; return Math.round(60 / (m.song.toSec(me.beat + m.song.pulse(me)) - m.song.toSec(me.beat)) * rate); }

// aperçu : les premières mesures du passage, gravées
let peekView = null;
function peek(p, hands) {
  if (!p) return;
  peekView ??= new View($('peek'));
  const song = S.model.song, v = peekView, z = song.measures[p.b];
  v.mode = 'sheet'; v.bare = [song.measures[p.a].beat, z.beat + z.len];
  v.setSong(song); v.resize();
  const t = song.measures[p.a].t;
  v.draw({ pos: t, startT: 0, endT: song.duration, playing: false, opt: { mode: 'peek', hands, loop: null, range: v.bare }, state: new Map(), pressed: new Map(), steps: [], sound: [] });
  $('peek').onclick = () => $('go').click();
}
$('p-prev').onclick = () => { S.sel--; songPage(); };
$('p-next').onclick = () => { S.sel++; songPage(); };
$('add-cover').onclick = () => $('photo').click();
$('photo').onchange = async (e) => {
  const f = e.target.files[0], rec = S.rec;
  e.target.value = '';
  if (!f || !rec) return;
  try { rec.cover = await fromPhoto(f); } catch { ask({ title: 'Je n’arrive pas à lire cette image', text: 'Essaie avec une photo ou une capture d’écran de la pochette.', no: null }); return; }
  save(rec); songPage(); coverRow();
};
function coverRow() { $('cover-now').src = coverOf(S.rec); $('cover-reset').hidden = !S.rec.cover; }
$('cover-pick').onclick = () => $('photo').click();
$('cover-reset').onclick = () => { delete S.rec.cover; save(); songPage(); coverRow(); };
async function leaveSong() { S.rec = null; try { sessionStorage.removeItem('lexo.open'); } catch { /* sans importance */ } show('home'); await home(); }
$('song-back').onclick = leaveSong;
$('hear').onclick = () => { S.queue = null; listenTo(S.rec, 'song'); };
$('free').onclick = () => startFree('learn');

async function relevel(o) { const { rec } = S; Object.assign(rec.opt, o); save(); S.model = await modelOf(rec); const n = S.model.coach.next(); S.sel = n.whole ? 0 : n.p.i; songPage(); }
const setVersion = seg('level-seg', 'full', (v) => relevel({ level: v }));
$('song-gear').onclick = async () => {
  const { rec, model: m } = S;
  coverRow();
  $('trackrows').replaceChildren(...m.raw.tracks.map((t, i) => {
    const s = el('select', { id: `trk-${i}` });
    for (const [v, n] of [['R', 'Main droite'], ['L', 'Main gauche'], ['auto', 'Séparer les mains'], ['none', 'Ne pas jouer']]) s.add(new Option(n, v, false, m.tracks[i] === v));
    s.onchange = () => { const tr = [...S.model.tracks]; tr[i] = s.value; if (tr.every((x) => x === 'none')) { s.value = S.model.tracks[i]; return; } relevel({ tracks: tr }); };
    return el('label', { className: 'trk' }, el('span', { textContent: `Portée ${i + 1}, ${t.notes.length} notes` }), s);
  }));
  $('song-admin').hidden = rec.kind === 'ex';
  await sheet($('songset'));
};
$('rename').onclick = async () => { $('songset').close(); const v = await ask({ title: 'Renommer le morceau', input: S.rec.title, ok: 'Renommer' }); if (v) { S.rec.title = v; save(); songPage(); } };
async function removeSong(rec) { if (await ask({ title: `Supprimer « ${rec.title} » ?`, text: 'Le morceau et tes progrès seront effacés.', ok: 'Supprimer' })) { models.delete(rec.id); await store.del(rec.id); leaveSong(); } }
$('remove').onclick = () => { $('songset').close(); removeSong(S.rec); };

// --- séances ------------------------------------------------------------------------
const eng = new Engine(piano, {
  state: refreshPlay,
  wrong: (midi, step) => { if (step && settings.source === 'midi') say(`${noteName(midi)} : ce n’est pas la bonne touche`, 900); },
  hold: () => say('Je t’attends. Reprends à la note qui touche le clavier.', 0),
  judge: () => { if ($('say').textContent.startsWith('Je t’attends')) hush(); },
  end: finished,
});
const noteName = (m) => nameFr(spell(m, eng.song ? eng.song.measures[eng.song.measureAt(eng.song.toBeat(Math.max(0, eng.pos)))].fifths : 0));

function enter(run) {
  S.run = run; clearTimeout(S.auto); eng.pressed.clear();
  const m = S.model;
  $('title').textContent = run.title;
  $('freebar').hidden = $('strip').hidden = !run.free;
  $('player').hidden = $('seekrow').hidden = !run.concert;
  $('controls').hidden = $('source').hidden = !!run.concert;
  $('drill').hidden = !run.drill; $('judge').hidden = true;
  $('model').style.visibility = run.mode === 'listen' ? 'hidden' : '';
  show('practice');
  view.mode = settings.view; view.names = settings.names; view.fingers = settings.fingers;
  view.labels = !run.concert; view.hands = run.hands;
  if (eng.song !== m.song || view.song !== m.song) { view.setSong(m.song); eng.load(m.song); }
  view.setScene(null);
  picture(m.rec).then((i) => { if (S.run === run) view.setScene(i); }, () => {});
  eng.pause();
  eng.set({ mode: run.mode, hands: run.hands, rate: run.rate, loop: null, range: run.range || null, once: !run.free, flow: !!run.flow, accomp: !!run.free && settings.source !== 'mic' && settings.accomp, soft: false, metro: run.audition ? settings.tick : settings.metro });
  eng.refresh(); eng.seek(eng.startT);
  focusAt = -1;
  view.setFocus(run.p ? m.song.notes.filter((n) => n.m >= run.from.a && n.m <= run.from.b && (run.hands === 'both' || n.hand === run.hands)) : null);
  view.resize(); sizeStrip(); showRate(); showSource(); showDrill(); refreshPlay();
  if (run.free) { setMode(run.mode); setHands(run.hands); }
  if (run.tip) say(run.tip, 0); else hush();
  // l'exercice démarre tout seul, après la consigne : rien à toucher
  if (!run.concert && !run.free && run.mode !== 'listen' && settings.source !== 'self') follow(1200);
}
function startStep(p, step, extra = {}) {
  const m = S.model, c = m.coach, q = c.passages[S.sel] && c.root(c.passages[S.sel]) === c.root(p) ? c.passages[S.sel] : p;
  const st = STEPS[step], hands = st.hand || 'both', mode = step === 'listen' ? 'listen' : 'learn';
  const from = step === 'link' && q.i ? { ...q, a: c.passages[q.i - 1].a } : q; // enchaîner : on part du passage d'avant
  const drill = step === 'listen' ? null : new Drill(m.song, from, step, { rate: c.rate(q, step), zoom: extra.zoom, spot: extra.spot, review: c.isDone(q, step) });
  const a = m.song.measures[from.a], z = m.song.measures[from.b];
  S.sel = q.i;
  enter({ p: q, from, step, mode, hands, drill, flow: drill?.flow && !drill.task, range: drill ? drill.range : [a.beat, z.beat + z.len], rate: drill ? drill.rate : 1, title: innerWidth < 600 && st.short ? st.short : st.name, tip: extra.tip || st.tip });
  if (drill?.task) block();
}
const HANDS = { R: 'main droite', L: 'main gauche', both: 'les deux mains' };
// retravailler tout de suite un endroit précis
function startSpot(p, spot, asked) {
  S.sel = p.i;
  const two = p.R && p.L, step = spot.hand !== 'both' ? spot.hand : two ? 'both' : p.R ? 'R' : 'L';
  startStep(p, step, { spot, tip: `Mesure ${spot.m + 1}, ${HANDS[spot.hand]}${asked ? '.' : ' : c’est là que ça accrochait.'} ${asked ? 'On ne travaille que ça.' : explain(reason(S.model.song, spot)).join(' ')}` });
}
// en entier, le morceau attend la personne. L'audition, où il n'attend pas, ne vient que si elle la demande
function startWhole(audition) {
  const c = S.model.coach, r = Math.min(1, S.rec.stats.whole || c.pace(0, c.passages.length - 1, 0.7));
  enter({ whole: true, audition, flow: !audition, step: 'whole', mode: audition ? 'play' : 'learn', hands: 'both', rate: r, title: S.rec.title, tip: audition ? 'Comme en audition : le morceau avance sans t’attendre. Joue quand tu veux.' : 'Le morceau en entier. Je t’attends toujours à chaque note.' });
}
// quatre passages d'un trait, un peu plus lentement que chacun d'eux
function startSection(s) {
  const c = S.model.coach, need = c.pace(s.a, s.b, GOAL.section), a = c.passages[s.a], z = S.model.song.measures[c.passages[s.b].b];
  enter({ section: s, need, flow: true, step: 'section', mode: 'learn', hands: 'both', rate: need, range: [S.model.song.measures[a.a].beat, z.beat + z.len], title: innerWidth < 600 ? `Passages ${s.a + 1} à ${s.b + 1}` : nextName({ section: s }), tip: 'Tu connais chaque passage. Joue-les à la suite. Je t’attends toujours à chaque note.' });
}
// où on en est dans l'étape : les fragments, ou les paliers de tempo
function showDrill() {
  const run = S.run, d = run?.drill;
  if (!d) return;
  const dots = [];
  $('skip').textContent = d.right ? 'Je le sais' : 'Passer';
  if (d.task) {
    const t = d.task, both = run.p.R && run.p.L;
    $('drill-line').textContent = `Mesure ${t.m + 1}, ${t.hand === 'both' ? (both ? 'deux mains' : 'l’endroit difficile') : HANDS[t.hand]}`;
    d.side.forEach((_, i) => dots.push(i ? '' : 'now'));
    $('dots').replaceChildren(...dots.map((c) => el('i', { className: c })));
    $('drill').classList.add('spot');
    return;
  }
  $('drill').classList.remove('spot');
  if (d.flow) {
    $('drill-line').textContent = 'Je t’attends à chaque note';
    for (let r = Math.min(d.start, d.rate); r <= d.goal + 0.001; r += 0.1) dots.push(r < d.rate - 0.001 ? 'ok' : r < d.rate + 0.099 ? 'now' : '');
  } else if (d.stage === 'parts') {
    const s = eng.song, a = s.measureAt(d.range[0] + 0.01) + 1, b = s.measureAt(d.range[1] - 0.1) + 1;
    $('drill-line').textContent = `Fragment ${d.k + 1} sur ${d.parts.length}, ${a === b ? `mesure ${a}` : `mesures ${a} à ${b}`}`;
    d.parts.forEach((_, i) => dots.push(i < d.k ? 'ok' : i === d.k ? 'now' : '')); dots.push('');
  } else {
    $('drill-line').textContent = d.stage === 'last' ? 'Tout le passage, d’un trait' : d.here ? 'On répète le passage' : 'Le passage en entier';
    if (d.stage === 'last') d.parts.forEach(() => dots.push('ok'));
    else for (let i = 1; i < Math.max(2, d.here + 1); i++) dots.push(i <= d.here ? 'ok' : '');
    if (d.stage === 'last' || d.here) dots.push('now'); else dots.unshift('now');
  }
  $('dots').replaceChildren(...dots.map((c) => el('i', { className: c })));
}
// « Passer » marche toujours : le fragment en cours, ou l'étape entière
$('skip').onclick = () => {
  const run = S.run, d = run.drill; eng.pause(); clearTimeout(S.auto);
  // les notes sont justes et la personne dit qu'elle les sait : c'est elle qui décide
  if (d.right) { stepDone(run.p, run.step, d.scores[d.scores.length - 1], S.last, d); return; }
  if (d.task || d.stage === 'parts') { d.skip(); goOn(d.stage === 'parts' ? 'Fragment suivant.' : 'On reprend tout le passage.'); } else stepDone(run.p, run.step, 0, null, { ...d, flow: true, tries: 9 }, 'skip');
};
// place le moteur sur le fragment ou le palier en cours
function block() {
  const run = S.run, d = run.drill, song = eng.song;
  run.flow = d.flow && !d.task;
  run.range = d.range; run.mode = 'learn'; run.hands = d.hand; run.rate = run.flow ? d.rate : 1;
  eng.set({ mode: 'learn', flow: run.flow, hands: d.hand, range: d.range, rate: run.slowed ? 0.6 : run.rate, accomp: false, metro: settings.metro });
  eng.seek(eng.startT);
  const near = song.notes.filter((n) => n.beat >= d.range[0] - 0.02 && n.beat < d.range[1] && (d.hand === 'both' || n.hand === d.hand));
  view.frame(near.length ? near : view.focus, d.hand); focusAt = -2; showRate(); showDrill();
}
// et enchaîne tout seul : pas besoin de quitter le clavier du piano
function goOn(text, ms = 1500) {
  const run = S.run;
  block(); say(text, 0);
  then(() => { if (S.run === run && !document.hidden && !eng.playing) toggle(); }, ms);
}
function startFree(mode) { enter({ free: true, mode, hands: 'both', rate: 1, title: S.rec.title }); }

// écouter un morceau entier, comme une vidéo
async function listenTo(rec, from) {
  const wait = ready(); // dans le toucher lui-même, sinon le téléphone refuse le son
  let m;
  try { m = await modelOf(rec); } catch (e) { ask({ title: 'Je n’ai pas pu ouvrir ce morceau', text: e.message, no: null }); return; }
  S.rec = rec; S.model = m;
  const run = { concert: true, from, mode: 'listen', hands: 'both', rate: S.pace || 1, title: rec.title };
  enter(run);
  $('seek').max = m.song.duration; $('t-end').textContent = mmss(m.song.duration); showPace();
  if (!piano.buf.size) say('Je prépare le piano…', 60000);
  await wait;
  if (S.run === run) { hush(); eng.play(); }
}
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const showPace = () => { $('pace').textContent = `×${String(S.run.rate).replace('.', ',')}`; $('pace').setAttribute('aria-label', `Vitesse : ${Math.round(S.run.rate * 100)} %`); };
function neighbour(d) { const all = records(), q = S.queue?.length > 1 && S.queue.includes(S.rec.id) ? S.queue.map((id) => all.find((r) => r.id === id)).filter(Boolean) : all, l = q, i = l.findIndex((r) => r.id === S.rec.id); return l[(i + d + l.length) % l.length]; }
$('lplay').onclick = () => toggle();
$('prev').onclick = () => { if (eng.pos > 3) eng.seek(0); else listenTo(neighbour(-1), S.run.from); };
$('next').onclick = () => listenTo(neighbour(1), S.run.from);
$('pace').onclick = () => { const l = [1, 0.75, 0.5]; S.pace = S.run.rate = l[(l.indexOf(S.run.rate) + 1) % l.length]; eng.set({ rate: S.pace }); showPace(); };
$('learn').onclick = () => { eng.pause(); hush(); S.run = null; openSong(S.rec); };
let scrub = null;
$('seek').oninput = (e) => { scrub ??= eng.playing; if (eng.playing) eng.pause(); eng.seek(+e.target.value); };
$('seek').onchange = () => { if (scrub) eng.play(); scrub = null; };
function leavePractice() {
  clearTimeout(S.auto); $('judge').hidden = true;
  eng.pause(); if (mic.on) stopMic(); hush(); quiet();
  const run = S.run;
  S.run = null;
  if (run?.concert && run.from === 'home') { leaveSong(); return; }
  if (!run?.concert) save();
  show('song'); songPage();
}
$('back').onclick = leavePractice;

let began = 0, wakeLock = null;
function refreshPlay() {
  $('pico').setAttribute('d', eng.playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z');
  $('play').setAttribute('aria-label', eng.playing ? 'Pause' : 'Démarrer');
  $('lico').setAttribute('d', $('pico').getAttribute('d')); $('lplay').setAttribute('aria-label', eng.playing ? 'Pause' : 'Lecture');
  $('model').querySelector('span').textContent = S.run?.model ? 'Arrêter' : 'Écouter';
  if (eng.playing) { if (!S.run?.concert) began ||= Date.now(); navigator.wakeLock?.request('screen').then((l) => { wakeLock = l; }).catch(() => {}); } else {
    if (began) { const d = prefs.get('days', {}), k = dayKey(new Date()); d[k] = (d[k] || 0) + Math.min(3600, (Date.now() - began) / 1000); prefs.set('days', d); began = 0; }
    wakeLock?.release().catch(() => {}); wakeLock = null;
  }
}
async function ready() { await piano.start(); if (settings.voice) piano.loading.then(prepare); if (!piano.buf.size) await Promise.race([piano.loading, new Promise((r) => setTimeout(r, 2500))]); }

async function toggle() {
  const run = S.run;
  if (!run) return;
  clearTimeout(S.auto); $('judge').hidden = true;
  if (eng.playing) { eng.pause(); if (run.model) endModel(); return; }
  quiet();
  const wait = ready();
  if (run.mode !== 'listen') { if (!(await ensureSource())) return; } else if (mic.on) stopMic();
  await wait;
  if (S.run !== run) return;
  hush();
  // sans écoute, l'application fait défiler et la personne se juge elle-même
  const mode = settings.source === 'self' && run.mode !== 'listen' ? 'follow' : run.mode;
  if (eng.opt.mode !== mode) eng.set({ mode });
  if (mode === 'follow' && run.mode === 'learn' && !run.flow && !run.slowed) { run.slowed = true; run.rate = 0.6; eng.set({ rate: 0.6 }); showRate(); }
  eng.play();
}
// écouter le modèle, puis revenir à l'exercice
async function playModel() {
  const run = S.run;
  if (run.model) { eng.pause(); endModel(); return; }
  eng.pause();
  clearTimeout(S.auto); $('judge').hidden = true;
  if (mic.on && !run.keep) stopMic();
  run.model = true; run.back = eng.pos; hush(); quiet();
  const wait = ready();
  eng.set({ mode: 'listen', rate: run.mode === 'learn' && !run.flow ? 0.8 : run.rate });
  eng.seek(run.free ? run.back : eng.startT);
  await wait;
  if (S.run === run && run.model) { eng.play(); refreshPlay(); }
}
function endModel() { const run = S.run; if (!run?.model) return; run.model = false; eng.set({ mode: run.mode, rate: run.rate }); eng.seek(run.free ? run.back : eng.startT); refreshPlay(); }
$('play').onclick = toggle;
$('model').onclick = playModel;

const setMode = seg('mode', 'learn', (v) => { S.run.flow = v === 'flow'; eng.set({ mode: 'learn', flow: S.run.flow }); });
const setHands = seg('hands', 'both', (v) => { S.run.hands = view.hands = v; eng.set({ hands: v }); view.layout(); });
function setRate(r) { r = Math.max(0.2, Math.min(1.5, Math.round(r * 20) / 20)); if (!S.run.model) { S.run.rate = r; if (S.run.flow && S.run.drill) { S.run.drill.rate = r; showDrill(); } } eng.set({ rate: r }); showRate(); }
function showRate() {
  const r = eng.opt.rate, b = beats(S.model, S.run?.p, r);
  $('rate').replaceChildren(document.createTextNode(b), el('small', { textContent: `${Math.round(r * 100)} %` }));
  $('rate').setAttribute('aria-label', `${b} battements par minute, ${Math.round(r * 100)} % de la vitesse`);
}
$('slower').onclick = () => setRate(eng.opt.rate - 0.05);
$('faster').onclick = () => setRate(eng.opt.rate + 0.05);

// --- fin d'une étape ------------------------------------------------------------------
function finished(res) {
  const run = S.run;
  if (!run) return;
  if (run.model) { const auto = run.keep; run.keep = false; endModel(); if (auto || (!run.free && settings.source !== 'self')) goOn('À toi.'); else say('À toi. Touche le bouton rond quand tu veux.', 0); return; }
  if (run.concert) {
    eng.seek(0);
    const nx = neighbour(1);
    result({ title: 'Envie de le jouer ?', line: `${S.rec.title}, ${S.model.coach.toLearn().length} passages à apprendre.`, acts: [{ label: 'Apprendre ce morceau', on: () => $('learn').onclick() }, { label: 'Réécouter', soft: true, on: toggle }, ...(nx.id !== S.rec.id ? [{ label: `Écouter ${nx.title}`, soft: true, on: () => listenTo(nx, run.from) }] : [])] });
    return;
  }
  if (run.free && (res.mode === 'listen' || !res.total)) { eng.seek(eng.startT); return; }
  if (run.mode === 'listen') { heard(); return; }
  // sans écoute : la personne juge, d'un seul toucher
  if (eng.opt.mode === 'follow') { eng.seek(eng.startT); $('judge').hidden = false; for (const b of $('judge').children) b.onclick = () => { $('judge').hidden = true; judged(+b.dataset.s, { ...res, bias: 0, per: null }); }; return; }
  judged(res.score, res);
}
function heard() {
  const { p } = S.run, c = S.model.coach;
  if (!c.isDone(p, 'listen')) { c.finish(p, 'listen'); save(); }
  const s = c.stepFor(p);
  result({ title: 'Tu l’as dans l’oreille ?', line: 'Réécoute autant que tu veux, puis commence à jouer.', acts: [{ label: STEPS[s].go, on: () => startStep(p, s) }, { label: 'Réécouter', soft: true, on: () => { eng.seek(eng.startT); toggle(); } }] });
}
// dire où ça a accroché, avec des mots simples
function where(spot, two) {
  const h = two && spot.hand !== 'both' ? `, ${HANDS[spot.hand]}` : '', n = spot.note && !/, du /.test(explain(reason(eng.song, spot))[0]) ? `, vers le ${nameFr(spot.note)}` : '';
  return { notes: `Tu as eu du mal mesure ${spot.m + 1}${h}${n}.`, slow: `Tu as hésité mesure ${spot.m + 1}${h}${n}.`, time: `Le rythme bouge un peu mesure ${spot.m + 1}${h}.` }[spot.why];
}

function judged(score, res) {
  const run = S.run, d = run.drill, c = S.model.coach;
  const again = { label: 'Refaire', soft: true, on: () => { eng.seek(eng.startT); toggle(); } };
  if (!d) {
    if (mic.on) stopMic();
    let next = null;
    const pace = res?.mode === 'learn' ? fluency(res.log)?.pace ?? 0 : 1, held = pace >= 0.7;
    if (run.whole && score >= 75 && held) { S.rec.stats.whole = Math.min(1, Math.max(S.rec.stats.whole || 0, Math.round(run.rate * 10 + 1) / 10)); save(); if (run.rate < 1) next = { label: `Encore, à ${Math.round(S.rec.stats.whole * 100)} %`, on: () => startWhole(run.audition) }; }
    if (run.section && score >= 70 && run.rate >= run.need - 0.001) { c.finishSection(run.section); save(); const n = c.next(); next = { label: nextName(n), on: () => startNext(n) }; }
    const seen = run.whole || run.section ? weakSpot(eng.song, res.log) : null, spot = seen && (score < 90 || seen.v >= 2) ? seen : null, hole = spot && c.passages.find((p) => spot.m >= p.a && spot.m <= p.b);
    if (hole) { c.remember(hole, spot, [spot.a, spot.b]); save(); }
    result({ title: score >= 90 ? 'Superbe' : score >= 70 ? 'Bien joué' : 'Ça vient', line: `${score} % de notes justes${biasText(res)}${run.whole && !run.audition && !held ? ' Rejoue-le jusqu’à ne plus chercher tes notes.' : ''}${run.section && next ? ' Ces passages tiennent ensemble.' : ''}${hole ? ` ${where(spot, true)}` : ''}`, score, acts: [...(next ? [next] : []), ...(hole ? [{ label: `Retravailler la mesure ${spot.m + 1}`, soft: !!next, on: () => { S.sel = hole.i; startSpot(hole, spot); } }] : []), ...(run.section && !next ? [{ label: 'Passer à la suite', soft: true, on: () => { c.finishSection(run.section); save(); startNext(c.next()); } }] : []), ...(run.whole && !run.audition && score >= 75 && held ? [{ label: 'Comme en audition, sans t’attendre', soft: true, on: () => startWhole(true) }] : []), { label: 'Revenir au morceau', soft: !!(next || hole), on: leavePractice }, again], auto: (next || hole) && settings.source !== 'self' ? 8 : 0 });
    return;
  }
  const { p, step } = run, spot = res?.log ? weakSpot(eng.song, res.log) : null, two = d.hand === 'both' && p.R && p.L;
  // un endroit juste avant ce passage appartient au passage précédent
  const home = spot && c.passages.find((x) => spot.m >= x.a && spot.m <= x.b);
  if (res?.log) c.remember(home || p, spot, run.range || d.range);
  S.last = res; const ease = res?.mode === 'learn' ? fluency(res.log, d.hand === 'both' && p.R && p.L) : null;
  const r = d.push(score, spot, ease), late = Math.abs(res?.bias || 0) > 0.09 ? (res.bias < 0 ? ' Tu joues un peu en avance.' : ' Tu joues un peu en retard.') : '';
  if (d.flow && r.do === 'faster') { c.reach(p, step, d.rate); save(); }
  if (r.do === 'done') { stepDone(p, step, score, res, d, r.soft ? 'soft' : null); return; }
  if (res?.log) save();
  if (r.do === 'model') { run.keep = true; block(); say('Écoute-le encore une fois.', 0); then(() => { if (S.run === run) playModel(); }, 600); return; }
  goOn({
    spot: spot && `${where(spot, two)} ${explain(reason(eng.song, spot)).join(' ')}`,
    wide: 'Bien. Maintenant, avec un peu d’avant et d’après.',
    join: d.task ? 'Bien. Au même endroit, avec les deux mains.' : 'Maintenant, tout le passage.',
    back: 'L’endroit est réparé. On reprend tout le passage.', leave: 'On laisse reposer, on y reviendra. On reprend le passage.',
    split: 'On le prend par petits bouts.', next: 'Fragment suivant.', again: `Encore une fois.${late}`, more: 'Les notes y sont. Encore une fois, pour les avoir dans les doigts.',
    faster: 'Propre ! On accélère un peu.', slower: 'On ralentit un peu.',
  }[r.do], r.do === 'spot' ? 4800 : ['split', 'join', 'wide', 'back', 'leave', 'more'].includes(r.do) ? 2600 : 1500);
}

const PRAISE = ['Bien joué', 'Bravo', 'Superbe', 'Très beau'];
function stepDone(p, step, score, res, d, how) {
  const c = S.model.coach, was = c.complete(p), stop = { label: 'C’est tout pour aujourd’hui', soft: true, on: leavePractice };
  const alone = settings.source !== 'self', num = p.i + 1;
  if (how && !was && c.putAside(p, step)) {
    // on ne s'acharne pas : le passage suivant tout de suite, celui-ci revient après
    save(); eng.seek(eng.startT);
    const n = c.next();
    startNext(n, { tip: n.back ? `On laisse le passage ${num} pour l’instant. On retente le ${n.p.i + 1}.` : `On laisse le passage ${num} pour l’instant, on y reviendra. Voici le passage ${n.p.i + 1}.` });
    if (alone) follow(3200);
    return;
  }
  if (!how || was) c.finish(p, step, Date.now(), !how && d.tries <= 2);
  const got = c.learnFrom(p, step, { score, tries: d.tries, hes: res?.hes, log: res?.log }, d.flow);
  if (d.flow && !how) { const g = c.get(p); (g.v ??= {})[step] = step === 'tempo' && was ? Math.max(g.v[step] || 0, d.rate) : d.rate; }
  save(); eng.seek(eng.startT);
  const n = c.next();
  if (c.complete(p)) {
    if (!alone && mic.on) stopMic();
    const left = c.toLearn().filter((x) => !c.complete(x)).length;
    result({ title: was ? 'Révision faite' : 'Passage appris !', line: n.whole ? 'Tu as vu tout le morceau. Joue-le en entier.' : n.back ? `On revient au passage ${n.p.i + 1}, laissé de côté tout à l’heure.` : was ? 'Ce passage tient bien.' : `Tu as fait ${pct(S.model)} % du morceau. ${left > 1 ? `Encore ${left} passages.` : 'Encore un passage.'}`, auto: alone ? 6 : 0, acts: [{ label: nextName(n), on: () => { startNext(n); if (alone) follow(); } }, { label: 'Refaire', soft: true, on: () => startStep(p, step) }, stop] });
    return;
  }
  // la suite part toute seule, sans fenêtre à fermer
  const s = c.stepFor(p), text = `${how ? '' : `${PRAISE[Math.floor(Math.random() * PRAISE.length)]}. `}${whyNext(step, s, got)}`;
  startStep(p, s, { tip: text });
  if (alone) follow(2600);
}
function follow(ms = 1800) { const run = S.run; then(() => { if (S.run === run && !eng.playing && !document.hidden && !document.querySelector('dialog[open]')) toggle(); }, ms); }
function whyNext(step, s, got) {
  if (got.skipped) return `Sans une hésitation ! ${s === 'L' ? 'Main gauche maintenant.' : s === 'both' ? 'Les deux mains maintenant.' : 'On continue.'}`;
  return { R: 'Main droite.', L: 'Main gauche maintenant.', Rt: STEPS.Rt.tip, Lt: STEPS.Lt.tip, both: 'Les deux mains maintenant.', tempo: STEPS.tempo.tip, link: 'On le colle au passage d’avant.' }[s] || '';
}
const biasText = (r) => (r && r.mode === 'play' && Math.abs(r.bias) > 0.07 ? (r.bias < 0 ? ', un peu en avance sur le temps.' : ', un peu en retard sur le temps.') : '.');

function result({ title, line, acts = [], score, auto = 0 }) {
  clearTimeout(S.auto);
  $('r-title').textContent = title; $('r-line').textContent = line;
  const d = $('result'), v = score ?? pct(S.model);
  $('r-medal').hidden = !!S.run?.concert;
  $('r-medal').dataset.t = `${v} %`; $('r-medal').style.setProperty('--p', `${v}%`);
  $('r-act').replaceChildren(...acts.map((a) => { const b = el('button', { type: 'button', className: a.soft ? 'soft' : 'big wide', textContent: a.label }); b.onclick = () => { clearTimeout(S.auto); d.close(); a.on(); }; return b; }));
  d.showModal();
  const b = $('r-act').firstChild;
  if (auto) { b.classList.add('count'); b.style.setProperty('--s', `${auto}s`); then(() => { if (d.open && !document.hidden) b.click(); }, auto * 1000); }
  guide(`${title.replace(/[ !?.]+$/, '')}. ${line}${auto && acts[0] ? ` On continue : ${acts[0].label}.` : ''}`);
}
$('result').addEventListener('cancel', (e) => { e.preventDefault(); clearTimeout(S.auto); $('result').close(); leavePractice(); });

// --- entrées : micro, câble, écran, ou sans écoute ------------------------------------------
const touch = new Map();
let checking = false;
// pendant l'exercice, seule la bonne note compte : le nom des autres sons n'aide pas, et se trompe quand on parle
const mic = new MicInput(piano, () => eng.expected(), (m, late) => eng.noteOn(m, 'mic', late), (m) => { if (checking) heardIt(m); });
let plugged = 0;
const midi = new MidiInput((n) => { if (checking) { heardIt(n); return; } eng.noteOn(n, 'midi'); }, (n) => eng.noteOff(n), (names) => {
  if (settings.source === 'midi' && plugged && !names.length && eng.playing && !S.run?.concert) { eng.pause(); say('Ton piano s’est débranché. Rebranche le câble, puis touche le bouton rond.', 0); }
  if (!plugged && names.length && settings.source === 'midi' && !$('practice').hidden && !eng.playing) say('Ton piano est branché. Touche le bouton rond.', 2600);
  plugged = names.length; showSource();
  if (checking === 'cable') cableLine();
});
function heardIt(n) { $('heard-note').textContent = nameFr(spell(n)); $('check-line').textContent = 'Je t’entends bien. Essaie une autre note, ou continue.'; $('heard').style.setProperty('--v', '100%'); }
async function checkNote(cable) {
  checking = cable ? 'cable' : 'mic'; $('heard-note').textContent = '…'; $('heard').style.setProperty('--v', '0%');
  $('check-blue').hidden = !(cable && window.midiweb?.bluetoothMIDIAvailable);
  $('check-line').textContent = 'J’écoute…';
  $('check-how').textContent = 'Pose l’appareil sur le piano ou juste à côté. Je dois reconnaître la note.';
  if (cable) cableLine();
  await sheet($('check')); checking = false;
}
// l'état du câble, en direct : on voit tout de suite si le piano arrive
function cableLine() {
  const on = midi.names[0];
  $('check-how').textContent = on ? 'N’importe quelle touche : son nom doit s’afficher aussitôt.' : 'Allume le piano et branche le câble dans sa prise « USB to Host ». Il apparaîtra ici tout seul.';
  $('check-line').textContent = on ? `${on} est branché. J’attends une note…` : 'Aucun piano pour l’instant.';
}
$('check-blue').onclick = () => { window.midiweb?.openBluetoothMIDI?.(); };
function stopMic() { mic.stop(); showSource(); }
// le micro s'est coupé tout seul : il se relance, et on ne parle que si ça ne suffit pas
const LOST = 'Le micro s’est coupé. Touche l’écran pour le relancer.';
mic.onLost = () => { if (!$('practice').hidden) say(LOST, 60000); };
mic.deaf = speaking;
mic.since = () => (eng.playing ? eng.since : -9);
mic.onBack = () => { if ($('say').textContent === LOST) hush(); };
addEventListener('pointerup', () => { if (mic.on && mic.tries > 0) { piano.ctx.resume().catch(() => {}); mic.revive(true); } });

const SOURCES = {
  mic: ['Sur mon piano, au micro', 'Pose l’appareil sur le piano : je t’écoute jouer.', '#ff6f8b', 'Micro'],
  midi: ['Sur mon piano, avec un câble', 'Piano numérique relié en USB. C’est le plus précis.', '#5cb3ff', 'Câble'],
  touch: ['Sur l’écran', 'Pour essayer sans piano, avec les doigts.', '#57dba0', 'Écran'],
  self: ['Sans m’écouter', 'La partition défile, et tu dis toi-même si c’était bien.', '#fbf7ef', 'Sans écoute'],
};
function showSource() {
  const s = settings.source || 'mic', live = (s === 'mic' && mic.on) || (s === 'midi' && midi.names.length > 0);
  $('source-ico').setAttribute('d', ICON[s]); $('source-name').textContent = SOURCES[s][3];
  $('source').classList.toggle('live', live);
  $('source').setAttribute('aria-label', `Façon de jouer : ${SOURCES[s][0]}`);
}
async function chooseSource() {
  let picked = null;
  $('choices').replaceChildren(...['midi', 'mic', 'touch', 'self'].map((k) => [k, SOURCES[k]]).map(([k, [t, d, color]]) => {
    const i = el('i', {}, svg(ICON[k])); i.style.background = color;
    const b = el('button', { type: 'button' }, i, el('span', {}, el('b', { textContent: t }), el('small', { textContent: d })));
    b.dataset.k = k;
    // le micro et le câble doivent être demandés dans le toucher lui-même
    b.onclick = () => { if (k === 'midi' && !midiSupported()) { $('input').close('no'); noCable(); return; } picked = k; settings.source = k; saveSettings(); $('input').close('ok'); };
    return b;
  }));
  await sheet($('input'));
  if (!picked) return false;
  showSource();
  if (!(await openSource())) return false;
  if (settings.source === 'mic' || (settings.source === 'midi' && !midi.seen)) await checkNote(settings.source === 'midi');
  return true;
}
// Safari refuse les pianos branchés : dire quoi faire plutôt que de cacher le choix
const SITE = 'https://batvandenbussche-cloud.github.io/Lexo1311/';
const isApple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && 'ontouchend' in document);
function noCable() {
  if (!isApple) { ask({ title: 'Le câble ne marche pas dans ce navigateur', text: 'Ouvre Lexo Piano dans Chrome ou Edge, avec le piano branché en USB : il sera reconnu.', no: null }); return; }
  $('cable-open').href = `midiweb://open-url?url=${encodeURIComponent(`${SITE}?cable`)}&fullscreen=1`;
  sheet($('cable'));
}
async function openSource() {
  const s = settings.source;
  eng.opt.input = s === 'self' ? 'touch' : s;
  if (s === 'mic' && !mic.on) {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotAllowedError');
      await mic.start();
    } catch (e) {
      const go = await ask({ title: e.name === 'NotFoundError' ? 'Aucun micro trouvé' : 'Le micro est bloqué', text: 'Autorise-le si le navigateur te le demande. Dans l’application Claude, il reste bloqué : ouvre alors cette page dans Safari ou Chrome. En attendant, tu peux jouer sans que je t’écoute : la partition défile, et tu dis toi-même si c’était bien.', ok: 'Jouer sans écoute', no: 'Annuler' });
      if (!go) return false;
      settings.source = 'self'; eng.opt.input = 'touch';
    }
  }
  if (s === 'midi') {
    try {
      // pas encore de piano : l'écran de test l'attend, et dit quoi faire
      if (!(await midi.start()).length) { midi.seen = true; await checkNote(true); if (!midi.names.length) { midi.seen = false; return false; } }
    } catch { await ask({ title: 'Le câble est bloqué ici', text: 'Ce navigateur ou cette page n’autorise pas les pianos branchés. Utilise le micro à la place.', no: null }); settings.source = null; return false; }
  }
  showSource();
  return true;
}
// un piano déjà branché est pris d'office, la première fois
let tried = false;
async function ensureSource() {
  // dans MIDIWeb, on vient pour le câble : un ancien choix du micro ne doit pas le cacher
  if (window.midiweb && settings.source === 'mic' && !tried) { tried = true; try { if ((await midi.start()).length) { settings.source = 'midi'; saveSettings(); } } catch { /* refusé : on garde le micro */ } }
  if (settings.source) return openSource();
  if (midiSupported()) { try { if ((await midi.start()).length) { settings.source = 'midi'; saveSettings(); if (!(await openSource())) return false; await checkNote(true); return true; } } catch { /* refusé : on propose les autres façons */ } }
  return chooseSource();
}
$('source').onclick = async () => { eng.pause(); if (mic.on) stopMic(); const run = S.run; await chooseSource(); if (run && S.run === run && !run.model) eng.set({ mode: run.mode }); };

// --- clavier à l'écran et défilement au doigt --------------------------------------------------
const cv = $('cv');
cv.addEventListener('pointerdown', async (e) => {
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, k = view.keyAt(x, y);
  cv.setPointerCapture(e.pointerId);
  if (k !== null) {
    const p = piano.start();
    if (settings.source === 'touch' || !eng.playing) eng.noteOn(k, 'touch');
    touch.set(e.pointerId, { k });
    await p;
    const v = piano.note(k, 85, 0, null), t = touch.get(e.pointerId);
    if (t && t.k === k) t.v = v; else piano.release(v);
  } else if (y < view.ky) touch.set(e.pointerId, { drag: true, x, y, sheet: y < view.sh, pos: eng.pos, beat: eng.song.toBeat(eng.pos) });
});
cv.addEventListener('pointermove', (e) => {
  const t = touch.get(e.pointerId);
  if (!t?.drag) return;
  const r = cv.getBoundingClientRect(), dx = e.clientX - r.left - t.x, dy = e.clientY - r.top - t.y;
  if (!t.moved && Math.hypot(dx, dy) < 8) return;
  t.moved = true;
  eng.pause();
  eng.seek(t.sheet ? eng.song.toSec(Math.max(0, t.beat - dx / view.ppb)) : view.slide(t.pos, dy));
});
for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, (e) => {
  const t = touch.get(e.pointerId);
  touch.delete(e.pointerId);
  if (t && t.k !== undefined) { eng.noteOff(t.k); piano.release(t.v); }
  if (ev === 'pointerup' && t?.drag && !t.moved) toggle();
});

// --- bandeau des mesures (jeu libre) --------------------------------------------------------------
const strip = $('strip');
let stripDirty = true, stripDrag = null, stripPos = -1;
function sizeStrip() { const d = window.devicePixelRatio || 1; strip.width = strip.clientWidth * d; strip.height = strip.clientHeight * d; stripDirty = true; }
function drawStrip() {
  const s = eng.song, g = strip.getContext('2d'), n = s.measures.length, w = strip.width / n, h = strip.height, l = eng.opt.loop;
  g.clearRect(0, 0, strip.width, h);
  for (let i = 0; i < n; i++) { g.fillStyle = l && i >= l[0] && i <= l[1] ? '#57dba0' : '#ffffff40'; g.fillRect(i * w, h * 0.3, Math.max(1, w - (w > 5 ? 2 : 0.5)), h * 0.4); }
  const b = s.toBeat(Math.max(0, eng.pos)), m = s.measures[s.measureAt(b)];
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect((m.i + Math.min(1, (b - m.beat) / m.len)) * w - h * 0.12, h * 0.08, h * 0.24, h * 0.84, h * 0.12); g.fill();
}
const stripAt = (e) => { const r = strip.getBoundingClientRect(), n = eng.song.measures.length; return Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left) / r.width * n))); };
strip.onpointerdown = (e) => { strip.setPointerCapture(e.pointerId); stripDrag = { a: stripAt(e), x: e.clientX }; };
strip.onpointermove = (e) => { if (stripDrag && Math.abs(e.clientX - stripDrag.x) > 10) { stripDrag.moved = true; const l = [stripDrag.a, stripAt(e)].sort((a, b) => a - b); eng.set({ loop: l }); say(`En boucle : mesures ${l[0] + 1} à ${l[1] + 1}`); stripDirty = true; } };
strip.onpointerup = (e) => { if (stripDrag && !stripDrag.moved) { const m = stripAt(e), l = eng.opt.loop; if (l) { eng.set({ loop: null }); say('Boucle arrêtée'); } eng.seek(eng.song.measures[m].t); stripDirty = true; } stripDrag = null; };
strip.onpointercancel = () => { stripDrag = null; };

// --- réglages et raccourcis --------------------------------------------------------------------------
$('file').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; importFiles(f); };
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); if (!$('home').hidden && e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]); });
const inTime = () => !!S.run?.audition;
$('gear').onclick = () => {
  eng.pause(); clearTimeout(S.auto);
  seg('view-seg', settings.view, (v) => { settings.view = view.mode = v; view.layout(); saveSettings(); });
  $('voice').checked = settings.voice; $('names').checked = settings.names; $('fingers').checked = settings.fingers; $('accomp').checked = settings.accomp; $('metro').checked = inTime() ? settings.tick : settings.metro; $('vol').value = settings.vol;
  $('accomp-row').hidden = !S.run?.free;
  sheet($('settings'));
};
$('names').onchange = (e) => { settings.names = view.names = e.target.checked; view.layout(); saveSettings(); };
$('fingers').onchange = (e) => { settings.fingers = view.fingers = e.target.checked; view.layout(); saveSettings(); };
function setMetro(v) { settings[inTime() ? 'tick' : 'metro'] = v; eng.set({ metro: v }); saveSettings(); }
$('metro').onchange = (e) => setMetro(e.target.checked);
$('voice').onchange = (e) => { settings.voice = e.target.checked; saveSettings(); if (settings.voice) piano.start().then(() => speak('Je te guide à voix haute.')); else quiet(); };
attach(piano);
$('accomp').onchange = (e) => { settings.accomp = e.target.checked; if (S.run?.free) eng.set({ accomp: settings.accomp }); saveSettings(); };
$('vol').oninput = (e) => { settings.vol = +e.target.value; piano.setVolume(settings.vol); saveSettings(); };
$('vol').onchange = async () => { await ready(); piano.note(60, 90, 0, 0.8); };
$('nosound').onclick = async () => {
  await ready();
  settings.vol = Math.max(settings.vol, 1.5); piano.setVolume(settings.vol); saveSettings(); $('vol').value = settings.vol;
  [60, 64, 67, 72].forEach((m, i) => piano.note(m, 100, piano.time + i * 0.35, 1));
  await ask({ title: 'Tu entends ces quatre notes ?', text: 'Sinon : enlève le mode silencieux, monte le volume pendant que ça joue, et vérifie qu’aucun casque ou haut-parleur Bluetooth n’est connecté.', no: null });
};
addEventListener('keydown', (e) => {
  if ($('practice').hidden || document.querySelector('dialog[open]') || (e.target.closest('input,select') && !['Space', 'Escape'].includes(e.code))) return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) toggle(); } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { const s = eng.song, m = s.measures[s.measureAt(s.toBeat(eng.pos)) + (e.code === 'ArrowLeft' ? -1 : 1)]; if (m) eng.seek(m.t); }
  else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { e.preventDefault(); if (S.run?.concert) $('pace').click(); else setRate(eng.opt.rate + (e.code === 'ArrowUp' ? 0.05 : -0.05)); }
  else if (e.key === 'm') { setMetro(!eng.opt.metro); say(eng.opt.metro ? 'Métronome' : 'Sans métronome', 1200); }
  else if (e.code === 'Escape') { e.preventDefault(); leavePractice(); }
});
addEventListener('keydown', (e) => { if (e.defaultPrevented || document.querySelector('dialog[open]')) return; if (e.key === '/' && !$('home').hidden && e.target.tagName !== 'INPUT') { e.preventDefault(); goTab('all'); $('find').focus(); } else if (e.code === 'Escape' && !$('song').hidden) leaveSong(); });
addEventListener('keyup', (e) => { if (e.code === 'Space' && !$('practice').hidden && !document.querySelector('dialog[open]')) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(S.auto); quiet(); eng.pause(); if (mic.on) stopMic(); } });

// --- le prof : il explique, propose, et répond aux messages ------------------------------------------------
let resume = false;
async function profContext() {
  // sur l'accueil, il parle du dernier morceau travaillé
  const recs = records(), rec = S.rec || recs.find((r) => r.used);
  let m = null;
  try { m = rec && (S.rec === rec && S.model ? S.model : await modelOf(rec)); } catch { /* il parlera du reste */ }
  const songs = recs.map((r) => ({ id: r.id, title: r.title, by: info(r)?.by, lv: info(r)?.lv }));
  if (!m) return { songs };
  const c = m.coach, all = c.toLearn(), weak = c.weak(), n = c.next();
  return {
    songs, rec, title: rec.title, by: info(rec)?.by, song: m.song, measures: m.song.measures.length, two: c.passages.some((p) => p.R && p.L), run: !!S.run && !S.run.concert,
    weak, fixed: (c.data.ok || []).filter((x) => !weak.some((w) => w.spot.m === x.m)), started: Object.keys(c.data).some((k) => /^\d+$/.test(k) && c.data[k].u),
    pct: pct(m), learned: all.filter((p) => c.complete(p)).length, total: all.length, next: n.whole ? 'Jouer le morceau en entier' : `Continuer au passage ${n.p.i + 1}`,
  };
}
// fait ce que dit un bouton de la discussion. Rend vrai si elle se ferme
async function profDo(a, ctx, close) {
  const find = (id) => records().find((r) => r.id === id);
  if (a.do === 'speed') { setRate(eng.opt.rate + a.arg); return false; }
  if (a.do === 'set') {
    const [k, v] = a.arg;
    if (k === 'metro') setMetro(v); else { const box = $(k); box.checked = v; box.onchange({ target: box }); }
    return false;
  }
  if (a.do === 'pause') { resume = false; close(); return true; }
  if (a.do === 'import') { $('file').click(); return false; }
  resume = false; close();
  if (a.do === 'source') { await chooseSource(); return true; }
  if (a.do === 'list') { if (!$('practice').hidden) leavePractice(); if (!$('song').hidden) await leaveSong(); goTab('all'); return true; }
  if (a.do === 'open') { if (!$('practice').hidden) leavePractice(); await openSong(find(a.arg)); return true; }
  if (a.do === 'hear') { S.queue = null; await listenTo(find(a.arg), $('home').hidden ? 'song' : 'home'); return true; }
  // le reste concerne le morceau dont on parle
  if (S.rec !== ctx.rec || S.run?.concert) { if (S.run) { eng.pause(); hush(); S.run = null; } await openSong(ctx.rec, true); }
  const c = S.model.coach, p = S.run?.p || c.passages[S.sel];
  if (a.do === 'spot') startSpot(a.arg.p, a.arg.spot);
  else if (a.do === 'next') startNext(c.next());
  else if (a.do === 'again') { eng.seek(eng.startT); toggle(); }
  else if (a.do === 'model') { if (S.run && !S.run.free && S.run.mode !== 'listen') { S.run.keep = true; playModel(); } else startStep(p, 'listen'); }
  else if (a.do === 'hand') startStep(p, p[a.arg] || a.arg === 'both' && p.R && p.L ? a.arg : p.R ? 'R' : 'L');
  else if (a.do === 'measure') {
    const me = S.model.song.measures[a.arg.m], q = c.passages.find((x) => me.i >= x.a && me.i <= x.b) || p, hand = a.arg.hand && a.arg.hand !== 'both' && q[a.arg.hand] ? a.arg.hand : q.R && q.L ? 'both' : q.R ? 'R' : 'L';
    startSpot(q, { a: me.beat, b: me.beat + me.len, hand, m: me.i }, true);
  }
  return true;
}
const prof = chat({
  context: profContext, perform: profDo,
  keep(t) { const l = prefs.get('asks', []).filter((x) => x !== t); l.unshift(t); prefs.set('asks', l.slice(0, 50)); drawAsks(); },
  closed(acted) { if (resume && !acted && S.run && !eng.playing) toggle(); resume = false; if (!acted && !$('song').hidden) songPage(); },
});
function drawAsks() { const l = prefs.get('asks', []); $('asks').hidden = !l.length; $('asks-list').replaceChildren(...l.map((t) => el('li', { textContent: t }))); }
drawAsks();
$('asks-clear').onclick = () => { prefs.set('asks', []); drawAsks(); };
$('asks-copy').onclick = async () => {
  const text = prefs.get('asks', []).join('\n');
  try { await navigator.clipboard.writeText(text); $('asks-copy').textContent = 'Copié'; setTimeout(() => { $('asks-copy').textContent = 'Copier'; }, 2000); } catch { ask({ title: 'Mes demandes', text, no: null }); }
};
$('nav-prof').onclick = $('song-prof').onclick = () => prof.open();
$('ask-prof').onclick = () => { resume = eng.playing && !S.run?.model; clearTimeout(S.auto); if (S.run?.model) { eng.pause(); endModel(); } else eng.pause(); hush(); quiet(); prof.open(); };

let rz = 0;
const redraw = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { if (!$('practice').hidden) { view.resize(); sizeStrip(); } else if (!$('song').hidden && S.model) { const p = S.model.coach.passages[S.sel]; peek(p, STEPS[S.model.coach.stepFor(p)].hand || 'both'); } }); };
const ro = new ResizeObserver(() => { if (!$('practice').hidden) redraw(); });
ro.observe($('stage'));
let lastW = innerWidth;
addEventListener('resize', () => { if (innerWidth !== lastW || !$('practice').hidden) { lastW = innerWidth; redraw(); } });

// le clavier montre la mesure en cours et la suivante, pas tout le morceau : les touches restent grandes
let focusAt = -1;
function followKeys() {
  const run = S.run, s = eng.song, m = s.measureAt(s.toBeat(Math.max(0, eng.pos)) + 0.01);
  if (m === focusAt || settings.source === 'touch' && run?.p) return;
  const first = focusAt === -1, r = eng.opt.range, end = Math.min(s.measures.length - 1, m + 1);
  focusAt = m;
  const near = s.notes.filter((n) => n.m >= m && n.m <= end && (!r || (n.beat >= r[0] - 0.02 && n.beat < r[1])) && (eng.opt.hands === 'both' || n.hand === eng.opt.hands));
  if (!near.length) return;
  if (first) view.setFocus(near); else view.follow(near);
}

let lastWhere = '';
function loop() {
  requestAnimationFrame(loop);
  if (mic.on) { const v = `${Math.max(0, Math.min(100, Math.round(140 + 40 * Math.log10(mic.level + 1e-5))))}%`; $('level').style.setProperty('--v', v); if (checking) $('heard').style.setProperty('--v', v); }
  if ($('practice').hidden || !eng.song) return;
  eng.frame();
  followKeys();
  // un saut du morceau (note jouée en avance) se voit comme un glissement
  const at = eng.pos; eng.pos += eng.lag || 0; view.draw(eng); eng.pos = at;
  if (S.run?.concert) { if (scrub === null) $('seek').value = eng.pos; $('seek').style.setProperty('--p', `${100 * eng.pos / eng.song.duration}%`); const t = mmss(eng.pos); if ($('t-now').textContent !== t) $('t-now').textContent = t; }
  if (S.run?.free && (stripDirty || stripPos !== eng.pos)) { drawStrip(); stripPos = eng.pos; stripDirty = false; }
  const s = eng.song, m = s.measureAt(s.toBeat(Math.max(0, eng.pos))), w = `${S.run?.p ? `Passage ${S.run.p.i + 1}, mesure` : 'Mesure'} ${m + 1}${S.run?.p ? '' : ` sur ${s.measures.length}`}`;
  if (w !== lastWhere) $('where').textContent = lastWhere = w;
}

// --- démarrage --------------------------------------------------------------------------------------
piano.volume = settings.vol;
view.mode = settings.view;
document.fonts.load('40px Bravura', '\uE050').catch(() => {});
goTab('now'); show('home'); offerInstall();
await store.open();
await home();
document.fonts.load('700 17px Gabarito').then(() => { if (!$('home').hidden) home(); }, () => {});
let again = null;
try { again = sessionStorage.getItem('lexo.open'); } catch { /* sans importance */ }
if (again) { const r = records().find((x) => x.id === again); if (r) openSong(r); }
requestAnimationFrame(loop);
store.connect(async () => {
  models.clear();
  if (!$('home').hidden) home();
  else if (S.rec && !$('song').hidden) { const r = records().find((x) => x.id === S.rec.id); if (r) openSong(r, true); }
}).catch(() => {});
// installée, l'application garde toute la bibliothèque sur l'appareil, sans gêner le démarrage
async function keepAll() {
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  const todo = CATALOG.flatMap(({ id }) => [`assets/pieces/${id}.json`, `assets/covers/${id}.jpg`, `assets/scenes/${id}.jpg`]);
  for (const u of todo) { if (!(await caches.match(u))) await fetch(u).then((r) => r.blob()).catch(() => {}); }
}
if ('serviceWorker' in navigator && isSecureContext && window === top) navigator.serviceWorker.register('sw.js').then(() => setTimeout(() => keepAll().catch(() => {}), 4000)).catch(() => {});
// ouvert depuis le bouton « Ouvrir avec le câble » : on teste le piano tout de suite
if (/[?&]cable\b/.test(location.search) && midiSupported()) { settings.source = 'midi'; saveSettings(); midi.start().then(() => { midi.seen = true; return checkNote(true); }).catch(() => {}); }
window.lexo = { eng, view, mic, piano, S, settings, store };
