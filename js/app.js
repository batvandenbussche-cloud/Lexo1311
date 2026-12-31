import { parseMidi } from './midi-file.js';
import { parseMusicXml } from './musicxml.js';
import { buildSong, crowded, defaultHands, nameFr, spell } from './song.js';
import { Piano } from './audio.js';
import { instrument, shops, waysToPlay } from './tracks.js';
import { decode as decodeSound, isSound, knower, LIMIT, passages, record, toPiece } from './recording.js';
import { looks, shapeOf, Tape } from './airs.js';
import { isPage, open as openPages, toNotes } from './scan-pages.js';
import { MidiInput, MicInput, micTrouble, midiSupported } from './inputs.js';
import { Pitch, fromC, pitchText } from './listen.js';
import { Engine } from './engine.js';
import { View } from './view.js';
import { Coach, Drill, STEPS, GOAL, VEILS, fluency, learntIn, weakSpot } from './coach.js';
import { addFingers } from './fingers.js';
import { CATALOG } from './catalog.js';
import { decode } from './catalog-format.js';
import { info, coverOf, sceneOf, picture, fromPhoto } from './cover.js';
import * as store from './store.js';
import { explain, plain, reason } from './prof.js';
import { advise, forces } from './beauty.js';
import { compare, extract, sound } from './rhythm.js';
import { habitName, habits, learn, nextUp, tellHabit } from './profile.js';
import { exercise } from './gym.js';
import { PARTS, Session } from './session.js';
import { chat } from './chat.js';
import { attach, knows, learn as teach, preload, prepare, quiet, script, speak, speaking } from './voice.js';
import { TEXTS } from './lessons.js';
import { difficulty } from './level.js';
import { device, message, summary } from './feedback.js';
import { duo, handsOf, toRaw } from './course.js';
import { course as makeCourse } from './lesson.js';

const $ = (id) => document.getElementById(id);
const { prefs } = store;
const piano = new Piano();
const view = new View($('cv'));
view.near = () => settings.source === 'touch';
const settings = { view: 'both', names: true, fingers: true, accomp: true, metro: false, tick: true, voice: true, vol: 1.5, source: null, way: 0, fade: false, ...prefs.get('settings2', {}) };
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
  tap: 'M9.500 13V7.500a1.700 1.700 0 013.400 0V12l4.300 1.100a1.900 1.900 0 011.400 2.200L17.700 21h-7.200l-3.600-4.500a1.600 1.600 0 012.300-2.200M5.500 9.500a6 6 0 0111.500-3',
  alone: 'M3.500 3.500l17 17M10.400 10.500a2.700 2.700 0 003.700 3.800M9.300 5.900A9.600 9.600 0 0112 5.500c6.300 0 10 6.500 10 6.500a17 17 0 01-2.900 3.600M6.200 7.600A16.300 16.300 0 002 12s3.700 6.500 10 6.500a9.600 9.600 0 003.900-.800',
  gym: 'M4 9.500v5M7 7v10M7 12h10M17 7v10M20 9.500v5', heart: 'M12 20s-7.500-4.500-7.500-10A4.200 4.200 0 0112 7.200 4.200 4.200 0 0119.500 10c0 5.500-7.500 10-7.500 10z',
  mix: 'M4 7h3c5 0 5 10 10 10h3M4 17h3c1.600 0 2.700-1 3.500-2.300M13.500 9.300C14.300 8 15.400 7 17 7h3M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500',
};
function svg(d) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.append(p); return s; }
function el(tag, props = {}, ...kids) { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids); return e; }
const S = { rec: null, model: null, sel: 0, run: null, ses: null, item: null };

// --- messages ---------------------------------------------------------------
// un nombre reste avec son signe, et « joue-la » ne se coupe pas en deux : caractères invisibles, ajoutés seulement à l'affichage
const tie = (t) => String(t || '').replace(/ (?=[:;?!»%])/g, '\u00a0').replace(/« /g, '«\u00a0').replace(/(\d) (?=(min|s|h)\b)/g, '$1\u00a0').replace(/(\p{L})-(?=\p{L})/gu, '$1-\u2060');
let sayT;
function say(t, ms = 2600) { const s = $('say'); s.textContent = tie(t); s.style.top = `${(view.look === 'both' ? view.sh || 0 : 0) + 10}px`; s.classList.add('on'); clearTimeout(sayT); if (ms) sayT = setTimeout(hush, ms); else guide(t); }
// les consignes sont dites à voix haute, jamais pendant que l'on joue : le micro entendrait la voix
function guide(t) { if (settings.voice && S.run && !S.run.concert && !S.run.free && !eng.playing) speak(t); }
// fait f après ms, et après la fin de la phrase
function then(f, ms) { stopAuto(); S.soon = f; S.auto = setTimeout(() => { if (speaking()) then(f, 150); else { S.soon = null; f(); } }, ms); }
function stopAuto() { clearTimeout(S.auto); S.soon = null; }
function hush() { $('say').classList.remove('on'); }
// le temps de lire une consigne avant que ça démarre ; avec la voix, on attend de toute façon qu'elle ait fini
const reading = (t, min = 1200) => (settings.voice ? min : Math.max(min, Math.min(7000, 900 + 42 * t.length)));
function sheet(d) { if (d.open) d.close('no'); d.returnValue = 'no'; d.showModal(); return new Promise((ok) => d.addEventListener('close', () => ok(d.returnValue), { once: true })); }
async function ask({ title, text = '', ok = 'D’accord', no = 'Annuler', alt = '', input }) {
  $('a-title').textContent = title; $('a-text').textContent = text; $('a-ok').textContent = ok;
  $('a-no').hidden = !no; $('a-no').textContent = no || ''; $('a-alt').hidden = !alt; $('a-alt').textContent = alt;
  $('a-input').hidden = input === undefined; $('a-input').value = input ?? '';
  const said = await sheet($('ask'));
  if (said === 'alt') return 'alt';
  return said === 'ok' ? (input === undefined ? true : $('a-input').value.trim()) : null;
}
function seg(id, value, on) {
  const set = (v) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v); };
  for (const b of $(id).children) b.onclick = () => { set(b.dataset.v); on(b.dataset.v); };
  set(value);
  return set;
}
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d && !['result', 'rhythm'].includes(d.id)) d.close('no'); });

