import { parseMidi } from './midi-file.js';
import { parseMusicXml } from './musicxml.js';
import { buildSong, defaultHands, nameFr, spell } from './song.js';
import { Piano } from './audio.js';
import { MidiInput, MicInput, midiSupported } from './inputs.js';
import { Engine } from './engine.js';
import { View } from './view.js';
import { Coach, STEPS } from './coach.js';
import { CATALOG } from './catalog.js';
import { decode } from './catalog-format.js';
import { info, coverOf, picture, fromPhoto } from './cover.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);
const { prefs } = store;
const piano = new Piano();
const view = new View($('cv'));
const settings = { view: 'both', names: true, accomp: true, metro: false, vol: 1.5, source: null, ...prefs.get('settings2', {}) };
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
function say(t, ms = 2600) { const s = $('say'); s.textContent = t; s.style.top = `${(view.mode === 'both' ? view.sh || 0 : 0) + 10}px`; s.classList.add('on'); clearTimeout(sayT); if (ms) sayT = setTimeout(hush, ms); }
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
async function piece(id) { const r = await fetch(`assets/pieces/${id}.json`); if (!r.ok) throw new Error('il n’est pas encore sur cet appareil. Reviens avec une connexion.'); return decode(await r.json()); }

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
  const m = { key, rec, raw, song, tracks, level, coach: new Coach(song, rec, level) };
  models.set(rec.id, m);
  return m;
}
const pic = (rec, cls = '') => { const i = el('img', { className: `cover ${cls}`, src: coverOf(rec), alt: '', decoding: 'async' }); return i; };
// une case par passage : pleine quand il est appris
function segs(node, m, sel = null) {
  node.replaceChildren(...m.coach.passages.map((p, i) => { const s = el('i', { className: i === sel ? 'sel' : '' }); s.style.flexGrow = p.b - p.a + 1; s.style.setProperty('--p', `${Math.round(m.coach.progress(p) * 100)}%`); return s; }));
}
const clock = (s) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)}\u00a0min\u00a0${String(Math.round(s % 60)).padStart(2, '0')}`);
const save = (rec = S.rec) => { if (!rec) return null; if (S.model?.rec === rec) rec.pct = pct(S.model); return store.put(rec); };

function stepText(m, n) {
  if (n.whole) return 'Jouer le morceau en entier';
  return `${n.review ? 'Réviser le passage' : 'Passage'} ${n.p.i + 1} : ${n.review ? 'en rythme' : STEPS[n.step].name.toLowerCase()}`;
}
const pct = (m) => Math.round(m.coach.total() * 100);

// --- accueil --------------------------------------------------------------------
const LEVELS = ['', 'Débutant', 'Facile', 'Intermédiaire', 'Avancé'];
const STARS = ['elise', 'clair-de-lune', 'gymnopedie-1', 'nocturne-2', 'clair-de-lune-b', 'entertainer', 'marche-turque', 'roi-montagne', 'ex-prelude', 'fantaisie-impromptu', 'arabesque-1', 'reverie'];
const FOLK = CATALOG.filter((p) => !p.typ).map((p) => p.id);
const byline = (r) => info(r)?.by || 'Ma partition';
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase();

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
function shelf(title, recs, first = []) {
  const ids = recs.map((r) => r.id), ul = el('ul', { className: 'tiles' }, ...first, ...recs.map((r) => tile(r, ids)));
  return el('section', { className: 'shelf' }, el('h2', { textContent: title }), ul);
}
let homeJob = 0;
async function home() {
  const job = ++homeJob, recs = records(), at = new Map(recs.map((r) => [r.id, r]));
  const mine = recs.filter((r) => r.kind !== 'ex' || r.used), started = recs.some((r) => r.used);
  // progrès des fiches plus anciennes, qui ne le notaient pas encore
  for (const r of mine) if (r.pct === undefined && r.stats.coach) { try { r.pct = pct(await modelOf(r)); } catch { /* affiché sans progrès */ } }
  const top = started ? recs[0] : at.get('elise');
  let m = null;
  if (started) { try { m = await modelOf(top); } catch { /* la page du morceau dira pourquoi */ } }
  if (job !== homeJob) return;
  $('hero-title').textContent = started ? top.title : 'Choisis un morceau et apprends-le pas à pas';
  $('hero-line').textContent = started ? [byline(top), top.pct ? `${top.pct} % appris` : ''].filter(Boolean).join(', ') : `${CATALOG.length} morceaux gratuits, et tes propres partitions.`;
  $('hero-go').textContent = started ? (m ? `Continuer · ${stepText(m, m.coach.next())}` : 'Ouvrir') : `Commencer avec ${top.title}`;
  $('hero-go').onclick = () => openSong(top);
  $('hero-hear').onclick = () => { S.queue = null; listenTo(top, 'home'); };
  $('hero-art').replaceChildren(...(started ? [top] : [at.get('gymnopedie-1'), at.get('invention-1'), top]).map((r) => pic(r)));
  $('hero-bg').src = coverOf(top);
  const add = el('button', { className: 'add', id: 'import' }, el('span', {}, svg(ICON.plus)), el('b', { textContent: 'Ajouter' }), el('small', { textContent: 'MIDI ou MusicXML' }));
  add.onclick = () => $('file').click();
  const pick = (ids) => ids.map((id) => at.get(id)), lv = (n) => CATALOG.filter((p) => p.lv === n && p.typ).map((p) => at.get(p.id));
  const scroll = [...$('shelves').querySelectorAll('.tiles')].map((u) => u.scrollLeft);
  $('shelves').replaceChildren(shelf('Mes morceaux', mine, [el('li', {}, add)]), shelf('Les incontournables', pick(STARS)), shelf('Les airs que tout le monde connaît', pick(FOLK)), shelf('Débutant', lv(1)), shelf('Facile', lv(2)), shelf('Intermédiaire', lv(3)), shelf('Avancé', lv(4)));
  [...$('shelves').querySelectorAll('.tiles')].forEach((u, i) => { u.scrollLeft = scroll[i] || 0; });
  find();
  drawWeek();
}
function find() {
  const q = plain($('find').value.trim()), on = !!q;
  $('shelves').hidden = on; $('found').hidden = !on;
  if (!on) return;
  const l = records().filter((r) => q.split(/\s+/).every((w) => plain(`${r.title} ${byline(r)}`).includes(w))), ids = l.map((r) => r.id);
  $('found').replaceChildren(l.length ? el('ul', { className: 'tiles grid' }, ...l.map((r) => tile(r, ids))) : el('p', { textContent: 'Rien à ce nom. Si tu as la partition en MIDI, touche Ajouter.' }));
}
$('find').oninput = find;
$('credits').append(...CATALOG.filter((p) => p.typ).map((p) => el('li', { textContent: `${p.title}, ${p.by} : gravure ${p.typ}, ${p.lic}. Pochette : ${p.art}.` })), ...CATALOG.filter((p) => !p.typ).map((p) => el('li', { textContent: `${p.title} : arrangement Lexo Piano. Pochette : ${p.art}.` })));
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
function drawWeek() {
  const days = prefs.get('days', {}), now = new Date(), list = [];
  let min = 0;
  for (let i = 6; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i), s = days[dayKey(d)] || 0; min += s; list.push(el('li', { textContent: 'DLMMJVS'[d.getDay()], className: s >= 30 ? 'on' : '' })); }
  $('week').hidden = min < 60;
  $('week-line').textContent = `${Math.round(min / 60)} min de piano cette semaine`;
  $('days').replaceChildren(...list);
}

async function importFiles(files) {
  let last = null;
  for (const f of files) {
    let rec;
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

// --- page d'un morceau -------------------------------------------------------------
function show(id) { for (const m of ['home', 'song', 'practice']) $(m).hidden = m !== id; if (id !== 'practice') scrollTo(0, 0); }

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
function songPage() {
  const { model: m, rec } = S, c = m.coach, p = c.passages[S.sel], n = c.next(), learned = c.toLearn().filter((x) => c.complete(x)).length;
  $('song-title').textContent = rec.title;
  $('song-line').textContent = n.whole ? 'Tu connais tous les passages. Bravo !' : learned ? `${learned} passage${learned > 1 ? 's' : ''} sur ${c.toLearn().length} appris` : `${c.toLearn().length} passages à apprendre`;
  $('song-by').textContent = info(rec) ? `${info(rec).by}, ${LEVELS[info(rec).lv].toLowerCase()}, ${clock(m.song.duration)}` : clock(m.song.duration);
  if ($('song-cover').getAttribute('src') !== coverOf(rec)) $('song-cover').src = $('song-bg').src = coverOf(rec);
  $('add-cover').hidden = !!rec.cover || rec.kind === 'ex';
  segs($('song-segs'), m, S.sel);
  $('p-title').textContent = `Passage ${S.sel + 1}`;
  const twin = p.same !== null;
  $('p-line').textContent = `Mesures ${p.a + 1} à ${p.b + 1}` + (twin ? `, identique au passage ${p.same + 1}` : '');
  $('p-prev').disabled = S.sel === 0; $('p-next').disabled = S.sel === c.passages.length - 1;
  const now = c.stepFor(p), all = c.complete(p);
  $('steps').replaceChildren(...c.steps(p).map((s) => {
    const done = c.isDone(p, s), i = el('i', {}, svg(done ? ICON.check : { listen: ICON.listen, R: ICON.hand, L: ICON.hand, both: ICON.both, tempo: ICON.tempo, link: ICON.link }[s]));
    if (s === 'R' && !done) i.style.transform = 'scaleX(-1)';
    const b = el('button', {}, i, STEPS[s].name);
    b.onclick = () => startStep(p, s);
    return el('li', { className: done ? 'done' : s === now && !all ? 'now' : '' }, b);
  }));
  const mine = !n.whole && c.root(p).i === n.p.i;
  if (n.whole) { $('go').textContent = 'Jouer le morceau en entier'; $('go').onclick = () => startWhole(); $('go-why').textContent = 'En rythme, du début à la fin.'; }
  else if (all && !n.review) { $('go').textContent = `Aller au passage ${n.p.i + 1}`; $('go').onclick = () => { S.sel = n.p.i; songPage(); }; $('go-why').textContent = 'Ce passage est appris. Touche une étape pour la refaire.'; }
  else if (mine && n.review) { $('go').textContent = 'Réviser ce passage en rythme'; $('go').onclick = () => startStep(p, 'tempo'); $('go-why').textContent = 'Tu ne l’as pas joué depuis quelques jours : une révision le fixe pour de bon.'; }
  else { $('go').textContent = STEPS[now].go; $('go').onclick = () => startStep(p, now); $('go-why').textContent = now === 'tempo' ? `À ${Math.round(c.rate(p, 'tempo') * 100)} % de la vitesse.` : ''; }
}
$('p-prev').onclick = () => { S.sel--; songPage(); };
$('p-next').onclick = () => { S.sel++; songPage(); };
$('song-segs').onclick = (e) => { const i = [...e.currentTarget.children].findIndex((s) => e.clientX < s.getBoundingClientRect().right + 1); S.sel = i < 0 ? S.model.coach.passages.length - 1 : i; songPage(); };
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

$('song-gear').onclick = async () => {
  const { rec, model: m } = S;
  const lines = { easy: 'La mélodie et une basse simple.', medium: 'Deux notes au plus par main.', full: 'Toutes les notes de la partition.' };
  const relevel = async (o) => { Object.assign(rec.opt, o); save(); S.model = await modelOf(rec); S.sel = Math.min(S.sel, S.model.coach.passages.length - 1); $('level-line').textContent = lines[S.model.level]; const n = S.model.coach.next(); S.sel = n.whole ? 0 : n.p.i; songPage(); };
  $('level-line').textContent = lines[m.level];
  seg('level-seg', m.level, (v) => relevel({ level: v }));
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
  end: finished,
});
const noteName = (m) => nameFr(spell(m, eng.song ? eng.song.measures[eng.song.measureAt(eng.song.toBeat(Math.max(0, eng.pos)))].fifths : 0));

function enter(run) {
  S.run = run;
  const m = S.model;
  $('title').textContent = run.title;
  $('freebar').hidden = $('strip').hidden = !run.free;
  $('player').hidden = $('seekrow').hidden = !run.concert;
  $('controls').hidden = $('source').hidden = !!run.concert;
  $('model').style.visibility = run.mode === 'listen' ? 'hidden' : '';
  show('practice');
  view.mode = settings.view; view.names = settings.names;
  if (eng.song !== m.song || view.song !== m.song) { view.setSong(m.song); eng.load(m.song); }
  view.setScene(null);
  picture(m.rec).then((i) => { if (S.run === run) view.setScene(i); }, () => {});
  eng.pause();
  eng.set({ mode: run.mode, hands: run.hands, rate: run.rate, loop: run.loop, once: !run.free, accomp: !!run.free && settings.accomp, metro: settings.metro });
  eng.refresh(); eng.seek(eng.startT);
  focusAt = -1;
  view.setFocus(run.loop ? eng.mine : null);
  view.resize(); sizeStrip(); showRate(); showSource(); refreshPlay();
  if (run.free) { setMode(run.mode); setHands(run.hands); }
  if (run.tip) say(run.tip, 0); else hush();
}
function startStep(p, step, extra = {}) {
  const c = S.model.coach, q = c.passages[S.sel] && c.root(c.passages[S.sel]) === c.root(p) ? c.passages[S.sel] : p;
  const mode = step === 'listen' ? 'listen' : step === 'tempo' || step === 'link' ? 'play' : 'learn';
  const loop = extra.loop || [step === 'link' && q.i ? c.passages[q.i - 1].a : q.a, q.b];
  S.sel = q.i;
  enter({ p: q, step, mode, hands: step === 'R' || step === 'L' ? step : 'both', loop, rate: c.rate(q, step), title: STEPS[step].name, tip: STEPS[step].tip, zoom: !!extra.loop });
}
function startWhole() { enter({ whole: true, step: 'whole', mode: 'play', hands: 'both', loop: null, rate: 0.8, title: S.rec.title, tip: 'Le morceau en entier, en rythme. Une mesure de décompte, puis c’est à toi.' }); }
function startFree(mode) { enter({ free: true, mode, hands: 'both', loop: null, rate: 1, title: S.rec.title }); }

// écouter un morceau entier, comme une vidéo
async function listenTo(rec, from) {
  const wait = ready(); // dans le toucher lui-même, sinon le téléphone refuse le son
  let m;
  try { m = await modelOf(rec); } catch (e) { ask({ title: 'Je n’ai pas pu ouvrir ce morceau', text: e.message, no: null }); return; }
  S.rec = rec; S.model = m;
  const run = { concert: true, from, mode: 'listen', hands: 'both', loop: null, rate: S.pace || 1, title: rec.title };
  enter(run);
  $('seek').max = m.song.duration; $('t-end').textContent = mmss(m.song.duration); showPace();
  if (!piano.buf.size) say('Je prépare le piano…', 0);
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
  eng.pause(); if (mic.on) stopMic(); hush();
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
async function ready() { await piano.start(); if (!piano.buf.size) await Promise.race([piano.loading, new Promise((r) => setTimeout(r, 2500))]); }

async function toggle() {
  const run = S.run;
  if (!run) return;
  if (eng.playing) { eng.pause(); if (run.model) endModel(); return; }
  const wait = ready();
  if (run.mode !== 'listen') { if (!(await ensureSource())) return; } else if (mic.on) stopMic();
  await wait;
  if (S.run !== run) return;
  hush();
  // sans écoute, l'application fait défiler et la personne se juge elle-même
  const mode = settings.source === 'self' && run.mode !== 'listen' ? 'follow' : run.mode;
  if (eng.opt.mode !== mode) eng.set({ mode });
  if (mode === 'follow' && run.mode === 'learn' && !run.slowed) { run.slowed = true; run.rate = 0.6; eng.set({ rate: 0.6 }); showRate(); }
  eng.play();
}
// écouter le modèle, puis revenir à l'exercice
async function playModel() {
  const run = S.run;
  if (run.model) { eng.pause(); endModel(); return; }
  eng.pause();
  if (mic.on) stopMic();
  run.model = true; run.back = eng.pos; hush();
  const wait = ready();
  eng.set({ mode: 'listen', rate: run.mode === 'learn' ? 0.8 : run.rate });
  eng.seek(run.free ? run.back : eng.startT);
  await wait;
  if (S.run === run && run.model) { eng.play(); refreshPlay(); }
}
function endModel() { const run = S.run; if (!run?.model) return; run.model = false; eng.set({ mode: run.mode, rate: run.rate }); eng.seek(run.free ? run.back : eng.startT); refreshPlay(); }
$('play').onclick = toggle;
$('model').onclick = playModel;

const setMode = seg('mode', 'learn', (v) => { S.run.mode = v; eng.set({ mode: v }); });
const setHands = seg('hands', 'both', (v) => { S.run.hands = v; eng.set({ hands: v }); });
function setRate(r) { r = Math.max(0.2, Math.min(1.5, Math.round(r * 20) / 20)); if (!S.run.model) S.run.rate = r; eng.set({ rate: r }); showRate(); }
function showRate() { $('rate').textContent = `${Math.round(eng.opt.rate * 100)} %`; }
$('slower').onclick = () => setRate(eng.opt.rate - 0.05);
$('faster').onclick = () => setRate(eng.opt.rate + 0.05);

// --- fin d'une étape ------------------------------------------------------------------
function finished(res) {
  const run = S.run;
  if (!run) return;
  if (run.model) { endModel(); say('À toi. Touche le bouton rond quand tu es prêt.', 0); return; }
  if (run.concert) {
    eng.seek(0);
    const nx = neighbour(1);
    result({ title: 'Envie de le jouer ?', line: `${S.rec.title}, ${S.model.coach.toLearn().length} passages à apprendre.`, acts: [{ label: 'Apprendre ce morceau', on: () => $('learn').onclick() }, { label: 'Réécouter', soft: true, on: toggle }, ...(nx.id !== S.rec.id ? [{ label: `Écouter ${nx.title}`, soft: true, on: () => listenTo(nx, run.from) }] : [])] });
    return;
  }
  if (run.free && (res.mode === 'listen' || !res.total)) { eng.seek(eng.startT); return; }
  if (mic.on) stopMic();
  if (run.mode === 'listen') { settle(100, res); return; }
  if (eng.opt.mode === 'follow') { result({ title: 'Comment c’était ?', line: 'Tu es seul juge : réponds franchement, je m’adapte.', self: true, res }); return; }
  settle(res.score, res);
}

const PRAISE = ['Bien joué', 'Bravo', 'Superbe', 'Très beau'];
function settle(score, res) {
  const run = S.run, c = S.model.coach;
  const again = { label: 'Refaire', soft: true, on: () => { eng.seek(eng.startT); toggle(); } };
  if (run.free || run.whole) {
    result({ title: score >= 90 ? 'Superbe' : score >= 70 ? 'Bien joué' : 'Ça vient', line: `${score} % de notes justes${biasText(res)}`, acts: [{ label: 'Revenir au morceau', on: leavePractice }, again] });
    return;
  }
  const { p, step } = run, was = c.complete(p);
  if (run.zoom) {
    const ok = score >= 70;
    result({ title: ok ? 'Mesure débloquée' : 'Encore un peu', line: ok ? 'Tu la tiens. Reprends maintenant tout le passage.' : 'Va plus lentement, note par note. Écouter le modèle aide aussi.', acts: ok ? [{ label: 'Reprendre le passage', on: () => startStep(p, step) }, again] : [{ ...again, soft: false }, { label: 'Reprendre le passage', soft: true, on: () => startStep(p, step) }] });
    return;
  }
  const passed = c.record(p, step, score), done = c.complete(p);
  save();
  if (step === 'listen') {
    const s = c.stepFor(p);
    result({ title: 'Tu l’as dans l’oreille ?', line: 'Réécoute autant que tu veux, puis commence à jouer.', acts: [{ label: STEPS[s].go, on: () => startStep(p, s) }, { ...again, label: 'Réécouter' }] });
    return;
  }
  if (!passed) {
    // la mesure qui résiste le plus
    let worst = null;
    for (const [m, [ok, no]] of res?.per || []) if (no && (!worst || ok / (ok + no) < worst.v)) worst = { m, v: ok / (ok + no) };
    const acts = [{ ...again, soft: false, label: 'Réessayer' }];
    if (worst && p.b > p.a) acts.unshift({ label: `Travailler juste la mesure ${worst.m + 1}`, on: () => startStep(p, step === 'link' ? 'both' : step, { loop: [worst.m, worst.m] }) });
    if (acts.length > 1) acts[1].soft = true;
    if (step === 'tempo' && res) acts.push({ label: 'Plus lentement', soft: true, on: () => { setRate(eng.opt.rate - 0.1); eng.seek(eng.startT); toggle(); } });
    result({ title: 'Presque', line: worst ? `C’est la mesure ${worst.m + 1} qui résiste. On la prend toute seule ?` : 'Reprends tranquillement, ça va venir.', acts });
    return;
  }
  const n = c.next();
  if (done && !was) {
    result({ title: 'Passage appris !', line: n.whole ? 'C’était le dernier. Tu connais tout le morceau.' : `Tu connais maintenant ${pct(S.model)} % du morceau.`, acts: [n.whole ? { label: 'Jouer le morceau en entier', on: startWhole } : { label: `Passage ${n.p.i + 1} : ${STEPS[n.step].name.toLowerCase()}`, on: () => { S.sel = n.p.i; startStep(n.p, n.step); } }, { label: 'C’est tout pour aujourd’hui', soft: true, on: leavePractice }] });
    return;
  }
  const s = done ? null : c.stepFor(p), same = s === step;
  result({
    title: PRAISE[Math.floor(Math.random() * PRAISE.length)],
    line: `${score >= 100 ? 'Sans une hésitation' : `${score} % ${run.mode === 'play' ? 'de notes justes' : 'du premier coup'}`}${biasText(res)}`,
    acts: [s ? { label: same ? `Encore, à ${Math.round(c.rate(p, s) * 100)} % de la vitesse` : STEPS[s].go, on: () => startStep(p, s) } : { label: 'Continuer', on: leavePractice }, again],
  });
}
const biasText = (r) => (r && r.mode === 'play' && Math.abs(r.bias) > 0.07 ? (r.bias < 0 ? ', un peu en avance sur le temps.' : ', un peu en retard sur le temps.') : '.');

function result({ title, line, acts = [], self, res }) {
  $('r-title').textContent = title; $('r-line').textContent = line;
  $('r-self').hidden = !self;
  const d = $('result');
  const close = () => { d.close(); };
  $('r-act').replaceChildren(...acts.map((a) => { const b = el('button', { type: 'button', className: a.soft ? 'soft' : 'big wide', textContent: a.label }); b.onclick = () => { close(); a.on(); }; return b; }));
  for (const b of $('r-self').children) b.onclick = () => { close(); settle(+b.dataset.s, null); };
  void res;
  $('r-cover').src = coverOf(S.rec); segs($('r-segs'), S.model, S.run?.p ? S.run.p.i : null);
  d.showModal();
}
$('result').addEventListener('cancel', (e) => { e.preventDefault(); $('result').close(); leavePractice(); });

// --- entrées : micro, câble, écran, ou sans écoute ------------------------------------------
const touch = new Map();
let lastGood = -9, heardT = 0, checking = false;
const mic = new MicInput(piano, () => eng.expected(), (m) => { lastGood = piano.time; clearTimeout(heardT); eng.noteOn(m, 'mic'); }, (m) => {
  if (checking) { $('heard-note').textContent = nameFr(spell(m)); $('check-line').textContent = 'Je t’entends bien. Essaie une autre note, ou continue.'; return; }
  if (!eng.playing || eng.opt.mode !== 'learn' || piano.time - lastGood < 0.5) return;
  clearTimeout(heardT);
  heardT = setTimeout(() => { if (!eng.playing) return; say(`J’entends : ${noteName(m)}`, 900); eng.pressed.set(m, { kind: 'free', until: piano.time + 0.3 }); }, 220);
});
const midi = new MidiInput((n) => { eng.noteOn(n, 'midi'); }, (n) => eng.noteOff(n), () => showSource());
function stopMic() { mic.stop(); showSource(); }
mic.onStop = () => showSource();

const SOURCES = {
  mic: ['Sur mon piano, au micro', 'Pose l’appareil sur le piano : je t’écoute jouer.', '#d42a50', 'Micro'],
  midi: ['Sur mon piano, avec un câble', 'Piano numérique relié en USB. C’est le plus précis.', '#1f5fd0', 'Câble'],
  touch: ['Sur l’écran', 'Pour essayer sans piano, avec les doigts.', '#1b8f57', 'Écran'],
  self: ['Sans m’écouter', 'La partition défile, et tu dis toi-même si c’était bien.', '#6d3f86', 'Sans écoute'],
};
function showSource() {
  const s = settings.source || 'mic', live = (s === 'mic' && mic.on) || (s === 'midi' && midi.names.length > 0);
  $('source-ico').setAttribute('d', ICON[s]); $('source-name').textContent = SOURCES[s][3];
  $('source').classList.toggle('live', live);
  $('source').setAttribute('aria-label', `Façon de jouer : ${SOURCES[s][0]}`);
}
async function chooseSource() {
  let picked = null;
  $('choices').replaceChildren(...Object.entries(SOURCES).filter(([k]) => k !== 'midi' || midiSupported()).map(([k, [t, d, color]]) => {
    const i = el('i', {}, svg(ICON[k])); i.style.background = color;
    const b = el('button', { type: 'button' }, i, el('span', {}, el('b', { textContent: t }), el('small', { textContent: d })));
    b.dataset.k = k;
    // le micro et le câble doivent être demandés dans le toucher lui-même
    b.onclick = () => { picked = k; settings.source = k; saveSettings(); $('input').close('ok'); };
    return b;
  }));
  await sheet($('input'));
  if (!picked) return false;
  showSource();
  if (!(await openSource())) return false;
  if (picked === 'mic') { checking = true; $('heard-note').textContent = '…'; $('check-line').textContent = 'J’écoute…'; await sheet($('check')); checking = false; }
  return true;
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
      if (!(await midi.start()).length) { await ask({ title: 'Je ne vois pas ton piano', text: 'Allume-le, branche le câble USB, puis relance.', no: null }); return false; }
    } catch { await ask({ title: 'Le câble est bloqué ici', text: 'Ce navigateur ou cette page n’autorise pas les pianos branchés. Utilise le micro à la place.', no: null }); settings.source = null; return false; }
  }
  showSource();
  return true;
}
const ensureSource = () => (settings.source ? openSource() : chooseSource());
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
  eng.seek(t.sheet ? eng.song.toSec(Math.max(0, t.beat - dx / view.ppb)) : t.pos + dy / view.pps);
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
  for (let i = 0; i < n; i++) { g.fillStyle = l && i >= l[0] && i <= l[1] ? '#ffd84d' : '#ffffff4d'; g.fillRect(i * w, h * 0.3, Math.max(1, w - (w > 5 ? 2 : 0.5)), h * 0.4); }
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
$('gear').onclick = () => {
  eng.pause();
  seg('view-seg', settings.view, (v) => { settings.view = view.mode = v; view.layout(); saveSettings(); });
  $('names').checked = settings.names; $('accomp').checked = settings.accomp; $('metro').checked = settings.metro; $('vol').value = settings.vol;
  $('accomp-row').hidden = !S.run?.free;
  sheet($('settings'));
};
$('names').onchange = (e) => { settings.names = view.names = e.target.checked; saveSettings(); };
$('metro').onchange = (e) => { settings.metro = e.target.checked; eng.set({ metro: settings.metro }); saveSettings(); };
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
  if ($('practice').hidden || document.querySelector('dialog[open]') || (e.target.closest('button,input,select') && e.code !== 'Space')) return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) toggle(); } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { const s = eng.song, m = s.measures[s.measureAt(s.toBeat(eng.pos)) + (e.code === 'ArrowLeft' ? -1 : 1)]; if (m) eng.seek(m.t); }
});
addEventListener('keyup', (e) => { if (e.code === 'Space' && !$('practice').hidden && !document.querySelector('dialog[open]')) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { eng.pause(); if (mic.on) stopMic(); } });

let rz = 0;
const redraw = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { if (!$('practice').hidden) { view.resize(); sizeStrip(); } }); };
const ro = new ResizeObserver(() => { if (!$('practice').hidden) redraw(); });
ro.observe($('stage'));
let lastW = innerWidth;
addEventListener('resize', () => { if (innerWidth !== lastW || !$('practice').hidden) { lastW = innerWidth; redraw(); } });

// sur petit écran, le clavier montre les notes du moment, pas tout le morceau
let focusAt = -1;
function followKeys() {
  if (!(S.run?.free || S.run?.concert) || innerWidth > 1000) return;
  const s = eng.song, m = s.measureAt(s.toBeat(Math.max(0, eng.pos)) + 0.01), ps = S.model.coach.passages, i = ps.findIndex((p) => m <= p.b);
  if (i === focusAt || i < 0) return;
  const first = focusAt < 0, end = Math.min(s.measures.length - 1, ps[i].b + 1); // une mesure d'avance : ses notes sont déjà à l'écran
  focusAt = i;
  const near = s.notes.filter((n) => n.m >= ps[i].a && n.m <= end);
  if (first) view.setFocus(near); else view.glide(near);
}

let lastWhere = '';
function loop() {
  requestAnimationFrame(loop);
  if (mic.on) { const v = `${Math.max(0, Math.min(100, Math.round(140 + 40 * Math.log10(mic.level + 1e-5))))}%`; $('level').style.setProperty('--v', v); if (checking) $('heard').style.setProperty('--v', v); }
  if ($('practice').hidden || !eng.song) return;
  eng.frame();
  followKeys();
  view.draw(eng);
  if (S.run?.concert) { if (scrub === null) $('seek').value = eng.pos; $('seek').style.setProperty('--p', `${100 * eng.pos / eng.song.duration}%`); const t = mmss(eng.pos); if ($('t-now').textContent !== t) $('t-now').textContent = t; }
  if (S.run?.free && (stripDirty || stripPos !== eng.pos)) { drawStrip(); stripPos = eng.pos; stripDirty = false; }
  const s = eng.song, m = s.measureAt(s.toBeat(Math.max(0, eng.pos))), w = `${S.run?.p ? `Passage ${S.run.p.i + 1}, mesure` : 'Mesure'} ${m + 1}${S.run?.p ? '' : ` sur ${s.measures.length}`}`;
  if (w !== lastWhere) $('where').textContent = lastWhere = w;
}

// --- démarrage --------------------------------------------------------------------------------------
piano.volume = settings.vol;
view.mode = settings.view;
document.fonts.load('40px Bravura', '\uE050').catch(() => {});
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
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.lexo = { eng, view, mic, piano, S, settings, store };