// --- morceaux -----------------------------------------------------------------
const models = new Map();
async function parse(kind, data) {
  if (kind === 'ear') return { ...JSON.parse(new TextDecoder().decode(data)), heard: true }; // un morceau écrit à l'écoute
  if (kind === 'scan') return JSON.parse(new TextDecoder().decode(data)); // lu sur une photo ou un PDF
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
// la difficulté, de 0 à 100 : connue d'avance pour nos morceaux, mesurée à l'ouverture pour les partitions ajoutées et les versions plus faciles
const hardness = (r) => info(r)?.d ?? r.ds?.full, played = (r) => { const all = hardness(r), l = r.opt.level || 'full', d = l === 'full' ? all : r.ds?.[l]; return d === undefined || all === undefined ? d : Math.min(d, all); }; // une version allégée n'est jamais plus dure que l'originale
// ce que la personne sait compte dans la version qu'elle joue : une version facile ne fait pas proposer les morceaux les plus durs
const ladder = (recs) => recs.map((r) => ({ id: r.id, d: r.pct ? played(r) : hardness(r), pct: r.pct || 0 }));
async function modelOf(rec) {
  const key = JSON.stringify([rec.opt.level, rec.opt.tracks, rec.u && rec.kind]), had = models.get(rec.id);
  if (had && had.key === key && had.rec === rec) { had.coach.recall(); return had; }
  const raw = had?.raw || (rec.kind === 'ex' ? await piece(rec.id) : await parse(rec.kind, rec.data));
  const tracks = rec.opt.tracks?.length === raw.tracks.length ? rec.opt.tracks : defaultHands(raw);
  const level = rec.opt.level || 'full', song = buildSong(raw, { hands: tracks, level });
  addFingers(song);
  if (rec.kind !== 'ex' || level !== 'full') (rec.ds ??= {})[level] ??= difficulty(song);
  const m = { key, rec, raw, song, tracks, level, coach: new Coach(song, rec, level, settings.way) };
  // le nouveau appris aujourd'hui dans les autres morceaux compte aussi : la journée est la même
  // l'aide de l'écran ne s'efface que si la personne le demande dans les réglages. Sans écoute, la partition défile toute seule : la cacher davantage n'aurait pas de sens
  m.coach.cap = () => (!settings.fade ? 0 : settings.source === 'self' ? 2 : 4);
  m.coach.elsewhere = (now) => records().reduce((a, r) => a + (r.id === rec.id ? 0 : learntIn(r.stats.coach?.[r.opt.level || 'full'], now)), 0);
  models.set(rec.id, m);
  return m;
}
const pic = (rec, cls = '') => { const i = el('img', { className: `cover ${cls}`, src: coverOf(rec), alt: '', decoding: 'async' }); return i; };
// une case par passage : elle se remplit à mesure qu'il est appris
function map(node, m, sel) {
  const c = m.coach;
  node.replaceChildren(...c.passages.map((p, i) => {
    const b = el('button', { type: 'button', textContent: i + 1, className: [i === sel && 'sel', p.hard === 2 && 'hard', p.same !== null && 'twin', c.heart(p) && 'heart'].filter(Boolean).join(' ') }), v = Math.round(c.progress(p) * 100);
    b.style.setProperty('--p', `${v}%`);
    b.setAttribute('aria-label', `Passage ${i + 1}, ${c.heart(p) ? 'su par cœur' : `${v} % appris`}${p.hard === 2 ? ', difficile' : ''}`);
    b.onclick = () => { S.sel = i; songPage(); document.querySelector('.next').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
    return b;
  }));
}
const clock = (s) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)}\u00a0min\u00a0${String(Math.round(s % 60)).padStart(2, '0')}`);
// si la version a changé depuis un autre appareil, pendant qu'on jouait, le pourcentage est à recalculer
const save = (rec = S.rec) => { if (!rec || rec.kind === 'gym') return null; if (S.model?.rec === rec) { if (S.model.level === (rec.opt.level || 'full')) rec.pct = pct(S.model); else delete rec.pct; } return store.put(rec); };

// le nom de la prochaine chose à faire, et comment la lancer
// sans l'option « sans l'aide de l'écran », rejouer un passage appris est une simple révision
const stepInfo = (c, s) => STEPS[s === 'alone' && !c.fades ? 'again' : s];
const nextName = (n) => (n.whole ? 'Jouer le morceau en entier' : n.section ? `Passages ${n.section.a + 1} à ${n.section.b + 1} d’un trait` : n.review ? `Réviser le passage ${n.p.i + 1}` : `Passage ${n.p.i + 1} : ${STEPS[n.step].name.toLowerCase()}`);
function startNext(n, extra) { if (n.whole) { startWhole(); return; } S.sel = n.p.i; if (n.section) startSection(n.section); else startStep(n.p, n.step, extra); }
const pct = (m) => Math.round(m.coach.total() * 100);
// une fiche venue d'un autre appareil, ou d'une ancienne version, n'a pas son pourcentage : recalculé une fois, puis gardé
const uncounted = (r) => r.pct === undefined && !!r.stats.coach;
async function recount(l) { let n = 0; for (const r of l) if (uncounted(r)) { try { r.pct = pct(await modelOf(r)); n++; store.put(r, { quiet: true }); } catch { /* affiché sans progrès */ } } return n; }

// --- accueil --------------------------------------------------------------------
const LEVELS = ['', 'Débutant', 'Facile', 'Intermédiaire', 'Avancé'];
const THEMES = [
  ['Les incontournables', ['clair-de-lune-b', 'elise', 'clair-de-lune', 'gymnopedie-1', 'nocturne-2', 'marche-turque', 'ex-prelude', 'entertainer', 'roi-montagne', 'arabesque-1', 'reverie']],
  ['Internet et TikTok', ['monkeys-spinning', 'wellerman', 'sneaky-snitch', 'ievan-polkka', 'fluffing-duck']],
  ['Films, séries et jeux', ['lac-cygnes', 'rhapsody-blue', 'skye-boat', 'drunken-sailor', 'korobeiniki', 'lacrimosa']],
  ['Que tout le monde connaît', ['bella-ciao', 'penitencier', 'cumparsita', 'korobeiniki', 'carol', 'vive-le-vent', 'cancan', 'carmen', 'cucaracha', 'saints', 'danube', 'scarborough', 'anniversaire', 'ex-ode', 'greensleeves']],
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
  for (const k of ['now', 'learn', 'all', 'mine']) $(`v-${k}`).hidden = k !== v;
  for (const b of document.querySelectorAll('.tabs [data-v]')) { if (b.dataset.v === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  scrollTo(0, 0);
}
for (const b of document.querySelectorAll('.tabs [data-v]')) b.onclick = () => goTab(b.dataset.v);
$('brand').onclick = (e) => { e.preventDefault(); goTab('now'); };
$('nav-add').onclick = () => openAdd();
const TINT = { R: 'var(--right)', Rt: 'var(--right)', L: 'var(--left)', Lt: 'var(--left)' };
const stepIcon = (s) => ({ listen: ICON.listen, R: ICON.hand, L: ICON.hand, Rt: ICON.tempo, Lt: ICON.tempo, meet: ICON.both, light: ICON.both, both: ICON.both, tap: ICON.tap, tempo: ICON.tempo, link: ICON.link, alone: ICON.alone, spot: ICON.gym, gym: ICON.gym, mix: ICON.mix, fun: ICON.heart }[s]);
function badge(s, done) { const i = el('i', {}, svg(done ? ICON.check : stepIcon(s))); if (TINT[s] && !done) i.style.setProperty('--c', TINT[s]); if (s === 'R' && !done) i.style.transform = 'scaleX(-1)'; return i; }

// --- la séance du jour ------------------------------------------------------------
// Les séances d'aujourd'hui, une par morceau : chacune se reprend là où elle en était
const today = () => new Date().toDateString();
const sessions = () => prefs.get('sessions', []).filter((k) => k.day === today());
// celle de ce morceau ; sinon la dernière qui n'est pas finie, ou la dernière faite
const kept = (id) => { const l = sessions().filter((k) => (id ? k.id === id : records().some((r) => r.id === k.id))); return l.find((k) => !k.over) || l[0] || null; };
const keepSession = () => { const k = S.ses?.save(); if (k) prefs.set('sessions', [k, ...sessions().filter((x) => x.id !== k.id)]); };
// ce qui accroche d'un morceau à l'autre. Un exercice fait hier ou aujourd'hui n'est pas proposé de nouveau
const habitsNow = () => habits(records().map((r) => r.stats.hab));
function toDrill() { const done = prefs.get('gym', {}); return habitsNow().find((h) => Date.now() - (done[`${h.kind}:${h.hand}`] || 0) > 40 * 36e5) || null; }
// les autres morceaux dont un passage est à rejouer aujourd'hui
const isDue = (r, now = Date.now()) => Object.entries(r.stats.coach?.[r.opt.level || 'full'] || {}).some(([k, g]) => /^\d+$/.test(k) && (g?.due ?? (g?.done?.tempo ? (g.u || 0) + 3 * 864e5 : Infinity)) <= now);
async function company(rec, all) {
  const out = [{ id: rec.id, coach: (await modelOf(rec)).coach }];
  if (all) for (const r of records()) { if (out.length > 4) break; if (r.id === rec.id || !r.used || !isDue(r)) continue; try { out.push({ id: r.id, coach: (await modelOf(r)).coach }); } catch { /* il attendra */ } }
  return out;
}
async function planFor(rec, all) { const k = kept(rec.id); return new Session(await company(rec, all), toDrill(), { saved: k && !k.over ? k : null }); }
const PART_ICON = (x) => (x.k === 'mix' ? 'mix' : x.k === 'fun' ? 'fun' : x.it.kind === 'step' ? x.it.step : x.it.kind === 'spot' || x.it.kind === 'gym' ? x.it.kind : 'link');
function drawPlan(rec, ses) {
  const l = ses.outline(), k = ses.total > 5;
  $('day-title').textContent = k ? 'Ta séance, la suite' : 'Ta séance';
  $('day-min').textContent = `Environ ${l.reduce((t, x) => t + x.min, 0)} minutes`;
  $('todo').replaceChildren(...l.map((x) => {
    const b = el('button', { type: 'button' }, badge(PART_ICON(x)), el('span', {}, el('b', { textContent: x.name }), el('small', { textContent: x.text })), el('em', { textContent: `${x.min} min` }));
    b.onclick = () => startSession(rec, x.i);
    return el('li', {}, b);
  }));
}
function drawHabit() {
  const h = habitsNow()[0];
  $('habit').hidden = !h;
  if (!h) return;
  $('habit-line').textContent = tie(tellHabit(h));
  $('habit-go').onclick = async () => { ready(); const r = records().find((x) => x.used); if (r && await openSong(r, true)) startGym(h); };
}
// à quelle allure apprendre : demandé une fois, avant la première séance, puis réglable
const WAY = [
  ['Tranquille', 'Deux passages nouveaux par jour, par toutes petites étapes. Le plus sûr pour bien retenir.'],
  ['Normale', 'Quatre passages nouveaux par jour. Pour quelqu’un qui joue déjà un peu.'],
  ['Rapide', 'Autant de passages que tu veux, avec moins de répétitions. Pour quelqu’un qui joue bien.'],
];
function setWay(v) {
  settings.way = v; saveSettings();
  for (const m of models.values()) m.coach.setWay(v);
  S.model?.coach.setWay(v);
}
async function askWay() {
  let picked = null;
  $('ways').replaceChildren(...WAY.map(([t, d], k) => {
    const b = el('button', { type: 'button', className: k === settings.way ? 'on' : '' }, el('span', {}, el('b', { textContent: t }), el('small', { textContent: d })));
    b.setAttribute('aria-pressed', k === settings.way);
    b.onclick = () => { picked = k; $('way').close('ok'); };
    return b;
  }));
  await sheet($('way'));
  prefs.set('way-asked', true);
  if (picked !== null && picked !== settings.way) { setWay(picked); if (!$('home').hidden) await home(); else if (!$('song').hidden) songPage(); }
}
$('way-now').onclick = askWay;
// from : la partie par laquelle commencer, si la personne l'a touchée
async function startSession(rec, from = null) {
  const wait = ready(), mine = ++trip; // dans le toucher lui-même, sinon le téléphone refuse le son
  let ses;
  if (!prefs.get('way-asked', false)) await askWay();
  try { ses = await planFor(rec, true); } catch (e) { if (mine === trip) ask({ title: 'Je n’ai pas pu ouvrir ce morceau', text: e.message, no: null }); return; }
  if (mine !== trip) return;
  if (!await openSong(rec)) return;
  await Promise.race([wait, new Promise((r) => setTimeout(r, 1500))]);
  if ($('song').hidden || S.rec !== rec) return; // la personne est déjà partie ailleurs
  if (from !== null) ses.k = Math.max(ses.k, from);
  S.ses = ses;
  advance();
}

let homeJob = 0;
async function home() {
  const job = ++homeJob, recs = records(), at = new Map(recs.map((r) => [r.id, r]));
  const mine = recs.filter((r) => r.kind !== 'ex' || r.used), started = recs.some((r) => r.used), k = kept();
  const top = k && !k.over ? at.get(k.id) : started ? recs[0] : at.get('clair-de-lune-b');
  await recount([top]);
  let ses = null;
  if (started) { try { ses = await planFor(top); } catch { /* la page du morceau dira pourquoi */ } }
  if (job !== homeJob) return;
  const over = !!k?.over, going1 = ses && !over;
  $('hero-top').textContent = started ? (over ? 'Séance du jour faite' : 'Aujourd’hui') : `${CATALOG.length} morceaux gratuits, et tes propres partitions`;
  $('hero-title').textContent = started ? top.title : 'Apprends le morceau qui te fait rêver';
  $('hero-line').textContent = started ? [byline(top), top.pct ? `${top.pct} % appris` : ''].filter(Boolean).join(', ') : 'Une main à la fois, à ton rythme, jusqu’au bout.';
  $('hero-gauge').hidden = !top.pct; $('hero-gauge').style.setProperty('--p', `${top.pct || 0}%`);
  $('hero-go').textContent = !started ? 'Choisir un morceau' : !going1 ? 'Continuer' : ses.total > 5 ? 'Reprendre ma séance' : 'Commencer ma séance';
  $('hero-go').onclick = () => (going1 ? startSession(top) : started ? openSong(top) : goTab('all'));
  $('hero-open').hidden = !going1; $('hero-open').onclick = () => openSong(top);
  $('hero-hear').onclick = () => { S.queue = null; listenTo(top, 'home'); };
  setBg($('hero-bg'), top);
  $('how').hidden = started;
  course.invite(started);
  // la séance finie, il reste la semaine : on voit qu'on a joué
  $('day').hidden = !started; $('todo').hidden = $('way-now').hidden = !going1;
  if (!going1) { $('day-title').textContent = over ? 'Séance du jour faite' : 'Ta semaine'; $('day-min').textContent = over ? 'Reviens demain : les passages d’aujourd’hui rentreront mieux après une nuit.' : ''; }
  $('way-now').textContent = `Allure ${WAY[settings.way][0].toLowerCase()}`;
  if (going1) {
    drawPlan(top, ses);
    // les révisions des autres morceaux demandent de les ouvrir : la page n'attend pas
    if (recs.some((r) => r !== top && r.used && isDue(r))) planFor(top, true).then((x) => { if (job === homeJob) drawPlan(top, x); }, () => {});
  }
  drawHabit();
  const pick = (ids) => ids.map((id) => at.get(id)).filter(Boolean), going = mine.filter((r) => r !== top || r.kind !== 'ex');
  const scroll = [...$('shelves').querySelectorAll('.tiles')].map((u) => u.scrollLeft), kids = $('shelves').childElementCount;
  const harder = nextUp(ladder(recs), 6).map((x) => at.get(x.id));
  $('shelves').replaceChildren(...(going.length ? [shelf('Tes morceaux', going)] : []), ...(harder.length ? [shelf('Un peu plus dur, pour la suite', harder)] : []), ...THEMES.map(([t, ids]) => shelf(t, pick(ids))));
  if (kids === $('shelves').childElementCount) [...$('shelves').querySelectorAll('.tiles')].forEach((u, i) => { u.scrollLeft = scroll[i] || 0; });
  const add = el('button', { className: 'add', id: 'import' }, el('span', {}, svg(ICON.plus)), el('b', { textContent: 'Ajouter un morceau' }), el('small', { textContent: 'Un piano à écouter, ou un fichier' }));
  add.onclick = () => openAdd();
  $('mine').replaceChildren(el('ul', { className: 'tiles grid' }, el('li', {}, add), ...mine.map((r) => tile(r, mine.map((x) => x.id)))));
  find();
  drawWeek();
  if (mine.some(uncounted)) recount(mine).then((n) => { if (n && job === homeJob && !$('home').hidden) home(); });
}
function setBg(img, rec) { const src = sceneOf(rec); img.classList.toggle('blur', !src.includes('/scenes/')); if (img.getAttribute('src') !== src) img.src = src; }

let level = '0';
const setLevel = seg('lv-seg', level, (v) => { level = v; find(); });
$('who').append(new Option('Tous les compositeurs', ''), ...[...new Set(CATALOG.map((p) => p.by))].sort((a, b) => a.split(' ').pop().localeCompare(b.split(' ').pop(), 'fr')).map((n) => new Option(n, n)));
$('who').onchange = () => find();
function find() {
  const q = plain($('find').value.trim()), who = $('who').value;
  const l = records().filter((r) => (level === '0' || info(r)?.lv === +level) && (!who || info(r)?.by === who) && (!q || q.split(/\s+/).every((w) => plain(`${r.title} ${byline(r)}`).includes(w))));
  if (!q) l.sort((a, b) => (info(a)?.lv || 0) - (info(b)?.lv || 0) || (hardness(a) || 0) - (hardness(b) || 0));
  const ids = l.map((r) => r.id);
  $('count').textContent = l.length > 1 ? `${l.length} morceaux` : l.length ? '1 morceau' : 'Rien à ce nom.';
  $('find-shop').hidden = !!l.length;
  $('found').replaceChildren(el('ul', { className: 'tiles grid' }, ...l.map((r) => tile(r, ids))));
}
$('find').oninput = find;
void setLevel;
$('credits').append(...CATALOG.filter((p) => p.typ).map((p) => el('li', { textContent: `${p.title}, ${p.by} : partition ${p.typ}, ${p.lic}. Peinture : ${p.art}.` })), ...CATALOG.filter((p) => !p.typ).map((p) => el('li', { textContent: `${p.title} : arrangement Lexo Piano. Peinture : ${p.art}.` })));
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
function drawWeek() {
  const days = prefs.get('days', {}), now = new Date(), list = [];
  let min = 0;
  for (let i = 6; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i), s = days[dayKey(d)] || 0; min += s; list.push(el('li', { textContent: 'DLMMJVS'[d.getDay()], className: s >= 30 ? 'on' : '' })); }
  $('week').hidden = min < 60;
  $('week-line').textContent = `${Math.round(min / 60)} min cette semaine`;
  $('days').replaceChildren(...list);
}

// un fichier d'orchestre : que va-t-on jouer au piano ?
async function pickWay({ piano, song }, title) {
  if (!piano || !song) return piano || song;
  const p = await ask({ title: 'Que veux-tu jouer ?', text: `« ${title} » contient plusieurs instruments. Je peux te donner la mélodie avec la basse, plus simple et facile à reconnaître, ou la partie de piano du morceau, sans la voix. Tu pourras changer dans les réglages du morceau.`, ok: 'La mélodie et la basse', no: 'La partie de piano' });
  return p ? song : piano;
}
const nameOf = (f) => { const t = f.name.replace(/\.[^.]+$/, '').replace(/^[0-9a-f]{8}-/, '').replace(/[_-]+/g, ' ').trim() || 'Sans titre'; return t.charAt(0).toUpperCase() + t.slice(1); };
async function keepPiece(rec) {
  // l'enregistrement peut échouer (navigation privée) : le morceau reste jouable
  if (!(await store.put(rec))) await ask({ title: 'Morceau ajouté pour cette fois', text: 'Ton navigateur refuse de l’enregistrer, sans doute parce que la navigation est privée. Tu peux le jouer maintenant, mais il faudra l’ajouter de nouveau la prochaine fois.', no: null });
}
async function importFiles(files) {
  let last = null, heard = false;
  // des photos : les pages d'une même partition. Chaque PDF est un morceau
  const shots = files.filter((f) => isPage(f) && !/pdf/i.test(f.type + f.name));
  if (shots.length) { await scanPages(shots); files = files.filter((f) => !shots.includes(f)); if (!files.length) return; }
  for (const f of files) {
    let rec;
    if (/\.json$/i.test(f.name)) { await takeBackup(f); continue; }
    try {
      let data;
      try { data = await f.arrayBuffer(); } catch { throw new Error('le téléphone n’arrive pas à l’ouvrir. S’il est dans iCloud, ouvre-le une fois dans Fichiers pour le télécharger, puis réessaie.'); }
      if (!data.byteLength) throw new Error('il est vide. Télécharge-le de nouveau.');
      const head = String.fromCharCode(...new Uint8Array(data.slice(0, 5)));
      if (isSound(f, head) && !head.startsWith('MThd')) { const got = await fromSound(data, nameOf(f), files.length === 1); if (got) { last = got; heard = true; } continue; }
      if (isPage(f, head)) { const got = await fromScan([f], nameOf(f), files.length === 1); if (got) { last = got; heard = true; } continue; }
      if (/\.msc[zx]$/i.test(f.name)) throw new Error('c’est le format interne de MuseScore. Choisis plutôt MIDI ou MusicXML au téléchargement.');
      const kind = head.startsWith('MThd') || head.startsWith('RIFF') ? 'mid' : 'xml';
      if (kind === 'xml' && !head.startsWith('PK') && !/[<\ufeff]|ÿþ|þÿ|ï»¿/.test(head)) throw new Error('ce n’est ni du MIDI ni du MusicXML.');
      const raw = await parse(kind, data), ways = waysToPlay(raw), song = buildSong(raw);
      if (!song.notes.length) throw new Error('il ne contient aucune note de piano.');
      const title = nameOf(f);
      rec = { id: `s${Date.now()}${Math.floor(Math.random() * 1e4)}`, title, kind, data, added: Date.now(), stats: {}, opt: {} };
      const tracks = ways && await pickWay(ways, title);
      if (tracks) rec.opt.tracks = tracks;
    } catch (e) { await ask({ title: 'Je n’ai pas pu lire ce fichier', text: `« ${f.name} » : ${e.message}`, no: null }); continue; }
    await keepPiece(rec);
    last = rec;
  }
  await home();
  if (last && files.length === 1) { if (heard) { S.queue = null; listenTo(last, 'song', 'keys'); } else openSong(last); }
}

// --- ajouter un morceau : une musique qu'on fait écouter, ou un fichier ---
const ADDS = [
  ['hear', 'Faire écouter un piano', 'Je l’écoute, puis ses notes tombent', '#5cb3ff', 'M4 10v4M8 6.5v11M12 3.5v17M16 7.5v9M20 10v4'],
  ['scan', 'Scanner ma partition', 'En photo ou en PDF. Elle reste sur ton appareil', '#7be0a3', 'M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M8 9.5h8M8 12h8M8 14.5h8'],
  ['file', 'Choisir un fichier', 'MIDI, MusicXML ou un enregistrement', '#ff9b54', 'M6 3h8l4 4v14H6zM14 3v4h4'],
  ['shop', 'Trouver une chanson', 'Où acheter le fichier d’une chanson d’aujourd’hui', '#ffd84d', 'M11 17a6 6 0 100-12 6 6 0 000 12zM15.5 15.5L20 20'],
];
function openAdd() {
  $('adds').replaceChildren(...ADDS.map(([k, t, d, color, path]) => {
    const i = el('i', {}, svg(path)); i.style.background = color;
    const b = el('button', { type: 'button' }, i, el('span', {}, el('b', { textContent: t }), el('small', { textContent: d })));
    b.dataset.k = k;
    // le fichier et le micro doivent être demandés dans le toucher lui-même
    b.onclick = () => { $('add').close('ok'); if (k === 'file') $('file').click(); else if (k === 'scan') $('pages').click(); else if (k === 'hear') hearMusic(); else openShop(); };
    return b;
  }));
  sheet($('add'));
}
// les airs des partitions ajoutées se reconnaissent aussi
async function myAirs() { const out = []; for (const r of records()) if (r.kind !== 'ex' && out.length < 80) { try { out.push([r.id, shapeOf((await modelOf(r)).song.notes)]); } catch { /* illisible : on s'en passe */ } } return out; }
const recOf = (id) => records().find((r) => r.id === id);
// ce que l'écoute a donné. Rend le morceau à ouvrir, null si ce n'est aucun, false si la personne arrête là
async function showKnown(v) {
  const r = v && recOf(v.best);
  if (r && v.sure) {
    $('known-pic').src = coverOf(r); $('known-title').textContent = tie(r.title); $('known-by').textContent = byline(r);
    const wait = sheet($('known')); $('known-title').focus(); const said = await wait; return said === 'ok' ? r : said === 'none' ? null : false;
  }
  // des propositions seulement si l'une d'elles se détache : sinon, le morceau est sans doute inconnu
  const near = v && v.score > 0.6 && v.lead >= 0.02 ? v.near.map(recOf).filter(Boolean) : [];
  if (!near.length) return null;
  let picked = null;
  $('whiches').replaceChildren(...near.map((x) => { const b = el('button', { type: 'button' }, pic(x), el('span', {}, el('b', { textContent: tie(x.title) }), el('small', { textContent: byline(x) }))); b.onclick = () => { ready(); picked = x; $('which').close('ok'); }; return b; }));
  const said = await sheet($('which'));
  return picked || (said === 'none' ? null : false);
}
$('known-ok').onclick = () => { ready(); }; // dans le toucher lui-même, sinon le téléphone refuse le son
$('spot').onclick = () => hearMusic();
const notAlone = () => ask({ title: 'Je crois qu’il n’y a pas que du piano', text: 'Avec une voix ou d’autres instruments, il y aura beaucoup de fausses notes.', ok: 'Écrire quand même', alt: 'Trouver ses notes' });
async function hearMusic() {
  eng.pause(); if (mic.on) stopMic(); hush();
  let r;
  try { r = await record(piano); } catch (e) { await ask({ ...micTrouble(e.name, { apple: isApple, midiweb: !!window.midiweb }), no: null }); return; }
  const from = performance.now(), tape = new Tape(r.rate, r.size), k = knower(), able = myAirs().then((mine) => k.load(mine)).then(() => true, () => false);
  let v = null, looked = 0, busy = null, open = true;
  const tell = (t) => { if ($('hearing-line').textContent !== t) $('hearing-line').textContent = t; };
  const look = (cuts) => (busy = able.then((ok) => (ok ? k.judge(cuts) : null)).then((x) => { if (x?.best) v = x; if (x?.sure && open) $('hearing').close('known'); }, () => {}).finally(() => { busy = null; }));
  const live = setInterval(() => {
    const now = performance.now(), s = (now - from) / 1000; tape.add(r.hear(), now);
    $('hearing-time').textContent = clock(s); $('hearing-bar').style.setProperty('--v', `${Math.min(100, Math.round(Math.sqrt(r.level()) * 220))}%`);
    tell(!tape.secs && s > 6 ? 'Je n’entends rien. Rapproche la musique, ou monte le son.' : tape.secs > 32 ? 'Je ne connais pas ce morceau. Laisse-le jouer jusqu’au bout, puis touche « J’ai fini » : j’écrirai ses notes.' : 'Mets un morceau de piano près de moi, ou joue-le.');
    const t = Math.floor(tape.secs / 5) * 5;
    if (t > looked && !busy) { looked = t; const at = looks(t); if (at) look(at.map(([a, b]) => tape.cut(a, b))); }
    if (s >= LIMIT) $('hearing').close('ok');
  }, 50);
  const said = await sheet($('hearing')); clearInterval(live); open = false;
  if (said !== 'ok' && said !== 'known') { r.cancel(); k.close(); return; }
  const data = await r.stop();
  // arrêté avant la réponse : on juge sur tout ce qui a été entendu
  if (busy) await busy;
  if (!v?.sure && tape.secs >= 5) { const s = tape.secs, end = s < 28 ? [[Math.max(0, s - 20), s]] : s < 60 ? [[0, 20], [s - 20, s]] : [[s - 60, s - 40], [s - 40, s - 20], [s - 20, s]]; await look(end.map(([a, b]) => tape.cut(a, b))); }
  k.close();
  let rec = await showKnown(v);
  if (rec === false) return;
  if (rec) { S.queue = null; listenTo(rec, 'song', 'keys'); return; }
  rec = await fromSound(data, '');
  if (rec) { await home(); S.queue = null; listenTo(rec, 'song', 'keys'); }
}
// un son devient un morceau, gardé sur l'appareil
const lightOpt = (raw) => (crowded(raw) ? { level: 'medium' } : {});
async function fromSound(data, title, one = true) {
  const halt = new AbortController(); let lock = null, p = 0, from = performance.now(), searching = !!title;
  const has = window.caches && await caches.match('assets/ecoute/rnn.onnx').catch(() => null), line = () => {
    if (searching) return;
    const s = (performance.now() - from) / 1000, left = p > 0.05 ? s * (1 - p) / p : 0, m = Math.round(left / 60);
    $('writing-bar').style.setProperty('--p', `${Math.round(p * 100)}%`);
    $('writing-line').textContent = (s > 6 && p > 0.05 && p < 1 ? (m > 1 ? `Encore ${m} minutes environ. ` : 'Encore un petit moment. ') : '') + `Garde cette page ouverte.${has ? '' : ' La première fois, je télécharge 55 Mo.'}`;
  };
  line();
  let shut = sheet($('writing')).then((x) => { if (x !== 'done') halt.abort(); });
  const tick = setInterval(line, 1000);
  navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
  let got = null, bad = null, rec = null, sound = null, v = null, first = null, soon = false, shop = false;
  $('writing-now').hidden = true; $('writing-now').onclick = () => { ready(); soon = true; };
  // un fichier : est-ce un morceau qu'on a déjà ? Alors nos notes vérifiées valent mieux qu'une écoute
  if (title) {
    $('writing-title').textContent = 'Je cherche ce morceau'; $('writing-line').textContent = 'Quelques secondes.';
    const fill = (v) => $('writing-bar').style.setProperty('--p', `${Math.round(v * 100)}%`); fill(0.05);
    const k = knower();
    try { sound = await decodeSound(data); if (!halt.signal.aborted) { halt.signal.addEventListener('abort', () => k.close()); await k.load(await myAirs()); fill(0.2); v = await k.judge(passages(sound.x), (x) => fill(0.2 + 0.8 * x)); } } catch (e) { if (!sound) bad = e; }
    k.close();
    if (!bad && !halt.signal.aborted) {
      searching = false; $('writing').close('done'); await shut;
      const r = await showKnown(v);
      if (r !== null) { clearInterval(tick); lock?.release().catch(() => {}); return r || null; }
      from = performance.now(); shut = sheet($('writing')).then((x) => { if (x !== 'done') halt.abort(); });
    }
  }
  $('writing-title').textContent = 'J’écris les notes'; searching = false; line();
  const bytes = (raw) => new TextEncoder().encode(JSON.stringify(raw)).buffer, tries = store.prefs.get('heavy-tries', 0);
  if (!bad) try {
    if (halt.signal.aborted) throw new DOMException('arrêté', 'AbortError');
    got = await toPiece(sound || await decodeSound(data), {
      signal: halt.signal, progress: (v) => { p = Math.max(p, v); line(); },
      // un petit appareil peut fermer la page pendant l'écoute précise : la première écoute est gardée avant, et après deux arrêts on s'en contente
      fine: tries < 2, team: isApple || /Android/.test(navigator.userAgent) || (navigator.deviceMemory || 8) < 8 ? 1 : 2,
      quick: async (raw, solo) => {
        if (!solo) { const said = await notAlone(); if (said !== true) { shop = said === 'alt'; halt.abort(); $('writing').close('no'); throw new DOMException('arrêté', 'AbortError'); } }
        first = raw; $('writing-now').hidden = false;
        rec = { id: `s${Date.now()}${Math.floor(Math.random() * 1e4)}`, title: title || 'Mon morceau', kind: 'ear', data: bytes(raw), added: Date.now(), stats: {}, opt: lightOpt(raw) }; store.prefs.set('heavy-tries', tries + 1); await store.put(rec);
      },
    });
  } catch (e) { if (e.name !== 'AbortError') bad = e; }
  if (tries < 2) store.prefs.set('heavy-tries', 0);
  clearInterval(tick); lock?.release().catch(() => {});
  if (soon && first) { got = { raw: first, fine: true }; bad = null; } // les notes de la première écoute lui suffisent
  else if (halt.signal.aborted) { if (rec) await store.del(rec.id); if (shop) openShop(title); return null; }
  $('writing').close('done'); await shut;
  if (bad) { await ask({ title: 'Je n’ai pas pu en faire un morceau', text: `${title ? `« ${title} » : ${bad.message}` : bad.message.charAt(0).toUpperCase() + bad.message.slice(1)}`, no: null }); return null; }
  if (!got.fine) await ask({ title: 'Une écoute rapide', text: tries < 2 ? 'L’écoute précise n’a pas pu se lancer : il y aura un peu plus de fausses notes. Réessaie avec une bonne connexion.' : 'Cet appareil n’est pas assez puissant pour l’écoute précise : il y aura un peu plus de fausses notes.', no: null });
  if (one) $('a-ok').addEventListener('click', () => { ready(); }, { once: true }); // le son doit partir d'un toucher
  if (!title) title = (await ask({ title: 'Comment s’appelle ce morceau ?', ok: 'Voir les notes tomber', no: null, input: '' })) || 'Mon morceau';
  else if (one && !soon) await ask({ title: 'Ses notes sont prêtes', text: title, ok: 'Voir les notes tomber', no: null });
  rec ||= { id: `s${Date.now()}${Math.floor(Math.random() * 1e4)}`, kind: 'ear', added: Date.now(), stats: {} };
  Object.assign(rec, { title, data: bytes(got.raw), opt: lightOpt(got.raw) });
  await keepPiece(rec);
  return rec;
}

// --- scanner une partition : des photos, page par page, ou un PDF ---
let shots = [];
function drawShots() {
  for (const i of $('scan-list').querySelectorAll('img')) URL.revokeObjectURL(i.src);
  $('scan-list').replaceChildren(...shots.map((f, i) => {
    const b = el('button', { type: 'button', textContent: 'Retirer' }); b.setAttribute('aria-label', `Retirer la page ${i + 1}`);
    b.onclick = () => { shots.splice(i, 1); drawShots(); if (!shots.length) $('scan').close('no'); };
    return el('li', {}, el('img', { src: URL.createObjectURL(f), alt: `Page ${i + 1}` }), b);
  }));
  $('scan-go').textContent = shots.length > 1 ? `Lire ces ${shots.length} pages` : 'Lire cette page';
}
async function scanPages(files) {
  shots.push(...files); drawShots();
  if ($('scan').open) return;
  const said = await sheet($('scan')), pages = shots; shots = []; $('scan-list').replaceChildren();
  if (said !== 'ok' || !pages.length) return;
  const rec = await fromScan(pages, '');
  if (rec) { await home(); S.queue = null; listenTo(rec, 'song', 'keys'); }
}
$('scan-more').onclick = () => $('pages').click();
$('pages').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; if (!f.length) return; if (f.some((x) => !isPage(x))) { importFiles(f); return; } if ($('scan').open && f.every((x) => !/pdf/i.test(x.type + x.name))) scanPages(f); else { if ($('scan').open) $('scan').close('no'); importFiles(f); } };
// une partition devient un morceau, gardé sur l'appareil. title : le nom du fichier, si le PDF ne dit pas le sien
async function fromScan(files, title, one = true) {
  const halt = new AbortController(), has = window.caches && await caches.match('assets/scan/regard.onnx').catch(() => null);
  let lock = null, bad = null, got = null, book = null;
  const show = (p, i, n) => { $('writing-bar').style.setProperty('--p', `${Math.round(p * 100)}%`); $('writing-line').textContent = `${n > 1 ? `Page ${i} sur ${n}. ` : ''}Garde cette page ouverte.${has ? '' : ' La première fois, je télécharge 24 Mo.'}`; };
  $('writing-title').textContent = 'Je lis ta partition'; $('writing-now').hidden = true; show(0.02, 1, 1);
  const shut = sheet($('writing')).then((x) => { if (x !== 'done') halt.abort(); });
  navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
  try {
    book = await openPages(files); let top = 0.02;
    got = await toNotes(book, { signal: halt.signal, team: isApple || /Android/.test(navigator.userAgent) || (navigator.deviceMemory || 8) < 8 || (navigator.hardwareConcurrency || 2) < 4 ? 1 : 2, progress: (p, i, n) => { top = Math.max(top, p); show(top, i, n); } });
  } catch (e) { if (e.name !== 'AbortError') bad = e; }
  lock?.release().catch(() => {});
  if (halt.signal.aborted) return null;
  $('writing').close('done'); await shut;
  if (bad) { await ask({ title: 'Je n’ai pas pu lire cette partition', text: bad.message.charAt(0).toUpperCase() + bad.message.slice(1), no: null }); return null; }
  if (one) $('a-ok').addEventListener('click', () => { ready(); }, { once: true }); // le son doit partir d'un toucher
  const said = await ask({ title: 'Ta partition est lue', text: `${got.bars > 1 ? `${got.bars} mesures.` : 'Une mesure.'} Il peut rester une note fausse par endroits : ta partition a toujours raison. Quel est le titre ?`, ok: one ? 'Voir les notes tomber' : 'Garder ce morceau', input: book.title || title });
  if (said === null) return null;
  const rec = { id: `s${Date.now()}${Math.floor(Math.random() * 1e4)}`, title: said || book.title || title || 'Mon morceau', kind: 'scan', data: new TextEncoder().encode(JSON.stringify(got.raw)).buffer, added: Date.now(), stats: {}, opt: got.raw.tracks.length === 2 ? { tracks: ['R', 'L'] } : {} };
  await keepPiece(rec);
  return rec;
}

// --- trouver un morceau : où acheter le fichier d'une chanson d'aujourd'hui ---
function drawShops() {
  $('shop-list').replaceChildren(...shops($('shop-q').value).map((s) => el('li', {}, el('a', { href: s.url, target: '_blank', rel: 'noopener' }, el('b', { textContent: s.name }), el('small', { textContent: tie(s.what) })))));
}
function openShop(q = '') { $('shop-q').value = q; drawShops(); return sheet($('shop')); }
$('shop-q').oninput = drawShops;
$('shop-q').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('shop-q').blur(); } };
$('shop-go').onclick = () => openShop();
$('find-shop').onclick = () => openShop($('find').value.trim());
$('shop-add').onclick = () => { $('shop').close('no'); $('file').click(); };

// --- sauvegarde et installation -------------------------------------------------------
async function takeBackup(f) {
  try {
    const n = await store.restore(await f.text());
    course.reload();
    models.clear(); await home();
    await ask({ title: n ? 'C’est repris' : 'Tout est déjà là', text: n ? `${n} morceau${n > 1 ? 'x' : ''} et tes progrès ont retrouvé leur place.` : 'Cet appareil a déjà tout ce que contient cette sauvegarde.', no: null });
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
function show(id) { for (const m of ['home', 'song', 'lesson', 'practice']) $(m).hidden = m !== id; $('nav').hidden = id !== 'home'; document.body.classList.toggle('lib', id === 'home'); if (id !== 'practice') scrollTo(0, 0); }

// ouvrir un morceau prend parfois un instant : si la personne va ailleurs entre-temps, on ne la ramène pas en arrière
let trip = 0;
// rend faux si le morceau ne s'est pas ouvert
async function openSong(rec, keep = false) {
  const mine = ++trip;
  let m;
  try { m = await modelOf(rec); } catch (e) { if (mine === trip) ask({ title: 'Je n’ai pas pu ouvrir ce morceau', text: e.message, no: null }); return false; }
  if (mine !== trip) return false;
  dropSession(); S.rec = rec; S.model = m;
  if (!keep) { rec.used = Date.now(); save(); }
  try { sessionStorage.setItem('lexo.open', rec.id); } catch { /* sans importance */ }
  const n = m.coach.next();
  S.sel = n.whole ? Math.min(S.sel, m.coach.passages.length - 1) : n.p.i;
  if (!keep) S.sel = n.whole ? 0 : n.p.i;
  show('song');
  songPage();
  return true;
}
const VERSIONS = { easy: 'La mélodie et une basse simple. Idéal pour commencer un morceau trop dur.', medium: 'Deux notes au plus par main.', full: 'Toutes les notes de la partition.' };
function songPage() {
  const { model: m, rec } = S, c = m.coach, p = c.passages[S.sel], n = c.next(), learned = c.toLearn().filter((x) => c.complete(x)).length, all = c.toLearn().length;
  $('song-title').textContent = rec.title;
  const byHeart = c.hearts(), heartLine = byHeart ? ` ${byHeart > 1 ? `${byHeart} passages sus` : '1 passage su'} par cœur.` : '';
  $('song-line').textContent = n.whole ? `Tu connais tous les passages. Bravo !${heartLine}` : learned ? `${learned} passage${learned > 1 ? 's' : ''} sur ${all} appris, ${pct(m)} % du morceau.${heartLine}` : all > 1 ? `${all} petits passages à apprendre, un par un` : 'Un seul petit passage à apprendre';
  $('song-gauge').style.setProperty('--p', `${pct(m)}%`);
  $('song-by').textContent = info(rec) ? `${info(rec).by}, ${LEVELS[info(rec).lv].toLowerCase()}, ${clock(m.song.duration)}` : clock(m.song.duration);
  setBg($('song-bg'), rec);
  $('add-cover').hidden = !!rec.cover || rec.kind === 'ex';
  setVersion(m.level); $('level-line').textContent = rec.kind === 'ear' && m.level !== 'easy' ? m.level === 'full' ? 'Tout ce que j’ai entendu. Quelques notes peuvent être fausses.' : 'Allégée pour deux mains : la mélodie, les basses et l’essentiel.' : VERSIONS[m.level];
  map($('song-segs'), m, S.sel);
  $('p-title').textContent = `Passage ${S.sel + 1}`;
  const twin = p.same !== null;
  $('p-line').textContent = (p.a === p.b ? `Mesure ${p.a + 1}` : `Mesures ${p.a + 1} à ${p.b + 1}`) + (!c.plays(p) ? ', un silence' : twin ? `, comme le passage ${p.same + 1}` : p.hard === 2 ? ', un des plus durs' : '');
  $('p-prev').disabled = S.sel === 0; $('p-next').disabled = S.sel === c.passages.length - 1;
  const now = c.stepFor(p), full = c.complete(p);
  $('steps').replaceChildren(...(c.plays(p) ? c.steps(p) : []).map((s) => {
    const done = c.isDone(p, s), st = STEPS[s], g = GOAL[s] && Math.max(c.rate(p, s), Math.min(GOAL[s], c.rate(p, s) + 0.3));
    const b = el('button', { type: 'button' }, badge(s, done), el('span', {}, el('b', { textContent: st.name }), el('small', { textContent: st.why })), el('em', { textContent: done ? '' : g ? `${beats(m, p, c.rate(p, s))} → ${beats(m, p, g)}` : `${c.minutes(p, s)} min` }));
    if (g && !done) b.lastChild.setAttribute('aria-label', `de ${beats(m, p, c.rate(p, s))} à ${beats(m, p, g)} battements par minute`);
    b.dataset.s = s;
    b.onclick = () => startStep(p, s);
    return el('li', { className: done ? 'done' : s === now && !full ? 'now' : '' }, b);
  }));
  const mine = !n.whole && c.root(p).i === n.p.i, set = (t, on, why) => { $('go').textContent = t; $('go').onclick = on; $('go-why').textContent = tie(why); };
  if (n.whole) set('Jouer le morceau en entier', () => startWhole(), 'Du début à la fin. Je t’attends à chaque note.');
  else if (full && n.section && S.sel >= n.section.a && S.sel <= n.section.b) set(nextName(n), () => startNext(n), 'Tu connais chacun de ces passages. Les jouer à la suite prépare le morceau entier.');
  else if (full && n.review && !mine) set(nextName(n), () => startNext(n), 'C’est le bon moment : le rejouer juste avant de l’oublier le fixe pour de bon.');
  else if (full && !(mine && n.review)) set(`Aller au passage ${n.p.i + 1}`, () => { S.sel = n.p.i; songPage(); }, c.plays(p) ? 'Ce passage est appris. Touche une étape pour la refaire.' : 'Rien à jouer ici : la musique se tait.');
  else if (mine && n.review) set('Réviser ce passage', () => startStep(p, 'alone'), 'C’est le bon moment : le rejouer juste avant de l’oublier le fixe pour de bon.');
  else set(STEPS[now].go, () => startStep(p, now), `${STEPS[now].why} Environ ${c.minutes(p, now)} min.`);
  // sur le chemin conseillé, le bouton lance la séance, qui sait par quoi commencer et quand s'arrêter
  const k = kept(rec.id), open = k && !k.over, over = !!k?.over, here = n.whole ? S.sel === 0 : S.sel === n.p.i || mine;
  const go = here && !over && (open || !n.enough);
  $('go-other').hidden = !go;
  if (go) {
    const w = !open && c.warm();
    $('go-other').textContent = n.whole ? 'Juste le morceau en entier' : `Juste : ${nextName(n).replace(/^Passage \d+ : /, '')}`; $('go-other').onclick = () => startNext(n);
    set(open ? 'Reprendre ma séance' : 'Commencer ma séance', () => startSession(rec), w ? `On commence par la mesure ${w.spot.m + 1}, où ça accrochait la dernière fois${w.p.R && w.p.L ? `, ${HANDS[w.spot.hand]}` : ''}. ${explain(reason(m.song, w.spot))[0]}` : 'Un quart d’heure, par petites étapes. Je te dis quoi faire, et quand t’arrêter.');
  } else if (here && !n.whole) $('go-why').textContent = n.enough ? 'Tu as appris assez de nouveau pour aujourd’hui. Tu peux continuer, mais le reste rentrera mieux demain.' : 'Ta séance du jour est faite. Tu peux t’arrêter là, ou continuer un peu.';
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
  try { rec.cover = await fromPhoto(f); rec.coverAt = Date.now(); } catch { ask({ title: 'Je n’arrive pas à lire cette image', text: 'Essaie avec une photo ou une capture d’écran de la pochette.', no: null }); return; }
  save(rec); songPage(); coverRow();
};
function coverRow() { $('cover-now').src = coverOf(S.rec); $('cover-reset').hidden = !S.rec.cover; }
$('cover-pick').onclick = () => $('photo').click();
$('cover-reset').onclick = () => { S.rec.cover = null; S.rec.coverAt = Date.now(); save(); songPage(); coverRow(); };
async function leaveSong() { trip++; S.rec = S.ses = null; try { sessionStorage.removeItem('lexo.open'); } catch { /* sans importance */ } show('home'); await home(); }
$('song-back').onclick = leaveSong;
$('hear').onclick = () => { S.queue = null; listenTo(S.rec, 'song'); };
$('free').onclick = () => startFree('learn');

// la page du morceau remise à jour : une autre version, d'autres mains, ou des progrès venus d'un autre appareil
async function redo() { const { rec } = S, m = await modelOf(rec), n = m.coach.next(); if (S.rec !== rec) return; S.model = m; S.sel = n.whole ? 0 : n.p.i; if (!$('song').hidden) songPage(); }
async function relevel(o) { Object.assign(S.rec.opt, o); await redo(); save(); }
const setVersion = seg('level-seg', 'full', (v) => relevel({ level: v }));
$('song-gear').onclick = async () => {
  const { rec, model: m } = S;
  coverRow();
  $('trackrows').replaceChildren(...m.raw.tracks.map((t, i) => {
    const s = el('select', { id: `trk-${i}` });
    for (const [v, n] of [['R', 'Main droite'], ['L', 'Main gauche'], ['auto', 'Séparer les mains'], ['none', 'Ne pas jouer']]) s.add(new Option(n, v, false, m.tracks[i] === v));
    s.onchange = () => { const tr = [...S.model.tracks]; tr[i] = s.value; if (tr.every((x) => x === 'none')) { s.value = S.model.tracks[i]; return; } relevel({ tracks: tr }); };
    return el('label', { className: 'trk' }, el('span', { textContent: `${instrument(t) && m.raw.tracks.length > 2 ? instrument(t) : `Portée ${i + 1}`}, ${t.notes.length} notes` }), s);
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
  S.run = run; stopAuto(); eng.pressed.clear();
  const m = S.model;
  $('title').textContent = run.title;
  $('freebar').hidden = $('strip').hidden = !run.free;
  $('player').hidden = $('seekrow').hidden = !run.concert;
  $('controls').hidden = $('source').hidden = !!run.concert;
  $('drill').hidden = !run.drill && !run.fun && !run.tune; $('judge').hidden = true;
  $('model').style.visibility = run.mode === 'listen' ? 'hidden' : '';
  show('practice');
  view.mode = run.view || (S.rec?.kind === 'ear' ? 'keys' : settings.view); // à l'écoute, la portée serait difficile à lire
  view.names = run.names ?? settings.names; view.fingers = run.names ?? settings.fingers;
  view.labels = !run.concert; view.hands = run.hands; view.veil = run.drill?.veil || run.veil || 0;
  if (eng.song !== m.song || view.song !== m.song) { view.setSong(m.song); eng.load(m.song); }
  view.setScene(null);
  picture(run.look || m.rec).then((i) => { if (S.run === run) view.setScene(i); }, () => {});
  eng.pause();
  eng.set({ ...aims(run), loop: null, range: run.range || null, once: !run.free, flow: !!run.flow, accomp: !!run.free && settings.source !== 'mic' && settings.accomp, soft: false, metro: run.audition ? settings.tick : settings.metro });
  eng.refresh(); eng.seek(eng.startT);
  focusAt = -1;
  view.setFocus(run.p ? m.song.notes.filter((n) => n.m >= run.from.a && n.m <= run.from.b && (run.hands === 'both' || n.hand === run.hands)) : null);
  view.resize(); sizeStrip(); showRate(); showSource(); showDrill(); showSession(); refreshPlay();
  if (run.free) { setMode(run.mode); setHands(run.hands); }
  const said = [run.lead, run.first && !run.tune ? 'Écoute d’abord le passage.' : run.tip].filter(Boolean).join(' ');
  if (said) say(said, 0); else hush();
  // l'exercice démarre tout seul, après la consigne : rien à toucher
  if (!run.concert && !run.free && (run.mode !== 'listen' || run.fun) && settings.source !== 'self') follow(reading(said));
}
// ce que le moteur attend de la personne : quelles notes, et ce que l'écran cache
function aims(run) {
  const d = run.drill;
  return { mode: run.mode, hands: run.hands, rate: run.slowed ? 0.6 : run.rate, only: d?.only || null, veil: d?.veil || run.veil || 0, tap: run.step === 'tap' ? run.tap : null, duo: !!run.duo && settings.source !== 'mic' };
}
// la touche où taper le rythme : celle qui revient le plus dans la mélodie
function tapKey(song, p, hand) {
  const count = new Map();
  for (const n of song.notes) if (n.hand === hand && n.m >= p.a && n.m <= p.b && [0, 2, 4, 5, 7, 9, 11].includes(n.midi % 12)) count.set(n.midi, (count.get(n.midi) || 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (hand === 'L' ? 48 : 60);
}
function startStep(p, step, extra = {}) {
  const m = S.model, c = m.coach, q = c.passages[S.sel] && c.root(c.passages[S.sel]) === c.root(p) ? c.passages[S.sel] : p;
  const tapped = step === 'tap' ? c.root(q).tap || (q.R ? 'R' : 'L') : null;
  const veil = c.veil(q), st = stepInfo(c, step), hands = tapped || st.hand || 'both', mode = step === 'listen' ? 'listen' : 'learn';
  const from = step === 'link' && q.i ? { ...q, a: c.passages[q.i - 1].a } : q; // enchaîner : on part du passage d'avant
  const self = settings.source === 'self', done = c.isDone(q, step);
  const drill = step === 'listen' ? null : new Drill(m.song, from, step, { rate: c.rate(q, step), zoom: extra.zoom, spot: extra.spot, review: done, hand: tapped || undefined, veil, fades: c.fades, way: extra.again ? 2 : c.way });
  // pour travailler le son, on reste à la vitesse où les notes viennent toutes seules
  if (extra.care) drill.goal = drill.rate;
  else if (extra.tail) drill.rate = drill.start = drill.goal; // « une dernière fois », et une seule
  const a = m.song.measures[from.a], z = m.song.measures[from.b];
  S.sel = q.i;
  enter({ p: q, from, step, mode, hands, drill, tap: tapped && tapKey(m.song, q, tapped), flow: drill?.flow && !drill.task, range: drill ? drill.range : [a.beat, z.beat + z.len], rate: drill ? drill.rate : 1, title: extra.title || (innerWidth < 600 && st.short ? st.short : st.name), lead: extra.lead, tip: extra.tip || (step === 'alone' && c.fades ? VEILS[veil].tip : st.tip), care: extra.care, just: extra.just, tail: extra.tail,
    // un passage tout neuf s'écoute avant de se jouer
    first: !!drill && !self && !extra.spot && !done && !c.begun(q) && !c.get(q).heard });
  if (drill?.task) block();
}
const HANDS = { R: 'main droite', L: 'main gauche', both: 'les deux mains' };
// retravailler tout de suite un endroit précis
function startSpot(p, spot, asked, lead = '') {
  S.sel = p.i;
  const two = p.R && p.L, step = spot.hand !== 'both' ? spot.hand : two ? 'both' : p.R ? 'R' : 'L';
  startStep(p, step, { spot, just: !!S.ses, lead, tip: `Mesure ${spot.m + 1}, ${HANDS[spot.hand]}${asked ? '.' : ' : c’est là que ça accrochait.'} ${asked ? 'On ne travaille que ça.' : explain(reason(S.model.song, spot)).join(' ')}` });
}
// en entier, le morceau attend la personne. L'audition, où il n'attend pas, ne vient que si elle la demande
function startWhole(audition, lead = '') {
  const c = S.model.coach, r = Math.min(1, S.rec.stats.whole || c.pace(0, c.passages.length - 1, 0.7));
  enter({ whole: true, audition, flow: !audition, step: 'whole', mode: audition ? 'play' : 'learn', hands: 'both', rate: r, title: S.rec.title, lead, tip: audition ? 'Comme en audition : le morceau avance sans t’attendre. Joue quand tu veux.' : 'Le morceau en entier. Je t’attends toujours à chaque note.' });
}
// quatre passages d'un trait, un peu plus lentement que chacun d'eux
function startSection(s, lead = '') {
  const c = S.model.coach, need = c.pace(s.a, s.b, GOAL.section), a = c.passages[s.a], z = S.model.song.measures[c.passages[s.b].b];
  enter({ section: s, need, flow: true, step: 'section', mode: 'learn', hands: 'both', rate: need, range: [S.model.song.measures[a.a].beat, z.beat + z.len], title: innerWidth < 600 ? `Passages ${s.a + 1} à ${s.b + 1}` : nextName({ section: s }), lead, tip: 'Tu connais chaque passage. Joue-les à la suite. Je t’attends toujours à chaque note.' });
}
// pour le plaisir : une suite de passages déjà sus, tout affiché, et rien n'est compté. Au tout début, on écoute seulement
function startFun(it, lead) {
  const song = S.model.song, c = S.model.coach, hear = it.kind === 'listen', a = hear ? song.measures[0] : song.measures[c.passages[it.a].a];
  const z = hear ? song.measures.find((m) => m.t >= Math.min(90, song.duration * 0.75)) || song.measures[song.measures.length - 1] : song.measures[c.passages[it.b].b];
  enter({ fun: true, step: 'fun', mode: hear ? 'listen' : 'learn', hands: 'both', rate: 1, range: [a.beat, z.beat + z.len], title: S.rec.title, lead, tip: hear ? 'Écoute où tu vas arriver. Rien à jouer.' : '' });
}
// un petit exercice fait pour ce qui accroche. Quand on connaît l'endroit du morceau, il reprend le même geste
const OF = { leap: ['leap'], chord: ['chord'], thumb: ['under', 'over'] };
function startGym(h, lead = '') {
  const back = S.model, w = back.coach.weak(6).find((x) => (h.hand === null || x.spot.hand === h.hand) && OF[h.kind]?.includes(reason(back.song, x.spot).kind));
  const x = exercise(h.kind, h.hand, { song: back.song, spot: w?.spot }), song = buildSong(x.raw, { hands: x.hands });
  addFingers(song);
  const rec = { id: 'gym', kind: 'gym', title: x.title, stats: {}, opt: {} }, p = { i: 0, a: 0, b: song.measures.length - 1, R: x.hand !== 'L', L: x.hand !== 'R', same: null, off: 0, hard: 0 };
  S.back = { rec: S.rec, model: back, sel: S.sel }; S.rec = rec;
  S.model = { key: 'gym', rec, raw: x.raw, song, tracks: x.hands, level: 'full', coach: new Coach(song, rec, 'full', 2) };
  const drill = new Drill(song, p, x.hand, { way: 2, fades: settings.fade });
  enter({ gym: h, p, from: p, step: x.hand, mode: 'learn', hands: x.hand, drill, flow: false, range: drill.range, rate: 1, title: innerWidth < 600 ? x.short : x.title, look: S.back.rec, lead, tip: `Un petit exercice, fait pour toi. ${habitTip(h)}` });
}
const habitTip = (h) => tellHabit(h).split('. ').pop();
function leaveGym() { if (S.rec?.kind !== 'gym') return; const { rec, model, sel } = S.back; S.rec = rec; S.model = model; S.sel = sel; S.back = null; }

// --- la séance, pas à pas ---------------------------------------------------------------
const TIRED = 'Tu fatigues, c’est normal. On finit par ce que tu aimes.';
// ce qu'il y a à faire maintenant. lead : ce qu'on dit d'abord, à propos de ce qui vient de se finir
async function advance(lead = '') {
  const ses = S.ses;
  if (!ses) return;
  const it = ses.next();
  S.item = it; keepSession();
  if (!it) { endSession(); return; }
  // les révisions passent d'un morceau à l'autre
  if (it.id && it.id !== S.rec.id) {
    const rec = records().find((r) => r.id === it.id);
    const m = rec && await modelOf(rec).catch(() => null);
    if (S.ses !== ses || S.item !== it) return;
    if (!m) { itemDone(); return; }
    S.rec = rec; S.model = m;
  }
  const mixed = it.part === 'mix', c = S.model.coach, fresh = it.kind === 'step' && it.part === 'new' && !c.begun(it.p), before = it.p && c.toLearn().some((p) => p.i < it.p.i && !c.begun(p));
  const intro = [
    lead, it.first ? (ses.tired ? TIRED : it.part === 'new' && !c.toLearn().some((p) => c.begun(p)) ? 'On commence.' : PARTS.find((p) => p.k === it.part).tip) : '',
    mixed ? (ses.songs.length > 1 ? `${S.rec.title}, passage ${it.p.i + 1}.` : `Passage ${it.p.i + 1}.`) : '',
    // un passage dur se commence avant son tour : on dit pourquoi, sinon le saut surprend
    fresh && before && it.p.hard === 2 ? `Voici le passage ${it.p.i + 1}, un des plus durs. On le commence tôt, pour lui laisser du temps.` : '',
  ].filter(Boolean).join(' ');
  if (it.p) S.sel = it.p.i;
  if (it.kind === 'spot') startSpot(it.p, it.spot, false, intro);
  else if (it.kind === 'gym') startGym(it.habit, intro);
  else if (it.kind === 'section') startSection(it.section, intro);
  else if (it.kind === 'whole') startWhole(false, intro);
  else if (it.kind === 'play' || it.kind === 'listen') startFun(it, intro);
  else startStep(it.p, it.step, { lead: intro, again: !!it.again && it.step === 'tempo', ...(mixed ? { title: S.rec.title } : {}), ...(it.part === 'warm' ? { tip: 'Un passage que tu connais, pour chauffer tes doigts.' } : {}) });
}
// ce qui est fait se note une seule fois, tout de suite : la séance s'en souvient même si la personne s'arrête là
function note({ learned = false, held = false, back = false } = {}) {
  const ses = S.ses, it = S.item;
  if (!ses || !it || it.noted) return;
  it.noted = true;
  if (!it.asked) ses.mark(it, { learned, held, back }); else if (learned) ses.mark({ part: 'new', kind: 'step' }, { learned });
  keepSession();
}
// une chose est faite : on la note, et on passe à la suivante
function itemDone({ lead = '', held = false, back = false } = {}) {
  const ses = S.ses, it = S.item;
  stopAuto(); eng.pause();
  if (S.run?.gym) { const h = S.run.gym; prefs.set('gym', { ...prefs.get('gym', {}), [`${h.kind}:${h.hand}`]: Date.now() }); leaveGym(); }
  if (!ses || !it) { leavePractice(); return; }
  note({ held, back });
  advance(lead);
}
// en pleine séance, la personne demande autre chose au prof : ça passe avant, et ce qui était prévu revient juste après
function instead() {
  const ses = S.ses, it = S.item;
  if (!ses || !it || it.asked) return;
  if (it.review && !it.noted && ses.queue) ses.queue.unshift(it);
  S.item = { part: it.part, kind: 'asked', asked: true };
}
async function endSession() {
  const ses = S.ses, rec = records().find((r) => r.id === ses.id) || S.rec;
  S.ses = S.item = null; showSession();
  if (mic.on) stopMic();
  if (rec !== S.rec) { const m = await modelOf(rec).catch(() => null); if (m) { S.rec = rec; S.model = m; } }
  const n = S.model.coach.next(), again = n.whole ? 'Jouer encore un peu' : 'Continuer encore un peu';
  S.sel = n.whole ? 0 : n.p.i;
  result({ title: 'C’est fini pour aujourd’hui', line: `${ses.summary()} Cette nuit, tes doigts retiennent tout seuls.`, acts: [{ label: 'Terminer', on: leavePractice }, { label: again, soft: true, on: () => startNext(n) }] });
}
function dropSession() { if (S.ses) { keepSession(); S.ses = S.item = null; } showSession(); }
// les quatre temps de la séance, en haut de l'écran : ils se remplissent avec le temps joué
function showSession() {
  const ses = S.ses;
  if (S.run?.tune) { course.bar($('ses')); return; }
  $('ses').hidden = !ses;
  if (!ses) return;
  $('ses').replaceChildren(...PARTS.map((p, k) => { const i = el('i', { className: k === ses.k ? 'now' : '' }); i.style.flexGrow = p.min; i.style.setProperty('--p', `${Math.round(k < ses.k ? 100 : k > ses.k ? 0 : 100 * Math.min(1, ses.t[k] / ses.limit[k]))}%`); return i; }));
}
// le temps ne passe que si l'on joue ou que l'on écoute : aller boire un verre d'eau ne compte pas
let lastTick = 0, lastShown = 0;
const awake = () => { S.awake = performance.now(); };
function tickSession() {
  const now = performance.now(), dt = Math.min(0.5, (now - lastTick) / 1000);
  lastTick = now;
  if (!S.ses || !S.run || S.run.concert) return;
  if (eng.playing && eng.opt.mode !== 'learn') awake();
  if (now - (S.awake || 0) < 25000 && !document.querySelector('dialog[open]')) S.ses.tick(dt);
  if (now - lastShown > 2000) { lastShown = now; showSession(); }
}

// où on en est dans l'étape : les fragments, ou les paliers de tempo
function showDrill() {
  const run = S.run, d = run?.drill, dots = [];
  $('show').hidden = !(d?.veil > 0 || run?.veil > 0) || !!run.model || !!run.first || settings.source === 'self'; // sans écoute, rien ne dit où l'on en est
  if (run?.fun || run?.model || run?.first) {
    $('drill-line').textContent = run.fun && run.mode === 'learn' ? 'Joue, rien n’est compté' : 'Écoute, rien à jouer';
    $('dots').replaceChildren(); $('skip').textContent = run.fun ? 'Terminer' : 'Passer'; $('drill').classList.remove('spot');
    return;
  }
  if (run?.tune) { $('drill-line').textContent = settings.source === 'self' ? 'Suis les notes, à ton rythme' : 'Je t’attends à chaque note'; $('dots').replaceChildren(); $('skip').textContent = 'Passer'; $('drill').classList.remove('spot'); return; }
  if (!d) return;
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
  if (d.solo || run.step === 'tap') {
    $('drill-line').textContent = d.solo ? (d.fades ? VEILS[d.veil].name : 'Je t’attends à chaque note') : settings.source === 'mic' ? `Tape sur le ${noteName(run.tap)}` : 'Tape sur n’importe quelle touche';
    for (let i = 0; i < 3; i++) dots.push(i < d.here ? 'ok' : i === d.here ? 'now' : '');
  } else if (d.flow) {
    $('drill-line').textContent = 'Je t’attends à chaque note';
    for (let r = Math.min(d.start, d.rate); r <= d.goal + 0.001; r += 0.1) dots.push(r < d.rate - 0.001 ? 'ok' : r < d.rate + 0.099 ? 'now' : '');
  } else if (d.stage === 'parts') {
    const s = eng.song, a = s.measureAt(d.range[0] + 0.01) + 1, b = s.measureAt(d.range[1] - 0.1) + 1;
    $('drill-line').textContent = `Fragment ${d.k + 1} sur ${d.parts.length}, ${a === b ? `mesure ${a}` : `mesures ${a} à ${b}`}`;
    d.parts.forEach((_, i) => dots.push(i < d.k ? 'ok' : i === d.k ? 'now' : '')); dots.push('');
  } else {
    $('drill-line').textContent = d.only ? 'Seulement les notes en couleur' : d.veil ? 'Sans les touches allumées' : d.stage === 'last' ? 'Tout le passage, d’un trait' : run.gym ? 'L’exercice en entier' : d.here ? 'On répète le passage' : 'Le passage en entier';
    if (d.stage === 'last') d.parts.forEach(() => dots.push('ok'));
    else for (let i = 1; i < Math.max(2, d.here + 1); i++) dots.push(i <= d.here ? 'ok' : '');
    if (d.stage === 'last' || d.here) dots.push('now'); else dots.unshift('now');
  }
  $('dots').replaceChildren(...dots.map((c) => el('i', { className: c })));
}
// « Passer » marche toujours : l'écoute, le fragment en cours, ou l'étape entière
$('skip').onclick = () => {
  const run = S.run, d = run.drill; stopAuto(); eng.pause();
  if (run.fun) { itemDone(); return; }
  if (run.model || run.first) { S.model.coach.get(run.p).heard = 1; run.first = false; endModel(); goOn(run.tune ? YOURS : `À toi. ${run.tip}`, 900); return; }
  if (run.tune) { course.skip(); return; }
  // les notes sont justes et la personne dit qu'elle les sait : c'est elle qui décide
  if (d.right) { stepDone(run.p, run.step, d.scores[d.scores.length - 1], S.last, d); return; }
  if (run.just) { itemDone(); return; }
  if (d.task || d.stage === 'parts') { d.skip(); goOn(d.stage === 'parts' ? 'Fragment suivant.' : 'On reprend tout le passage.'); } else stepDone(run.p, run.step, 0, null, d, 'skip');
};
// « passe », dit au prof : comme le bouton. all : ce n'est pas une étape qu'on veut passer, c'est tout le passage
function pass(all) {
  const run = S.run, c = S.model.coach;
  stopAuto(); eng.pause();
  if (run.section) { c.finishSection(run.section); save(); }
  if (run.free || (run.section && !S.ses)) startNext(c.next());
  else if (!run.drill && !run.fun && !run.tune) { if (S.ses) itemDone(); else leavePractice(); } else if (all && run.drill && !run.gym && !run.just && !c.complete(run.p)) { if (!putAside(run.p, run.step)) { if (S.ses) itemDone(); else startNext(c.next()); } } else $('skip').click();
}
// sans aide, on peut demander la note où l'on est, sans rien recommencer
$('show').onclick = () => { if (!eng.playing) toggle(); else if (!eng.help()) say('La note est allumée sur le clavier.', 1600); };
const veilTo = (v) => { if (view.veil !== v) { view.veil = v; view.layout(); } };
// place le moteur sur le fragment ou le palier en cours
function block() {
  const run = S.run, d = run.drill;
  run.flow = d.flow && !d.task;
  run.range = d.range; run.mode = 'learn'; run.hands = d.hand; run.rate = run.flow ? d.rate : 1;
  view.veil = d.veil;
  eng.set({ ...aims(run), flow: run.flow, range: d.range, accomp: false, metro: settings.metro });
  eng.seek(eng.startT);
  reframe(d); showRate(); showDrill();
}
// les touches et les portées de ce que la personne joue, elle
function reframe(d) {
  const near = eng.song.notes.filter((n) => n.beat >= d.range[0] - 0.02 && n.beat < d.range[1] && (d.hand === 'both' || n.hand === d.hand) && (!d.only || d.only.has(n.id)));
  view.frame(near.length ? near : view.focus, d.hand); focusAt = -2;
}
// et enchaîne tout seul : pas besoin de quitter le clavier du piano
function goOn(text, ms = 1500) {
  const run = S.run;
  if (run.drill) block(); else { eng.set({ ...aims(run), flow: !!run.flow }); eng.seek(eng.startT); focusAt = -1; showRate(); showDrill(); }
  say(text, 0);
  then(() => { if (S.run === run && !document.hidden && !eng.playing) toggle(); }, ms);
}
function startFree(mode) { enter({ free: true, mode, hands: 'both', rate: 1, title: S.rec.title }); }

// écouter un morceau entier, comme une vidéo
async function listenTo(rec, from, view) {
  const wait = ready(), mine = ++trip; // dans le toucher lui-même, sinon le téléphone refuse le son
  let m;
  try { m = await modelOf(rec); } catch (e) { if (mine === trip) ask({ title: 'Je n’ai pas pu ouvrir ce morceau', text: e.message, no: null }); return; }
  if (mine !== trip) return;
  // la séance en cours attendra : écouter un morceau ne lui prend pas son temps
  dropSession(); leaveGym();
  S.rec = rec; S.model = m;
  const run = { concert: true, from, view, mode: 'listen', hands: 'both', rate: S.pace || 1, title: rec.title };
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
$('prev').onclick = () => { if (eng.pos > 3) eng.seek(0); else listenTo(neighbour(-1), S.run.from, S.run.view); };
$('next').onclick = () => listenTo(neighbour(1), S.run.from, S.run.view);
$('pace').onclick = () => { const l = [1, 0.75, 0.5]; S.pace = S.run.rate = l[(l.indexOf(S.run.rate) + 1) % l.length]; eng.set({ rate: S.pace }); showPace(); };
$('learn').onclick = () => { eng.pause(); hush(); S.run = null; openSong(S.rec); };
let scrub = null;
$('seek').oninput = (e) => { scrub ??= eng.playing; if (eng.playing) eng.pause(); eng.seek(+e.target.value); };
$('seek').onchange = () => { if (scrub) eng.play(); scrub = null; };
// rend une promesse quand il faut d'abord rouvrir un autre morceau
function leavePractice() {
  if (S.run?.tune) { course.leave(); return; }
  stopAuto(); $('judge').hidden = true;
  eng.pause(); if (mic.on) stopMic(); hush(); quiet();
  const run = S.run, ses = S.ses;
  S.run = null; dropSession(); leaveGym();
  if (run?.concert && run.from === 'home') return leaveSong();
  if (!run?.concert) save();
  // la séance passe d'un morceau à l'autre : on revient à celui du jour
  const main = ses && ses.id !== S.rec.id && records().find((r) => r.id === ses.id);
  const back = async () => { show('song'); songPage(); try { if (await modelOf(S.rec) !== S.model) await redo(); } catch { /* la page reste telle quelle */ } };
  if (main) return openSong(main, true).then((ok) => (!ok && !$('practice').hidden ? back() : null));
  return back();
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
  stopAuto(); $('judge').hidden = true;
  const on = eng.playing;
  if (on) eng.pause();
  endModel();
  if (on) return;
  quiet();
  const wait = ready();
  if (run.mode !== 'listen') { if (!(await ensureSource())) return; } else if (mic.on) stopMic();
  await wait;
  if (S.run !== run) return;
  if (run.first) { hearFirst(run); return; }
  hush();
  // sans écoute, l'application fait défiler et la personne se juge elle-même
  const mode = settings.source === 'self' && run.mode !== 'listen' ? 'follow' : run.mode;
  if (eng.opt.mode !== mode) eng.set({ mode });
  if (mode === 'follow' && run.mode === 'learn' && !run.flow && !run.slowed) { run.slowed = true; run.rate = 0.6; eng.set({ rate: 0.6 }); showRate(); }
  eng.play();
}
// un passage tout neuf : on l'écoute d'abord, à deux mains et à sa vraie vitesse, pour l'avoir dans l'oreille
function hearFirst(run) {
  run.first = false; run.keep = run.heard = true;
  S.model.coach.get(run.p).heard = 1; save();
  then(() => { if (S.run === run) playModel(true); }, 200);
}
// écouter le modèle, puis revenir à l'exercice. whole : les deux mains, à la vitesse du morceau
async function playModel(whole = false) {
  const run = S.run;
  if (run.model) { eng.pause(); endModel(); return; }
  eng.pause();
  stopAuto(); $('judge').hidden = true;
  if (mic.on && !run.keep) stopMic();
  run.model = true; run.back = eng.pos; hush(); quiet();
  const wait = ready();
  veilTo(Math.min(2, view.veil));
  eng.set({ mode: 'listen', only: null, veil: 0, tap: null, duo: !!run.duo, hands: whole ? 'both' : run.hands, rate: whole ? 1 : run.mode === 'learn' && !run.flow ? 0.8 : run.rate });
  if (whole) { const r = run.range, all = eng.song.notes.filter((n) => n.beat >= r[0] - 0.02 && n.beat < r[1]); view.frame(all, 'both'); focusAt = -2; }
  showDrill();
  eng.seek(run.free ? run.back : eng.startT);
  await wait;
  if (S.run === run && run.model) { eng.play(); refreshPlay(); }
}
// l'écoute est finie, ou interrompue : l'exercice retrouve ses propres réglages
function endModel() { const run = S.run; if (!run?.model) return; run.model = run.keep = run.heard = false; veilTo(run.drill?.veil || run.veil || 0); eng.set(aims(run)); eng.seek(run.free ? run.back : eng.startT); if (run.drill) reframe(run.drill); refreshPlay(); showDrill(); }
// les réglages et le prof mettent tout en pause. En revenant, ce qui jouait ou allait partir repart tout seul
function hold() {
  const run = S.run, soon = S.soon, on = eng.playing, model = run?.model, first = run?.heard, keep = run?.keep;
  stopAuto(); eng.pause(); endModel();
  return () => {
    if (!run || S.run !== run || eng.playing || document.hidden) return;
    if (soon) soon(); else if (model && !first) { run.keep = keep; playModel(); } else if (on || model) { if (first) run.first = true; toggle(); }
  };
}
$('play').onclick = toggle;
$('model').onclick = () => playModel();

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
  if (run.model) {
    const auto = run.keep, text = run.tune && settings.source !== 'self' ? YOURS : run.heard && !run.tune ? `À toi. ${run.tip}` : 'À toi.';
    endModel();
    if (auto || (!run.free && settings.source !== 'self')) goOn(text, reading(text, 1500)); else say('À toi. Touche le bouton rond quand tu veux.', 0);
    return;
  }
  if (run.fun) { itemDone({ lead: run.mode === 'learn' ? 'Très beau.' : '' }); return; }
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

// au câble, on connaît la force de chaque note : un conseil pour jouer beau, un seul, et quand les notes sont là
function polish(score, res, last) {
  if (settings.source !== 'midi' || score < 85 || res?.mode !== 'learn') return null;
  const a = advise(eng.song, res, last || null), told = S.rec.stats.told ??= {};
  if (!a || (!last && a.kind !== 'good' && told[a.kind] === today())) return null;
  return { ...a, dots: forces(eng.song, res), shown: () => { told[a.kind] = today(); } };
}
// un essai se termine : que faire ensuite ?
function judged(score, res) {
  const run = S.run, d = run.drill, c = S.model.coach, live = res?.mode === 'learn' && res.log?.length > 0;
  if (run.tune) { eng.seek(eng.startT); const more = course.played(score, praise(score)); if (more) goOn(more, reading(more, 1500)); return; }
  // ce qui accroche chez la personne se compte dans tous ses morceaux, mais pas dans les exercices ni sur le rythme tapé
  const partly = !!d?.only; // là, on saute d'une note à l'autre par-dessus celles qu'on ne joue pas : ça ne dit rien du passage
  if (live && !run.gym && run.step !== 'tap' && !partly) learn(S.rec.stats.hab ??= {}, eng.song, res.log);
  if (!d) { judgedWhole(score, res); return; }
  const { p, step } = run, tap = step === 'tap', two = d.hand === 'both' && p.R && p.L;
  const cmp = live && (tap || step === 'tempo') && !d.task ? compare(eng.song, res.log) : null;
  if (tap && cmp) score = cmp.score; // on juge les durées, jamais les notes
  const spot = live && !tap ? weakSpot(eng.song, res.log) : null;
  // un endroit juste avant ce passage appartient au passage précédent
  const home = spot && c.passages.find((x) => spot.m >= x.a && spot.m <= x.b);
  if (live && !tap && !partly) c.remember(home || p, spot, run.range || d.range);
  S.last = res;
  if (S.ses && !d.task && d.stage !== 'parts') S.ses.score(score, `${S.rec.id}:${p.i}:${step}`);
  const ease = live && !tap ? fluency(res.log, two) : null;
  const r = d.push(score, spot, ease), late = Math.abs(res?.bias || 0) > 0.09 ? (res.bias < 0 ? ' Tu joues un peu en avance.' : ' Tu joues un peu en retard.') : '';
  if (d.flow && r.do === 'faster') { c.reach(p, step, d.rate); save(); }
  const go = () => {
    if (r.do === 'done') { stepDone(p, step, score, res, d, r.soft ? 'soft' : null, r.veil ?? null, cmp); return; }
    if (live) save();
    // un endroit retravaillé pour s'échauffer : une fois réparé, on passe à la suite
    if (run.just && (r.do === 'back' || r.do === 'leave')) { itemDone({ lead: r.do === 'back' ? 'Bien. L’endroit est réparé.' : 'On laisse reposer, on y reviendra.' }); return; }
    // la séance décide quand s'arrêter, à la fin d'un essai
    if (S.ses?.weary) { itemDone(); return; }
    if (run.gym && S.ses && S.ses.left < 15) { gymDone(score); return; }
    if (S.ses?.late) { itemDone({ lead: 'On s’arrête là pour ce passage, on le reprendra demain.' }); return; }
    if (r.do === 'model') { run.keep = true; block(); say('Écoute-le encore une fois.', 0); then(() => { if (S.run === run) playModel(); }, 600); return; }
    const text = {
      spot: spot && `${where(spot, two)} ${explain(reason(eng.song, spot)).join(' ')}`,
      wide: 'Bien. Maintenant, avec un peu d’avant et d’après.',
      join: d.task ? 'Bien. Au même endroit, avec les deux mains.' : 'Maintenant, tout le passage.',
      back: 'L’endroit est réparé. On reprend tout le passage.', leave: 'On laisse reposer, on y reviendra. On reprend le passage.',
      split: 'On le prend par petits bouts.', next: 'Fragment suivant.', again: `Encore une fois.${late}`,
      more: d.task || d.stage === 'parts' || d.only ? 'Bien. Encore une fois.' : r.end ? 'Une dernière fois, puis on avance.' : r.better ? 'Mieux : tu cherches moins tes notes. Encore une fois.' : d.here > 1 ? 'Encore une fois. Lis déjà la note d’après pendant que tu joues.' : 'Les notes y sont. Encore une fois, pour les avoir dans les doigts.',
      faster: score >= 97 ? 'Propre ! On accélère un peu.' : 'Bien. On accélère un peu.', slower: 'On ralentit un peu.',
      firm: 'Très bien. Encore une fois, pour que ça reste dans les doigts.', dim: 'Très bien. Encore une fois, sans les touches allumées.', relight: 'On rallume les touches. Encore une fois.', almost: 'Presque. Encore une fois.',
      show: 'Je te remontre un peu plus de partition. Encore une fois.', beat: 'Encore une fois. Tiens bien les notes longues.',
    }[r.do];
    goOn(text, reading(text, r.do === 'spot' ? 4800 : ['split', 'join', 'wide', 'back', 'leave', 'more', 'firm', 'dim', 'relight', 'show', 'beat'].includes(r.do) ? 2600 : 1500));
  };
  // le rythme : on montre l'endroit le plus net, une seule fois par étape. Ce n'est jamais un échec
  if (cmp?.focus && !run.card && (tap ? r.do === 'beat' : r.do === 'done' && !r.soft && cmp.score < 85 && !run.care)) { run.card = true; showRhythm(cmp, go); return; }
  go();
}
// plusieurs passages à la suite, le morceau entier, ou le jeu libre
function judgedWhole(score, res) {
  const run = S.run, c = S.model.coach, ses = S.ses, again = { label: 'Refaire', soft: true, on: () => { eng.seek(eng.startT); toggle(); } };
  if (mic.on && !ses) stopMic();
  let next = null;
  const pace = res?.mode === 'learn' ? fluency(res.log)?.pace ?? 0 : 1, held = pace >= 0.7, onward = (o) => ({ label: 'Continuer la séance', on: () => itemDone(o) });
  if (run.whole && score >= 75 && held) { S.rec.stats.whole = Math.min(1, Math.max(S.rec.stats.whole || 0, Math.round(run.rate * 10 + 1) / 10)); if (run.rate < 1 && !ses) next = { label: `Encore, à ${Math.round(S.rec.stats.whole * 100)} %`, on: () => startWhole(run.audition) }; }
  if (run.section && score >= 70 && run.rate >= run.need - 0.001) { c.finishSection(run.section); const n = c.next(); next = ses ? onward() : { label: nextName(n), on: () => startNext(n) }; }
  if (run.whole && ses) next = onward();
  const seen = run.whole || run.section ? weakSpot(eng.song, res.log) : null, spot = seen && (score < 90 || seen.v >= 2) ? seen : null, hole = spot && c.passages.find((p) => spot.m >= p.a && spot.m <= p.b);
  if (hole) c.remember(hole, spot, [spot.a, spot.b]);
  save();
  const more = run.audition ? null : polish(score, res, S.care);
  S.care = more && more.kind !== 'good' ? more.kind : null;
  result({
    title: score >= 90 ? 'Superbe' : score >= 70 ? 'Bien joué' : 'Ça vient', more, score,
    line: `${score} % de notes justes${biasText(res)}${run.whole && !run.audition && !held ? ' Rejoue-le jusqu’à ne plus chercher tes notes.' : ''}${run.section && next ? ' Ces passages tiennent ensemble.' : ''}${hole ? ` ${where(spot, true)}` : ''}`,
    acts: [
      ...(next ? [next] : []),
      ...(hole ? [{ label: `Retravailler la mesure ${spot.m + 1}`, soft: !!next, on: () => { S.sel = hole.i; startSpot(hole, spot); } }] : []),
      ...(run.section && !next ? [{ label: 'Passer à la suite', soft: true, on: () => { c.finishSection(run.section); save(); if (ses) itemDone(); else startNext(c.next()); } }] : []),
      ...(run.whole && !run.audition && score >= 75 && held ? [{ label: 'Comme en audition, sans t’attendre', soft: true, on: () => startWhole(true) }] : []),
      ...(ses ? [] : [{ label: 'Revenir au morceau', soft: !!(next || hole), on: leavePractice }]), again,
    ],
    auto: (next || hole) && settings.source !== 'self' ? 8 : 0,
  });
}

// on ne félicite que ce qui est réussi : le reste avance, et c'est ce qu'on dit
const PRAISE = [['Superbe.', 'Très beau.', 'Bravo.'], ['Bien joué.', 'Bravo.', 'C’est bien.'], ['Tu progresses.', 'Ça vient.']];
let lastPraise = '';
const praise = (v = 100) => { const l = PRAISE[v >= 95 ? 0 : v >= 80 ? 1 : 2].filter((x) => x !== lastPraise); return (lastPraise = l[Math.floor(Math.random() * l.length)]); };
// on laisse ce passage pour l'instant, et on va au suivant. Rend faux s'il n'y a rien d'autre à apprendre
function putAside(p, step) {
  const c = S.model.coach, ok = c.putAside(p, step);
  save();
  if (!ok) return false;
  const lead = `On laisse le passage ${p.i + 1} pour l’instant, on y reviendra.`, n = c.next();
  if (S.ses) itemDone({ lead });
  else if (n.enough) enough(lead, n);
  else startNext(n, { lead: `${lead} ${n.back ? `On retente le passage ${n.p.i + 1}.` : `Voici le passage ${n.p.i + 1}.`}` });
  return true;
}
// une étape est finie. how : « soft », sans que ce soit vraiment su, ou « skip », passée par la personne. veil : ce que l'écran cachait
function stepDone(p, step, score, res, d, how, veil = null, cmp = null) {
  const run = S.run, c = S.model.coach, was = c.complete(p), alone = settings.source !== 'self', solo = step === 'alone', now = Date.now(), ses = S.ses;
  eng.seek(eng.startT);
  if (run.gym) { gymDone(score, how); return; }
  // ça ne passe pas : on ne s'acharne pas. Les petites étapes intermédiaires se sautent toutes seules ; sinon le passage suivant, et celui-ci revient après
  if (how && !was && (!solo || how === 'skip') && !['meet', 'light', 'tap'].includes(step) && putAside(p, step)) return;
  const speedy = solo && was && !how && now >= c.due(p) && (c.get(p).v?.tempo || GOAL.tempo) < GOAL.tempo - 0.001;
  // un passage déjà su, passé avant son jour : rien ne change
  const early = how === 'skip' && was && solo && now < c.due(p);
  const firm = !early && (!how || was || solo || c.stepFor(p) === step) && c.finish(p, step, now, !how && (solo || d.tries <= 2), solo ? (how === 'skip' ? 1 : veil ?? d.fade) : null);
  const got = c.learnFrom(p, step, { score, tries: d.tries, hes: res?.hes, log: res?.log }, d.flow);
  if (d.flow && !how && step !== 'tap') { const g = c.get(p); (g.v ??= {})[step] = step === 'tempo' && was ? Math.max(g.v[step] || 0, d.rate) : d.rate; }
  save();
  // held : il tient. back : il reviendra demain
  const held = solo ? firm : !!run.tail, back = was && solo && !held && !early, drift = cmp?.drift ? (cmp.drift === 'fast' ? 'Tu accélères en route : garde la même allure du début à la fin.' : 'Tu ralentis en route : garde la même allure du début à la fin.') : '';
  if (!c.complete(p)) {
    // la suite part toute seule, sans fenêtre à fermer
    const lead = how ? '' : drift || (got.skipped ? 'Sans une hésitation !' : praise(score));
    if (ses) itemDone({ lead }); else startStep(p, c.stepFor(p), { lead });
    return;
  }
  if (!was) note({ learned: !how });
  const more = solo || step === 'tempo' || step === 'link' ? polish(score, res, run.care) : null, care = more && more.kind !== 'good' && !run.care;
  // le passage tient : une fois de plus, pour la vitesse ou pour le son. Dans une séance, seulement s'il reste du temps
  const time = !ses || ses.left > p.sec * 4 + 20;
  if (was && solo && held && alone && time) {
    if (speedy) { startStep(p, 'tempo', { tail: true, title: ses ? S.rec.title : undefined, lead: 'Ce passage tient bien.', tip: 'Une dernière fois, un peu plus vite. Je t’attends toujours à chaque note.' }); return; }
    if (care && ses) { more.shown(); startStep(p, 'tempo', { tail: true, title: S.rec.title, care: more.kind, lead: 'Ce passage tient bien.', tip: more.text }); return; }
  }
  if (was && ses) {
    const well = how === 'skip' ? '' : run.care ? more?.text || 'Bien joué.' : solo && held ? 'Ce passage tient bien.' : solo ? '' : praise(score);
    if (run.care) more?.shown();
    itemDone({ held, back, lead: back ? 'Il reviendra demain.' : well });
    return;
  }
  if (!alone && mic.on) stopMic();
  const n = c.next();
  if (was && how === 'skip' && !n.whole && !n.enough) { startNext(n, { lead: back ? 'Il reviendra demain.' : '' }); return; }
  const left = c.toLearn().filter((x) => !c.complete(x)).length, soigner = care && { label: 'Le refaire en soignant ça', soft: true, on: () => startStep(p, 'tempo', { care: more.kind, tip: more.text }) };
  const line = was ? (run.care ? (more ? '' : 'Continue comme ça.') : held ? 'Ce passage tient bien.' : back ? `Il reviendra demain${c.fades ? ', avec un peu plus d’aide' : ''}.` : 'Ce passage est déjà appris.') : `Il reviendra demain${how || !c.fades ? '' : ', avec un peu moins d’aide'}. Tu as fait ${pct(S.model)} % du morceau.${left > 1 ? ` Encore ${left} passages.` : left ? ' Encore un passage.' : ''}`;
  const title = was ? (run.care ? 'Bien joué' : how === 'skip' ? 'On passe' : 'Révision faite') : how ? 'Passage terminé' : 'Passage appris !';
  if (ses) { result({ title, line, more, auto: alone ? 7 : 0, acts: [{ label: 'Continuer la séance', on: () => itemDone() }, ...(soigner ? [soigner] : [])] }); return; }
  if (n.enough) { enough('', n, { title, more, soigner }); return; }
  result({ title, line: n.whole ? 'Tu as vu tout le morceau. Joue-le en entier.' : n.back ? `${line} On revient au passage ${n.p.i + 1}, laissé de côté tout à l’heure.` : line, more, auto: alone ? 7 : 0, acts: [{ label: nextName(n), on: () => startNext(n) }, ...(soigner ? [soigner] : [{ label: 'Refaire', soft: true, on: () => startStep(p, step) }]), { label: 'C’est tout pour aujourd’hui', soft: true, on: leavePractice }] });
}
// assez de nouveau pour aujourd'hui : on le dit, et la personne reste libre
function enough(lead, n, { title = 'C’est assez pour aujourd’hui', more = null, soigner = null } = {}) {
  if (mic.on) stopMic();
  result({ title, more, line: `${lead ? `${lead} ` : ''}Tu as appris assez de nouveau pour aujourd’hui. Le reste rentrera mieux demain, après une nuit.`, acts: [{ label: 'C’est tout pour aujourd’hui', on: leavePractice }, ...(soigner ? [soigner] : []), { label: 'Continuer quand même', soft: true, on: () => startNext(n) }] });
}
function gymDone(score, how) {
  if (S.ses) { itemDone({ lead: how === 'skip' ? '' : praise(score) }); return; }
  if (how === 'skip') { leavePractice(); return; }
  const h = S.run.gym;
  prefs.set('gym', { ...prefs.get('gym', {}), [`${h.kind}:${h.hand}`]: Date.now() });
  if (mic.on) stopMic();
  result({ title: 'Exercice fait', score, line: 'Deux minutes de temps en temps suffisent. Tu retrouveras le même geste dans tes morceaux.', acts: [{ label: 'Revenir au morceau', on: leavePractice }, { label: 'Le refaire', soft: true, on: () => { leaveGym(); startGym(h); } }] });
}
// une petite mélodie du cours : elle se joue dans le même écran que les morceaux, et n'est jamais pressée
const YOURS = 'À toi. Je t’attends à chaque note.';
function startTune(s, { lead = '', scene, where }) {
  const song = buildSong(toRaw(s), { hands: ['R', 'L'] }), hands = handsOf(s), end = song.measures[song.measures.length - 1];
  addFingers(song);
  song.duo = duo(s).map((n) => ({ ...n, t: song.toSec(n.beat), ring: song.toSec(n.beat + n.dur) }));
  const rec = { id: 'lesson', kind: 'gym', title: s.title, stats: {}, opt: {} }, p = { i: 0, a: 0, b: end.i, R: hands !== 'L', L: hands !== 'R', same: null, off: 0, hard: 0 };
  if (S.rec?.kind !== 'gym') S.back = { rec: S.rec, model: S.model, sel: S.sel };
  S.rec = rec; S.sel = 0; S.model = { key: 'lesson', rec, raw: null, song, tracks: ['R', 'L'], level: 'full', coach: new Coach(song, rec, 'full', 2) };
  enter({
    tune: s, p, from: p, step: hands, mode: 'learn', hands, flow: settings.source !== 'self', duo: song.duo.length > 0, range: [0, end.beat + end.len], rate: 1, title: s.title, lead, where, look: { id: scene, kind: 'ex' },
    tip: settings.source === 'mic' && s.mic ? s.mic : s.t, first: settings.source !== 'self', view: s.look === 'keys' ? 'keys' : s.look, ...(s.names === 0 ? { names: false, veil: 1 } : {}),
  });
}
function follow(ms = 1800) { const run = S.run; then(() => { if (S.run === run && !eng.playing && !document.hidden && !document.querySelector('dialog[open]')) toggle(); }, ms); }
const biasText = (r) => (r && r.mode === 'play' && Math.abs(r.bias) > 0.07 ? (r.bias < 0 ? ', un peu en avance sur le temps.' : ', un peu en retard sur le temps.') : '.');

function result({ title, line, acts = [], score, auto = 0, more = null }) {
  stopAuto();
  $('r-title').textContent = tie(title); $('r-line').textContent = tie(line); $('r-line').hidden = !line;
  $('r-more').hidden = !more; if (more) { more.shown?.(); $('r-tip').textContent = tie(more.text); drawForces($('r-graph'), more.dots); }
  const d = $('result'), v = score ?? pct(S.model);
  $('r-medal').hidden = !!S.run?.concert;
  $('r-medal').dataset.t = `${v} %`; $('r-medal').dataset.u = score === undefined ? 'appris' : 'juste'; $('r-medal').style.setProperty('--p', `${v}%`);
  $('r-act').replaceChildren(...acts.map((a) => { const b = el('button', { type: 'button', className: a.soft ? 'soft' : 'big wide', textContent: a.label }); b.onclick = () => { stopAuto(); d.close(); a.on(); }; return b; }));
  d.showModal();
  const b = $('r-act').firstChild;
  if (auto) { b.classList.add('count'); b.style.setProperty('--s', `${auto}s`); then(() => { if (d.open && !document.hidden) b.click(); }, auto * 1000); }
  guide([`${title.replace(/[ !?.]+$/, '')}.`, line, more?.text, auto && acts[0] ? `On continue : ${acts[0].label}.` : ''].filter(Boolean).join(' '));
}
// la force de chaque note, du début à la fin : la mélodie en rose, la main gauche en bleu
const NS = 'http://www.w3.org/2000/svg';
function drawForces(box, dots) {
  const W = 320, H = 92, x = (v) => 8 + v * (W - 16), y = (v) => H - 8 - v * (H - 16), s = document.createElementNS(NS, 'svg');
  const add = (tag, o, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(o)) e.setAttribute(k, v); if (text) { const t = document.createElementNS(NS, 'title'); t.textContent = text; e.append(t); } s.append(e); };
  s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('role', 'img');
  const lead = dots.filter((d) => d.lead), left = dots.filter((d) => d.hand === 'L'), mean = (l) => l.reduce((a, d) => a + d.v, 0) / (l.length || 1);
  s.setAttribute('aria-label', `Force des notes. Mélodie : ${Math.round(mean(lead) * 100)} sur 100.${left.length ? ` Main gauche : ${Math.round(mean(left) * 100)} sur 100.` : ''}`);
  add('line', { x1: 0, x2: W, y1: H - 1, y2: H - 1, class: 'axis' });
  // une ligne par main : on voit d'un coup d'œil laquelle est au-dessus
  for (const [l, c] of [[left, 'l'], [lead, 'r']]) {
    const on = []; for (const d of l) { const q = on[on.length - 1]; if (q && Math.abs(q.x - d.x) < 0.004) q.v = Math.max(q.v, d.v); else on.push({ ...d }); }
    if (on.length > 1) add('polyline', { points: on.map((d) => `${x(d.x).toFixed(1)},${y(d.v).toFixed(1)}`).join(' '), class: c });
    if (on.length < 40) for (const d of on) add('circle', { cx: x(d.x).toFixed(1), cy: y(d.v).toFixed(1), r: 4, class: c }, `${c === 'r' ? 'Mélodie' : 'Main gauche'} : ${Math.round(d.v * 100)} sur 100`);
  }
  box.replaceChildren(s);
  $('r-left').hidden = !left.length;
}
// ta version et celle de la partition, l'une sous l'autre : on voit la différence, puis on l'entend. Rien à toucher
function showRhythm(cmp, next) {
  const x = extract(cmp), d = $('rhythm'), rows = [$('rh-mine'), $('rh-good')], full = Math.max(...['got', 'want'].map((k) => x.cells.reduce((a, c) => a + c[k], 0)));
  stopAuto();
  $('rh-line').textContent = tie(cmp.focus.text);
  rows.forEach((row, k) => {
    const key = k ? 'want' : 'got', wide = x.cells.reduce((a, c) => a + c[key], 0);
    row.replaceChildren(...x.cells.map((c) => { const i = el('i', { className: `${c.hand === 'L' ? 'l' : 'r'}${c.bad ? ' bad' : ''}` }, el('b', { textContent: c.name })); i.style.flexGrow = Math.max(0.04, c[key] / full); return i; }));
    row.style.width = `${100 * wide / full}%`;
  });
  const quietly = () => { stopAuto(); quiet(); piano.stopAll(); rows.forEach((r) => r.classList.remove('on')); };
  const hear = (mine) => {
    const s = sound(x, mine), row = rows[mine ? 0 : 1], span = s.notes[s.notes.length - 1].at;
    quietly(); awake();
    for (const n of s.notes) piano.note(n.midi, Math.max(60, n.vel), piano.time + 0.12 + n.at, Math.max(0.2, n.dur));
    row.style.setProperty('--s', `${span + 0.12}s`); void row.offsetWidth; row.classList.add('on');
    return (s.length + 0.35) * 1000;
  };
  const close = () => { quietly(); d.oncancel = null; if (d.open) d.close(); next(); };
  $('rh-a').onclick = () => { const t = hear(true); then(() => rows[0].classList.remove('on'), t); };
  $('rh-b').onclick = () => { const t = hear(false); then(() => rows[1].classList.remove('on'), t); };
  $('rh-ok').onclick = close; d.oncancel = (e) => { e.preventDefault(); close(); };
  d.showModal(); guide(cmp.focus.text);
  if (settings.source === 'self') return;
  // les deux versions s'enchaînent, puis l'exercice reprend
  then(() => then(() => then(close, hear(false) + 1600), hear(true) + 500), reading(cmp.focus.text, 1500));
}
$('result').addEventListener('cancel', (e) => { e.preventDefault(); stopAuto(); $('result').close(); leavePractice(); });

// --- entrées : micro, câble, écran, ou sans écoute ------------------------------------------
const touch = new Map();
let checking = false;
// pendant l'exercice, seule la bonne note compte : le nom des autres sons n'aide pas, et se trompe quand on parle
const mic = new MicInput(piano, () => (course.asking ? course.expected() : eng.expected()), (m, late) => { awake(); pitch.right(); if (course.asking) course.note(m, false, 'mic'); else eng.noteOn(m, 'mic', late); }, (m) => { if (checking) { heardIt(m); return; } if (offKey(m)) return; if (course.asking) course.note(m, false, 'mic'); });
// un vieux piano est parfois accordé un demi-ton plus bas : la touche d'à côté répond toujours. On le propose, et tout suit, le micro comme le son de l'application
const pitch = new Pitch();
function setShift(d) { settings.shift = ((d + 18) % 12) - 6; saveSettings(); pitch.reset(); showSource(); }
function offKey(got) {
  const e = $('ask').open ? [] : course.asking ? course.expected() : eng.playing && eng.opt.mode === 'learn' ? eng.expected() : [];
  if (!e.length || e.some((m) => m % 12 !== e[0] % 12)) return false;
  const want = e.reduce((a, b) => (Math.abs(b - got) < Math.abs(a - got) ? b : a)), d = pitch.other(want, got);
  if (!d) return false;
  const all = (settings.shift || 0) + d, a = nameFr(spell(want)), b = nameFr(spell(got));
  ask({
    title: all ? `Ton piano est-il accordé plus ${all < 0 ? 'bas' : 'haut'} ?` : 'Est-ce un autre piano ?', ok: 'Oui, adapte-toi', no: 'Non, ce n’était pas la bonne touche',
    text: `Je demande un ${a}, et j’entends un ${b} à chaque fois. Si tu joues bien le ${a}, ton piano sonne ${all ? `${pitchText(all)} que la partition` : 'maintenant à la hauteur normale'}, et je peux m’y adapter.`,
  }).then((ok) => { if (ok) { setShift(all); say('C’est réglé. Rejoue la note.'); } else pitch.right(); });
  return true;
}
let plugged = 0, unplugged = false;
const midi = new MidiInput((n, v) => { awake(); if (checking) { heardIt(n); return; } if (course.asking) { course.note(n, true, 'midi'); return; } eng.noteOn(n, 'midi', 0, v); }, (n) => { eng.noteOff(n); course.off(n); }, (names) => {
  if (!names.length) eng.pedal(false); // plus de piano : sa pédale ne compte plus
  if (settings.source === 'midi' && plugged && !names.length && eng.playing && !S.run?.concert) { eng.pause(); endModel(); unplugged = true; say('Ton piano s’est débranché. Rebranche le câble, puis touche le bouton rond.', 0); }
  if (unplugged && names.length && !$('practice').hidden && !eng.playing) { unplugged = false; say('Ton piano est branché. Touche le bouton rond.', 2600); }
  plugged = names.length; showSource(); course.plug(names);
  if (checking === 'cable') cableLine();
}, (on) => eng.pedal(on));
function heardIt(n) {
  if (probe.tune) { probe.tune = false; setShift((settings.shift || 0) + fromC(n)); n -= fromC(n); probe.word = settings.shift ? `C’est réglé : ton piano sonne ${pitchText(settings.shift)}, j’en tiens compte.` : 'C’était bien un Do. Ton piano est accordé comme il faut.'; } else probe.word = '';
  $('heard-note').textContent = nameFr(spell(n)); $('heard').style.setProperty('--v', '100%');
  if (checking === 'cable') $('check-line').textContent = 'Je t’entends bien. Essaie une autre note, ou continue.'; else { probe.note = n; probe.force = probe.now; micLine(); }
}
// le test du micro parle clair : trop faible, du bruit sans note, ou tout va bien
let probe = {};
function micLine() {
  if (checking !== 'mic') return;
  probe.now = Math.max(mic.level, (probe.now || 0) * 0.93); probe.top = Math.max(probe.top || 0, mic.level);
  $('check-do').hidden = !probe.note || !!probe.tune;
  const line = probe.tune ? 'Joue un Do, n’importe lequel.' : probe.word || (probe.note ? (probe.force < 0.004 ? 'Je t’entends, mais tout bas. Rapproche l’appareil, ce sera plus sûr.' : `Je t’entends bien${mic.noisy ? ', même avec le bruit autour' : ''}. Essaie une autre note, ou continue.`)
    : performance.now() - probe.t < 6000 ? 'J’écoute…' : probe.top < 0.002 ? 'Je n’entends presque rien. Rapproche l’appareil et monte le son du piano.' : 'J’entends du son, mais pas encore une note. Joue une seule touche, bien franchement.');
  if ($('check-line').textContent !== line) $('check-line').textContent = line;
}
async function checkNote(cable) {
  checking = cable ? 'cable' : 'mic'; $('heard-note').textContent = '…'; $('heard').style.setProperty('--v', '0%');
  $('check-blue').hidden = !(cable && window.midiweb?.bluetoothMIDIAvailable); $('check-do').hidden = true;
  $('check-line').textContent = 'J’écoute…';
  $('check-how').textContent = 'Pose l’appareil sur le piano ou juste à côté. Un piano numérique doit jouer par ses haut-⁠parleurs, pas au casque.';
  if (cable) cableLine();
  probe = { t: performance.now() };
  const live = cable ? 0 : setInterval(micLine, 60);
  await sheet($('check')); checking = false; clearInterval(live);
}
// l'état du câble, en direct : on voit tout de suite si le piano arrive
function cableLine() {
  const on = midi.names[0];
  $('check-how').textContent = on ? 'N’importe quelle touche : son nom doit s’afficher aussitôt.' : 'Allume le piano et branche le câble dans sa prise « USB to Host ». Il apparaîtra ici tout seul.';
  $('check-line').textContent = on ? `${on} est branché. J’attends une note…` : 'Aucun piano pour l’instant.';
}
$('check-blue').onclick = () => { window.midiweb?.openBluetoothMIDI?.(); };
$('check-do').onclick = () => { probe.tune = true; $('heard-note').textContent = 'Do ?'; $('heard').style.setProperty('--v', '0%'); micLine(); };
function stopMic() { mic.stop(); showSource(); }
// le micro s'est coupé tout seul : il se relance, et on ne parle que si ça ne suffit pas
const LOST = 'Le micro s’est coupé. Touche l’écran pour le relancer.';
mic.onLost = () => { if (!$('practice').hidden) say(LOST, 60000); };
mic.deaf = () => speaking() || course.busy;
mic.since = () => (course.asking ? course.since : eng.playing ? eng.since : -9);
mic.done = () => (course.asking ? [] : eng.done);
mic.onAgain = () => { if (!course.asking) eng.again(); };
mic.onBack = () => { if ($('say').textContent === LOST) hush(); };
addEventListener('pointerup', () => { if (mic.on && mic.tries > 0) { if (piano.stuck) piano.open(); else piano.ctx.resume().catch(() => {}); mic.revive(true); } });
// le son s'est arrêté (choix d'un fichier, appel, autre application) : le premier toucher le remet, où qu'il soit
const MUTE = 'Le son s’est coupé. Touche l’écran pour le remettre.';
for (const ev of ['touchend', 'click']) addEventListener(ev, () => { if (piano.stuck) piano.start(); }, true);

const SOURCES = {
  mic: ['Sur mon piano, au micro', 'Pose l’appareil sur le piano : je t’écoute jouer.', '#ff6f8b', 'Micro'],
  midi: ['Sur mon piano, avec un câble', 'Piano numérique relié en USB. C’est le plus précis.', '#5cb3ff', 'Câble'],
  touch: ['Sur l’écran', 'Pour essayer sans piano, avec les doigts.', '#57dba0', 'Écran'],
  self: ['Sans m’écouter', 'La partition défile, et tu dis toi-même si c’était bien.', '#fbf7ef', 'Sans écoute'],
};
function showSource() {
  const s = settings.source || 'mic', live = (s === 'mic' && mic.on) || (s === 'midi' && midi.names.length > 0);
  mic.shift = settings.shift || 0; piano.shift = s === 'mic' ? mic.shift : 0;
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
  while (s === 'mic' && !mic.on) {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NoMic');
      await mic.start();
    } catch (e) {
      // on dit ce qui bloque et quoi faire, et on peut réessayer sans quitter
      const said = await ask({ ...micTrouble(e.name, { apple: isApple, midiweb: !!window.midiweb }), ok: 'Réessayer', alt: 'Jouer sans écoute' });
      if (said === true) continue;
      if (!said) return false;
      settings.source = 'self'; eng.opt.input = 'touch'; unveil(); showDrill();
      break;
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
$('source').onclick = async () => { eng.pause(); endModel(); if (mic.on) stopMic(); const run = S.run; await chooseSource(); if (run && S.run === run) { eng.set({ mode: run.mode }); unveil(); showDrill(); } };
// sans écoute, il faut voir ce qu'on joue : la partition revient
function unveil() {
  const run = S.run, d = run?.drill;
  if (settings.source !== 'self' || !d || d.fade <= 2) return;
  d.fade = 2; veilTo(d.veil); eng.set(aims(run));
}

// --- le cours pour débuter ---
const course = makeCourse({
  $, el, svg, ICON, piano, prefs, settings, saveSettings, tie, reading, mic, midi, ready, show, records, byline, home, chooseSource, ensureSource, stopMic,
  voice: { speak, speaking, quiet, knows, learn: teach, load: preload }, sourceName: (s) => SOURCES[s][3], tune: startTune,
  clear() { stopAuto(); eng.pause(); hush(); S.run = null; dropSession(); leaveGym(); },
  closeTune() { if (!S.run?.tune) return; stopAuto(); $('judge').hidden = true; eng.pause(); hush(); S.run = null; leaveGym(); },
  played(sec) { const d = prefs.get('days', {}), k = dayKey(new Date()); d[k] = (d[k] || 0) + sec; prefs.set('days', d); },
  async piece(id, level) { const rec = records().find((r) => r.id === id), fresh = !rec.pct && !rec.opt.level; if (!await openSong(rec)) { show('home'); return; } if (fresh) await relevel({ level }); startSession(rec); },
});
// --- clavier à l'écran et défilement au doigt --------------------------------------------------
const cv = $('cv');
cv.addEventListener('pointerdown', async (e) => {
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, k = view.keyAt(x, y);
  cv.setPointerCapture(e.pointerId);
  if (k !== null) {
    const p = piano.start(), tap = eng.playing && eng.opt.mode === 'learn' && eng.opt.tap !== null ? eng.steps[eng.stepIdx] : null, keys = tap ? tap.notes.map((n) => n.midi) : [k];
    awake();
    if (settings.source === 'touch' || !eng.playing) eng.noteOn(k, 'touch');
    touch.set(e.pointerId, { k });
    await p;
    const v = keys.map((m) => piano.note(m, 85, 0, null)), t = touch.get(e.pointerId);
    if (t && t.k === k) t.v = v; else v.forEach((x) => piano.release(x));
  } else if (y < view.ky) touch.set(e.pointerId, { drag: true, x, y, sheet: y < view.sh, pos: eng.pos, beat: eng.song.toBeat(eng.pos) });
});
cv.addEventListener('pointermove', (e) => {
  const t = touch.get(e.pointerId);
  if (!t?.drag) return;
  const r = cv.getBoundingClientRect(), dx = e.clientX - r.left - t.x, dy = e.clientY - r.top - t.y;
  if (!t.moved && Math.hypot(dx, dy) < 8) return;
  t.moved = true;
  eng.pause(); endModel();
  eng.seek(t.sheet ? eng.song.toSec(Math.max(0, t.beat - dx / view.ppb)) : view.slide(t.pos, dy));
});
for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, (e) => {
  const t = touch.get(e.pointerId);
  touch.delete(e.pointerId);
  if (t && t.k !== undefined) { eng.noteOff(t.k); (t.v || []).forEach((x) => piano.release(x)); }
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
$('gear').onclick = async () => {
  const back = hold();
  seg('view-seg', settings.view, (v) => { settings.view = view.mode = v; view.layout(); saveSettings(); });
  seg('way-seg', String(settings.way), (v) => setWay(+v));
  $('voice').checked = settings.voice; $('fade').checked = settings.fade; $('names').checked = settings.names; $('fingers').checked = settings.fingers; $('accomp').checked = settings.accomp; $('metro').checked = inTime() ? settings.tick : settings.metro; $('vol').value = settings.vol;
  $('accomp-row').hidden = !S.run?.free;
  await sheet($('settings'));
  back();
};
$('names').onchange = (e) => { settings.names = view.names = e.target.checked; view.layout(); saveSettings(); };
$('fingers').onchange = (e) => { settings.fingers = view.fingers = e.target.checked; view.layout(); saveSettings(); };
function setMetro(v) { settings[inTime() ? 'tick' : 'metro'] = v; eng.set({ metro: v }); saveSettings(); }
$('metro').onchange = (e) => setMetro(e.target.checked);
// l'aide de l'écran s'efface, ou reste : l'exercice en cours suit tout de suite, sans rien recommencer
$('fade').onchange = (e) => {
  settings.fade = e.target.checked; saveSettings();
  const run = S.run, d = run?.drill;
  if (!d) return;
  d.fades = settings.fade;
  if (!settings.fade && d.fade) { d.fade = 0; veilTo(d.veil); eng.set(aims(run)); }
  if (d.solo) $('title').textContent = stepInfo(S.model.coach, 'alone').name;
  showDrill();
};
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
  course.key(e);
  if ($('practice').hidden || document.querySelector('dialog[open]') || (e.target.closest('input,select') && !['Space', 'Escape'].includes(e.code))) return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) toggle(); } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { const s = eng.song, m = s.measures[s.measureAt(s.toBeat(eng.pos)) + (e.code === 'ArrowLeft' ? -1 : 1)]; if (m) eng.seek(m.t); }
  else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { e.preventDefault(); if (S.run?.concert) $('pace').click(); else setRate(eng.opt.rate + (e.code === 'ArrowUp' ? 0.05 : -0.05)); }
  else if (e.key === 'm') { setMetro(!eng.opt.metro); say(eng.opt.metro ? 'Métronome' : 'Sans métronome', 1200); }
  else if (e.code === 'Escape') { e.preventDefault(); leavePractice(); }
});
addEventListener('keydown', (e) => { if (e.defaultPrevented || document.querySelector('dialog[open]')) return; if (e.key === '/' && !$('home').hidden && e.target.tagName !== 'INPUT') { e.preventDefault(); goTab('all'); $('find').focus(); } else if (e.code === 'Escape' && !$('song').hidden) leaveSong(); });
addEventListener('keyup', (e) => { if (e.code === 'Space' && !$('practice').hidden && !document.querySelector('dialog[open]')) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { course.sleep(); stopAuto(); quiet(); eng.pause(); endModel(); if (mic.on) stopMic(); } });

// --- le prof : il explique, propose, et répond aux messages ------------------------------------------------
let resume = null;
async function profContext() {
  // sur l'accueil, il parle du dernier morceau travaillé
  // et au milieu d'un petit exercice, du morceau pour lequel on le fait
  const recs = records(), gym = S.rec?.kind === 'gym' && S.back, rec = gym ? gym.rec : S.rec || recs.find((r) => r.used);
  await recount(recs);
  let m = null;
  try { m = rec && (gym ? gym.model : S.rec === rec && S.model ? S.model : await modelOf(rec)); } catch { /* il parlera du reste */ }
  // got : jusqu'où la personne est déjà allée, avec la version qu'elle joue
  const songs = recs.map((r) => ({ id: r.id, title: r.title, by: info(r)?.by, lv: info(r)?.lv, d: r === rec ? played(r) ?? hardness(r) : hardness(r), full: hardness(r), pct: r.pct || 0, got: r.pct >= 50 ? played(r) : undefined }));
  const harder = nextUp(ladder(recs)), kp = rec && kept(rec.id);
  if (!m) return { songs, harder, habits: habitsNow(), course: course.info(), fade: settings.fade };
  const c = m.coach, all = c.toLearn(), weak = c.weak(), n = c.next(), hardest = [...all].sort((a, b) => b.load - a.load)[0];
  return {
    tough: hardest && { i: hardest.i, a: hardest.a, b: hardest.b },
    songs, harder, habits: habitsNow(), course: course.info(), fade: settings.fade, hearts: c.hearts(), due: c.reviews(Date.now()).length, over: !!kp?.over, going: !!S.ses || (!!kp && !kp.over),
    rec, level: m.level, title: rec.title, by: info(rec)?.by, song: m.song, measures: m.song.measures.length, passages: c.passages.length, two: c.passages.some((p) => p.R && p.L), run: !!S.run && !S.run.concert,
    weak, fixed: (c.data.ok || []).filter((x) => !weak.some((w) => w.spot.m === x.m)), started: Object.keys(c.data).some((k) => /^\d+$/.test(k) && c.data[k].u),
    pct: pct(m), learned: all.filter((p) => c.complete(p)).length, total: all.length, next: n.whole || n.section || n.review ? nextName(n) : `Continuer au passage ${n.p.i + 1}`, review: !!n.review,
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
  if (a.do === 'pause') { resume = null; close(); return true; }
  if (a.do === 'import') { openAdd(); return false; }
  if (a.do === 'shop') { resume = null; close(); await openShop(a.arg || ''); return true; }
  resume = null; close();
  if (S.run?.tune && ['resume', 'again', 'skip', 'model'].includes(a.do)) { if (a.do === 'skip') $('skip').click(); else if (a.do === 'model') { S.run.keep = true; playModel(); } else { if (a.do === 'again') eng.seek(eng.startT); toggle(); } return true; }
  if (a.do === 'source') { await chooseSource(); return true; }
  if (a.do === 'way') { await askWay(); return true; }
  if (a.do === 'list' || a.do === 'course') { if (!$('practice').hidden) await leavePractice(); if (!$('song').hidden) await leaveSong(); goTab(a.do === 'list' ? 'all' : 'learn'); return true; }
  if (a.do === 'open') { if (!$('practice').hidden) await leavePractice(); await openSong(find(a.arg)); return true; }
  if (a.do === 'openAs') { const [id, level] = a.arg; if (!$('practice').hidden) await leavePractice(); if (await openSong(find(id))) await relevel({ level }); return true; }
  if (a.do === 'version') { if (!$('practice').hidden) await leavePractice(); if ((S.rec === ctx.rec && !$('song').hidden) || await openSong(ctx.rec)) await relevel({ level: a.arg }); return true; }
  if (a.do === 'hear') { S.queue = null; await listenTo(find(a.arg), $('home').hidden ? 'song' : 'home'); return true; }
  // reprendre, recommencer, passer, ou écouter le modèle : c'est ce qui est en cours, tel quel
  const gym = S.rec?.kind === 'gym' && S.back, live = S.run && !S.run.concert && (S.rec === ctx.rec || (gym && gym.rec === ctx.rec));
  if (S.ses && S.run && a.do === 'session') { if (S.item?.asked) itemDone(); else toggle(); return true; }
  if (live && a.do === 'resume') { toggle(); return true; }
  if (live && a.do === 'skip') { pass(a.arg); return true; }
  if (live && a.do === 'again') { eng.seek(eng.startT); toggle(); return true; }
  if (live && a.do === 'model' && !S.run.free && S.run.mode !== 'listen') { S.run.keep = true; playModel(); return true; }
  // le reste concerne le morceau dont on parle
  if (gym) { eng.pause(); leaveGym(); S.run = null; }
  if (S.rec !== ctx.rec || S.run?.concert) { if (S.run) { eng.pause(); hush(); S.run = null; } if (!await openSong(ctx.rec, true)) return true; }
  const c = S.model.coach, p = S.run?.p || c.passages[S.sel];
  if (a.do === 'session') { dropSession(); await startSession(S.rec); return true; }
  if (a.do === 'model' || a.do === 'again') { startStep(p, a.do === 'model' ? 'listen' : c.stepFor(p)); return true; }
  // ce qu'il propose de continuer est justement ce qui est en cours : on ne repart pas du début
  const n = c.next();
  if (a.do === 'next' && S.run && !S.run.just && S.run.drill && S.run.p === n.p && S.run.step === n.step) { toggle(); return true; }
  instead();
  if (a.do === 'gym') startGym(a.arg);
  else if (a.do === 'spot') startSpot(a.arg.p, a.arg.spot);
  else if (['next', 'resume', 'skip'].includes(a.do)) startNext(n);
  else if (a.do === 'hand') startStep(p, p[a.arg] || a.arg === 'both' && p.R && p.L ? a.arg : p.R ? 'R' : 'L');
  else if (a.do === 'passage') { const q = c.passages[a.arg.i]; if (c.plays(q)) startStep(q, a.arg.step || c.stepFor(q)); else say('À cet endroit, la musique se tait.', 2600); }
  else if (a.do === 'measure') {
    const me = S.model.song.measures[a.arg.m], q = c.passages.find((x) => me.i >= x.a && me.i <= x.b) || p, hand = a.arg.hand && a.arg.hand !== 'both' && q[a.arg.hand] ? a.arg.hand : q.R && q.L ? 'both' : q.R ? 'R' : 'L';
    startSpot(q, { a: me.beat, b: me.beat + me.len, hand, m: me.i }, true);
  }
  return true;
}
const prof = chat({
  context: profContext, perform: profDo,
  keep(t) { const l = prefs.get('asks', []).filter((x) => x !== t); l.unshift(t); prefs.set('asks', l.slice(0, 50)); drawAsks(); },
  closed(acted) { if (!acted) resume?.(); resume = null; if (!acted && !$('song').hidden) songPage(); },
});
function drawAsks() { const l = prefs.get('asks', []); $('asks').hidden = !l.length; $('asks-list').replaceChildren(...l.map((t) => el('li', { textContent: t }))); }
drawAsks();
$('asks-clear').onclick = () => { prefs.set('asks', []); drawAsks(); };
$('asks-copy').onclick = async () => {
  const text = prefs.get('asks', []).join('\n');
  try { await navigator.clipboard.writeText(text); $('asks-copy').textContent = 'Copié'; setTimeout(() => { $('asks-copy').textContent = 'Copier'; }, 2000); } catch { ask({ title: 'Mes demandes', text, no: null }); }
};
// un avis, avec l'endroit où l'on en est. La personne relit tout, puis choisit elle-même à qui l'envoyer
function opinionNow() {
  const gym = S.rec?.kind === 'gym' && S.back, rec = gym ? gym.rec : S.rec || records().find((r) => r.used), m = gym ? gym.model : S.rec && S.model, run = S.run && !S.run.concert ? S.run : null, p = run && !gym ? run.p : null;
  return {
    title: rec?.title, level: rec?.opt.level, pct: rec?.pct, passage: p && p.i + 1, of: m?.coach.passages.length, measure: run && !gym && eng.song ? eng.song.measureAt(eng.song.toBeat(Math.max(0, eng.pos))) + 1 : 0,
    step: course.on ? course.where : gym ? 'petit exercice' : run && ((m && stepInfo(m.coach, run.step)?.name) || (run.whole ? 'morceau en entier' : run.free ? 'jeu libre' : '')), hand: run?.drill?.hand || '', weak: m ? m.coach.weak().map((w) => ({ m: w.spot.m + 1, hand: w.spot.hand })) : [],
    source: settings.source, noise: mic.noisy, ear: mic.how, device: device(navigator.userAgent, navigator.maxTouchPoints, !!window.midiweb),
  };
}
async function opinion() {
  const sum = summary(opinionNow()), box = $('op-text'), note = $('op-note'), told = note.textContent;
  $('op-sum').textContent = sum; box.value = prefs.get('opinion', '');
  box.oninput = () => { prefs.set('opinion', box.value); note.textContent = told; };
  $('op-send').textContent = navigator.share ? 'Envoyer' : 'Copier';
  $('op-send').onclick = async () => {
    const text = message(box.value, sum), done = (t) => { note.textContent = t; box.value = ''; prefs.set('opinion', ''); };
    if (!box.value.trim()) { note.textContent = 'Écris d’abord quelques mots.'; box.focus(); return; }
    if (navigator.share) { try { await navigator.share({ text }); done('Merci ! Ton avis est prêt à partir.'); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text); done('C’est copié. Colle-le dans un message.'); } catch { $('op-sum').textContent = text; getSelection().selectAllChildren($('op-sum')); note.textContent = 'Garde le doigt sur le texte ci-dessus pour le copier.'; }
  };
  await sheet($('opinion-box'));
  note.textContent = told;
}
$('opinion-go').onclick = $('opinion-here').onclick = opinion;
$('nav-prof').onclick = $('song-prof').onclick = () => prof.open();
$('ask-prof').onclick = () => { resume = hold(); hush(); quiet(); prof.open(); };

let rz = 0;
const redraw = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { if (!$('practice').hidden) { view.resize(); sizeStrip(); } else if (!$('lesson').hidden) course.refresh(); else if (!$('song').hidden && S.model) { const p = S.model.coach.passages[S.sel]; peek(p, STEPS[S.model.coach.stepFor(p)].hand || 'both'); } }); };
const ro = new ResizeObserver(() => { if (!$('practice').hidden) redraw(); });
ro.observe($('stage'));
let lastW = innerWidth;
addEventListener('resize', () => { if (innerWidth !== lastW || !$('practice').hidden) { lastW = innerWidth; redraw(); } });

// le clavier suit la musique, et ne bouge que si les prochaines notes sortent du cadre
let focusAt = -1;
function followKeys() {
  if (view.taps(eng)) { if (focusAt !== 'tap') { focusAt = 'tap'; view.setFocus([{ midi: eng.opt.tap }]); } return; }
  const run = S.run, s = eng.song, m = s.measureAt(s.toBeat(Math.max(0, eng.pos)) + 0.01);
  if (m === focusAt || settings.source === 'touch' && run?.p) return;
  const first = focusAt === -1, r = eng.opt.range, end = Math.min(s.measures.length - 1, m + 1);
  focusAt = m;
  const near = s.notes.filter((n) => n.m >= m && n.m <= end && (!r || (n.beat >= r[0] - 0.02 && n.beat < r[1])) && (eng.opt.hands === 'both' || n.hand === eng.opt.hands));
  if (!near.length) return;
  if (first) view.setFocus(near); else view.follow(near);
}

let lastWhere = '', muted = false;
function loop() {
  requestAnimationFrame(loop);
  piano.watch();
  // le jeu continue sans le son ; on ne le dit que si le son ne revient pas tout seul
  if (!muted && piano.nap > 2000 && eng.playing && !mic.on) { muted = true; say(MUTE, 0); }
  if (muted && !piano.stuck) { muted = false; if ($('say').textContent === tie(MUTE)) hush(); }
  if (mic.on) { const v = `${Math.max(0, Math.min(100, Math.round(140 + 40 * Math.log10(mic.level + 1e-5))))}%`; $('level').style.setProperty('--v', v); if (checking) $('heard').style.setProperty('--v', v); }
  if ($('practice').hidden || !eng.song) return;
  eng.frame(); tickSession();
  followKeys();
  // un saut du morceau (note jouée en avance) se voit comme un glissement
  const at = eng.pos; eng.pos += eng.lag || 0; view.draw(eng); eng.pos = at;
  if (S.run?.concert) { if (scrub === null) $('seek').value = eng.pos; $('seek').style.setProperty('--p', `${100 * eng.pos / eng.song.duration}%`); const t = mmss(eng.pos); if ($('t-now').textContent !== t) $('t-now').textContent = t; }
  if (S.run?.free && (stripDirty || stripPos !== eng.pos)) { drawStrip(); stripPos = eng.pos; stripDirty = false; }
  const s = eng.song, m = s.measureAt(s.toBeat(Math.max(0, eng.pos))), w = `${S.ses && innerWidth >= 600 ? `${S.ses.part.name} : ` : ''}${S.run?.tune ? `${S.run.where}, mesure` : S.run?.gym ? 'exercice, mesure' : S.run?.p ? `passage ${S.run.p.i + 1}, mesure` : 'mesure'} ${m + 1}${S.run?.p && !S.run.tune && (!S.run.gym || innerWidth < 600) ? '' : ` sur ${s.measures.length}`}`;
  if (w !== lastWhere) { lastWhere = w; $('where').textContent = w[0].toUpperCase() + w.slice(1); }
}

// --- démarrage --------------------------------------------------------------------------------------
piano.volume = settings.vol;
view.mode = settings.view;
document.fonts.load('40px Bravura', '\uE050').catch(() => {});
goTab('now'); show('home'); offerInstall(); course.page();
await store.open();
await home();
document.fonts.load('700 17px Gabarito').then(() => { if (!$('home').hidden) home(); }, () => {});
let again = null;
try { again = sessionStorage.getItem('lexo.open'); } catch { /* sans importance */ }
if (again) { const r = records().find((x) => x.id === again); if (r) openSong(r); }
requestAnimationFrame(loop);
// des progrès arrivent d'un autre appareil : la page se met à jour, sans rien interrompre
store.connect(() => { if (!$('home').hidden) home(); else if (S.rec && !$('song').hidden) redo().catch(() => {}); }).catch(() => {});
// installée, l'application garde toute la bibliothèque sur l'appareil, sans gêner le démarrage
async function keepAll() {
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  const todo = [...new Set(TEXTS.flatMap(script))].map((id) => `assets/voice/${id}.mp3`).concat(CATALOG.flatMap(({ id }) => [`assets/pieces/${id}.json`, `assets/covers/${id}.jpg`, `assets/scenes/${id}.jpg`]));
  for (const u of todo) { if (!(await caches.match(u))) await fetch(u).then((r) => r.blob()).catch(() => {}); }
}
if ('serviceWorker' in navigator && isSecureContext && window === top) navigator.serviceWorker.register('sw.js').then(() => setTimeout(() => keepAll().catch(() => {}), 4000)).catch(() => {});
// ouvert depuis le bouton « Ouvrir avec le câble » : on teste le piano tout de suite
if (/[?&]cable\b/.test(location.search) && midiSupported()) { settings.source = 'midi'; saveSettings(); midi.start().then(() => { midi.seen = true; return checkNote(true); }).catch(() => {}); }
window.lexo = { eng, view, mic, piano, S, settings, store, home, course };
