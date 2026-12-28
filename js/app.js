import { parseMidi } from './midi-file.js';
import { parseMusicXml } from './musicxml.js';
import { buildSong, defaultHands, nameFr, spell } from './song.js';
import { Piano } from './audio.js';
import { MidiInput, MicInput, midiSupported } from './inputs.js';
import { Engine } from './engine.js';
import { View, C } from './view.js';
import { EXAMPLES } from './examples.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);
const { prefs } = store;
const piano = new Piano();
const view = new View($('cv'));
let rec = null, raw = null, song = null, wakeLock = null;
const settings = { view: 'both', names: true, accomp: true, ramp: false, volume: 0.9, ...prefs.get('settings', {}) };
const saveSettings = () => prefs.set('settings', settings);

const eng = new Engine(piano, {
  state: refreshPlay,
  judge: (m, ok) => {
    const a = rec.stats.m; const v = a[m];
    a[m] = v === undefined || v === null ? (ok ? 0.5 : 0) : v + ((ok ? 1 : 0) - v) * 0.22;
    stripDirty = true;
  },
  wrong: (midi, step) => { if (step && eng.opt.input !== 'touch') say(`${noteName(midi)} : ce n’est pas la bonne note`, 900); },
  end: finished,
});
const noteName = (m) => nameFr(spell(m, song ? song.measures[song.measureAt(song.toBeat(eng.pos))].fifths : 0));

// --- messages et boîtes de dialogue ---------------------------------------
let sayT;
function say(t, ms = 2600) { $('say').textContent = t; $('say').style.top = `${(view.mode === 'both' ? view.sh || 0 : 0) + 10}px`; $('say').classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => $('say').classList.remove('on'), ms); }

function ask({ title, text = '', ok = 'D’accord', cancel = true, input }) {
  const d = $('ask');
  $('a-title').textContent = title; $('a-text').textContent = text; $('a-ok').textContent = ok;
  $('a-no').hidden = !cancel;
  $('a-input').hidden = input === undefined; $('a-input').value = input ?? '';
  d.returnValue = 'no';
  d.showModal();
  return new Promise((res) => d.addEventListener('close', () => res(d.returnValue === 'ok' ? (input === undefined ? true : $('a-input').value.trim()) : null), { once: true }));
}

function seg(id, value, on) {
  const set = (v) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v); };
  for (const b of $(id).children) b.onclick = () => { set(b.dataset.v); on(b.dataset.v); };
  set(value);
  return set;
}

// --- bibliothèque -----------------------------------------------------------
const heatColor = (v) => (v === undefined || v === null ? '#d5dddf' : v > 0.75 ? '#2fa559' : v > 0.45 ? '#8fcf8a' : v > 0.2 ? '#ffb08f' : '#e8573a');

function exampleRec(e) {
  const s = prefs.get('ex.' + e.id, {});
  return { id: e.id, title: e.title, by: e.by, example: e, stats: { m: [], best: {}, ...s.stats }, opt: s.opt || {}, used: s.used || 0 };
}

async function list() {
  const saved = (await store.all()).sort((a, b) => (b.used || b.added) - (a.used || a.added));
  const rows = [...saved, ...EXAMPLES.map(exampleRec)];
  $('songs').replaceChildren(...rows.map((r) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.className = 'open';
    const t = document.createElement('div'), name = document.createElement('b'), sub = document.createElement('span');
    name.textContent = r.title;
    sub.textContent = r.example ? `Exemple, ${r.by}` : `${r.measures} mesures, ${clock(r.duration)}`;
    t.append(name, sub);
    const heat = document.createElement('div'); heat.className = 'heat';
    const n = r.measures || r.stats.m.length || 12;
    for (let i = 0; i < Math.min(n, 120); i++) { const c = document.createElement('i'); c.style.background = heatColor(r.stats.m[Math.floor(i * n / Math.min(n, 120))]); heat.append(c); }
    const best = document.createElement('span'); best.className = 'best';
    const bs = Object.values(r.stats.best); best.textContent = bs.length ? `${Math.max(...bs)} %` : r.stats.m.length ? 'En cours' : 'Nouveau';
    b.append(t, heat, best);
    b.onclick = () => openSong(r);
    li.append(b);
    li.classList.toggle('ex', !!r.example);
    if (!r.example) {
      li.append(icon('Renommer ' + r.title, 'M4 20l1-4L16 5l3 3L8 19z', async () => { const v = await ask({ title: 'Renommer le morceau', input: r.title, ok: 'Renommer' }); if (v) { r.title = v; await store.put(r); list(); } }));
      li.append(icon('Supprimer ' + r.title, 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', async () => { if (await ask({ title: `Supprimer « ${r.title} » ?`, text: 'Le morceau et tes progrès seront effacés de cet appareil.', ok: 'Supprimer' })) { await store.del(r.id); list(); } }));
    }
    return li;
  }));
  const days = prefs.get('days', {}), now = new Date();
  let min = 0;
  for (let i = 0; i < 7; i++) min += days[dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i))] || 0;
  if (min >= 60) $('week').textContent = `${Math.round(min / 60)} min de piano ces 7 derniers jours.`;
}
function icon(label, d, on) {
  const b = document.createElement('button'); b.className = 'ico'; b.setAttribute('aria-label', label);
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.append(p); b.append(s); b.onclick = on;
  return b;
}
const clock = (s) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')}`;
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

const parse = (kind, data) => (kind === 'mid' ? parseMidi(data) : parseMusicXml(data));

async function importFiles(files) {
  let last = null;
  for (const f of files) {
    try {
      const data = await f.arrayBuffer(), h = String.fromCharCode(...new Uint8Array(data.slice(0, 5)));
      if (h.startsWith('%PDF') || /^image\//.test(f.type)) {
        await ask({ title: 'Il me faut le fichier MIDI', text: `« ${f.name} » est une image de la partition : l’application ne peut pas y lire les notes. Importe plutôt la version MIDI (.mid) ou MusicXML (.mxl) du morceau. Sur MuseScore, elle se trouve dans le même menu de téléchargement que le PDF.`, cancel: false });
        continue;
      }
      const kind = h.startsWith('MThd') || h.startsWith('RIFF') ? 'mid' : 'xml';
      const r = await parse(kind, data), s = buildSong(r);
      let title = f.name.replace(/\.[^.]+$/, '').replace(/^[0-9a-f]{8}-/, '').replace(/[_-]+/g, ' ').trim();
      title = title.charAt(0).toUpperCase() + title.slice(1);
      last = { id: `s${Date.now()}${Math.floor(Math.random() * 1e4)}`, title: title || 'Sans titre', kind, data, added: Date.now(), measures: s.measures.length, duration: s.duration, stats: { m: [], best: {} }, opt: {} };
      await store.put(last);
    } catch (e) {
      await ask({ title: 'Fichier non reconnu', text: `« ${f.name} » : ${e.message}`, cancel: false });
    }
  }
  await list();
  if (last && files.length === 1) openSong(last);
}

// --- écran de travail --------------------------------------------------------
async function openSong(r) {
  try { raw = r.example ? r.example.raw() : await parse(r.kind, r.data); } catch (e) { say(e.message); return; }
  rec = r;
  rec.used = Date.now();
  const o = { mode: 'learn', hands: 'both', rate: 1, level: 'full', ...rec.opt };
  o.tracks = o.tracks?.length === raw.tracks.length ? o.tracks : defaultHands(raw);
  rec.opt = o;
  try { sessionStorage.setItem('lexo.open', r.id); } catch { /* sans importance */ }
  $('home').hidden = true; $('practice').hidden = false;
  $('title').textContent = r.title;
  eng.pause();
  eng.opt.mode = o.mode; eng.opt.hands = o.hands; eng.opt.rate = o.rate; eng.opt.accomp = settings.accomp;
  rebuild();
  setMode(o.mode); setHands(o.hands); showRate(); showLoop();
  view.mode = settings.view; view.names = settings.names;
  view.resize(); sizeStrip();
}

function rebuild() {
  const s = buildSong(raw, { hands: rec.opt.tracks, level: rec.opt.level });
  if (!s.notes.length) { say('Choisis au moins une piste à jouer.'); return; }
  song = s;
  view.setSong(song);
  eng.load(song);
  showLoop();
  stripDirty = true;
}

async function save() {
  if (!rec) return;
  if (rec.example) prefs.set('ex.' + rec.id, { stats: rec.stats, opt: rec.opt, used: rec.used });
  else await store.put(rec).catch(() => {});
}

async function leave() {
  eng.pause();
  if (mic.on) stopMic();
  await save();
  try { sessionStorage.removeItem('lexo.open'); } catch { /* sans importance */ }
  $('practice').hidden = true; $('home').hidden = false;
  rec = null; song = null;
  await list(); deco();
}

function refreshPlay() {
  $('pico').setAttribute('d', eng.playing ? 'M7 4h3v16H7zM14 4h3v16h-3z' : 'M7 4l13 8-13 8z');
  $('play').setAttribute('aria-label', eng.playing ? 'Pause' : 'Démarrer');
  if (eng.playing) { began = Date.now(); navigator.wakeLock?.request('screen').then((l) => { wakeLock = l; }).catch(() => {}); } else {
    if (began) { const d = prefs.get('days', {}), k = dayKey(new Date()); d[k] = (d[k] || 0) + Math.min(3600, (Date.now() - began) / 1000); prefs.set('days', d); began = 0; }
    wakeLock?.release().catch(() => {}); wakeLock = null;
    save();
  }
}
let began = 0;

async function toggle() {
  if (eng.playing) { eng.pause(); return; }
  await piano.start();
  if (!piano.buf.size) await Promise.race([piano.loading, new Promise((r) => setTimeout(r, 2500))]);
  if (eng.opt.mode !== 'listen' && !mic.on && !midi.names.length && !toldInput) { toldInput = true; say('Active le micro ou le MIDI pour que je t’entende. Tu peux aussi toucher le clavier à l’écran.', 5000); }
  eng.play();
}
let toldInput = false;

const setMode = seg('mode', 'learn', (v) => { rec.opt.mode = v; eng.set({ mode: v }); });
const setHands = seg('hands', 'both', (v) => { rec.opt.hands = v; eng.set({ hands: v }); });
function setRate(r) { r = Math.max(0.2, Math.min(1.5, Math.round(r * 20) / 20)); rec.opt.rate = r; eng.set({ rate: r }); showRate(); }
function showRate() { $('rate').textContent = `${Math.round(eng.opt.rate * 100)} %`; }

function setLoop(l) {
  if (l) { const n = song.measures.length - 1; l = [Math.max(0, Math.min(l[0], n)), Math.max(0, Math.min(l[1], n))]; if (l[0] > l[1]) l.reverse(); }
  eng.set({ loop: l });
  showLoop();
}
function showLoop() {
  const l = eng.opt.loop;
  $('loop').setAttribute('aria-pressed', !!l); $('loopbox').hidden = !l;
  if (l) { $('l0').textContent = `de ${l[0] + 1}`; $('l1').textContent = `à ${l[1] + 1}`; }
  stripDirty = true;
}

function finished(res, looping) {
  if (res.mode === 'listen' || !res.total) return;
  if (res.mode === 'play' && !looping && rec.opt.level === 'full') rec.stats.best[res.hands] = Math.max(rec.stats.best[res.hands] || 0, Math.round(res.score * Math.min(1, res.rate)));
  save();
  if (looping) {
    if (settings.ramp && res.score >= 90 && eng.opt.rate < 1) { setRate(eng.opt.rate + 0.05); say(`${res.score} % : on accélère à ${Math.round(eng.opt.rate * 100)} %`); } else say(`Passage réussi à ${res.score} %`);
    return;
  }
  const learn = res.mode === 'learn', per = [...res.per].sort((a, b) => a[0] - b[0]);
  $('r-title').textContent = res.score >= 95 ? 'Superbe' : res.score >= 80 ? 'Très bien' : res.score >= 55 ? 'Ça vient' : 'Bon début';
  $('r-score').textContent = `${res.score} %`;
  $('r-line').textContent = learn ? `${res.ok} accords ou notes trouvés du premier coup sur ${res.total}` : `${res.ok} notes justes sur ${res.total}, ${res.wrong} en trop, à ${Math.round(res.rate * 100)} % de la vitesse`;
  $('r-bars').replaceChildren(...per.map(([, [ok, no]]) => { const i = document.createElement('i'), v = ok / (ok + no); i.style.height = `${8 + 92 * v}%`; i.style.background = heatColor(v * 0.95); return i; }));
  // passage le plus faible sur quatre mesures
  let worst = null;
  for (const [m] of per) {
    let ok = 0, no = 0;
    for (const [k, [a, b]] of per) if (k >= m && k < m + 4) { ok += a; no += b; }
    const v = ok / (ok + no);
    if (no && (!worst || v <= worst.v + 1e-9)) worst = { m, v };
  }
  const tips = [];
  if (!learn && Math.abs(res.bias) > 0.06) tips.push(res.bias < 0 ? 'Tu joues un peu en avance sur le temps.' : 'Tu joues un peu en retard sur le temps.');
  if (worst) tips.push(`Le passage le plus fragile commence à la mesure ${worst.m + 1}.`);
  $('r-tip').textContent = tips.join(' ');
  $('r-fix').hidden = !worst;
  if (worst) $('r-fix').textContent = `Travailler les mesures ${worst.m + 1} à ${Math.min(worst.m + 4, song.measures.length)}`;
  const d = $('result'); d.returnValue = 'ok'; d.showModal();
  d.addEventListener('close', () => {
    if (d.returnValue === 'again') { eng.seek(0); toggle(); }
    if (d.returnValue === 'fix' && worst) { setMode('learn'); rec.opt.mode = 'learn'; eng.set({ mode: 'learn' }); setLoop([worst.m, worst.m + 3]); toggle(); }
  }, { once: true });
}

// --- entrées -----------------------------------------------------------------
const touch = new Map();
let lastGood = -9, heardT = 0;
const mic = new MicInput(piano, () => eng.expected(), (m) => { lastGood = piano.time; clearTimeout(heardT); eng.noteOn(m, 'mic'); }, (m) => {
  // une harmonique peut passer pour une note : on ne parle que si rien de juste n'arrive autour
  if (!eng.playing || eng.opt.mode !== 'learn' || piano.time - lastGood < 0.5) return;
  clearTimeout(heardT);
  heardT = setTimeout(() => {
    if (!eng.playing) return; say(`J’entends : ${noteName(m)}`, 900); eng.pressed.set(m, { kind: 'free', until: piano.time + 0.3 });
  }, 220);
});
const midi = new MidiInput((n, v) => { eng.noteOn(n, 'midi'); void v; }, (n) => eng.noteOff(n), (names) => {
  $('midi').setAttribute('aria-pressed', names.length > 0);
  if (names.length) { eng.opt.input = 'midi'; say(`Piano connecté : ${names[0]}`); } else if (eng.opt.input === 'midi') eng.opt.input = 'touch';
});
function stopMic() { mic.stop(); $('mic').setAttribute('aria-pressed', false); if (eng.opt.input === 'mic') eng.opt.input = midi.names.length ? 'midi' : 'touch'; }
mic.onStop = stopMic;

$('mic').onclick = async () => {
  if (mic.on) { stopMic(); return; }
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotAllowedError');
    await mic.start();
    eng.opt.input = 'mic';
    $('mic').setAttribute('aria-pressed', true);
    say(eng.opt.accomp && eng.opt.hands !== 'both' ? 'Je t’écoute. Mets un casque pour que le micro n’entende que ton piano.' : 'Je t’écoute. Pose l’appareil sur le piano.', 4000);
  } catch (e) {
    ask({ title: 'Le micro n’est pas disponible', text: e.name === 'NotFoundError' ? 'Aucun micro n’a été trouvé sur cet appareil.' : 'Autorise le micro quand le navigateur le demande, puis réessaie. Si tu es dans l’application Claude, ouvre plutôt cette page dans Safari ou Chrome : le micro y est bloqué.', cancel: false });
  }
};
$('midi').onclick = async () => {
  if (!midiSupported()) { ask({ title: 'Pas de MIDI dans ce navigateur', text: 'Sur iPad et iPhone, utilise le micro. Pour brancher ton piano numérique en USB, ouvre l’application dans Chrome ou Edge sur ton ordinateur.', cancel: false }); return; }
  try { await piano.start(); if (!(await midi.start()).length) say('Aucun piano détecté. Branche-le en USB et allume-le.', 4000); } catch { ask({ title: 'Accès MIDI refusé', text: 'Autorise les appareils MIDI pour cette page dans les réglages du navigateur.', cancel: false }); }
};

// clavier à l'écran, et défilement au doigt
const cv = $('cv');
cv.addEventListener('pointerdown', async (e) => {
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, k = view.keyAt(x, y);
  cv.setPointerCapture(e.pointerId);
  if (k !== null) {
    const p = piano.start();
    eng.noteOn(k, 'touch');
    touch.set(e.pointerId, { k });
    await p;
    const v = piano.note(k, 85, 0, null), t = touch.get(e.pointerId);
    if (t && t.k === k) t.v = v; else piano.release(v);
  } else if (y < view.ky) touch.set(e.pointerId, { drag: true, x, y, sheet: y < view.sh, pos: eng.pos, beat: song.toBeat(eng.pos) });
});
cv.addEventListener('pointermove', (e) => {
  const t = touch.get(e.pointerId);
  if (!t?.drag) return;
  const r = cv.getBoundingClientRect(), dx = e.clientX - r.left - t.x, dy = e.clientY - r.top - t.y;
  if (!t.moved && Math.hypot(dx, dy) < 8) return;
  t.moved = true;
  eng.pause();
  eng.seek(t.sheet ? song.toSec(Math.max(0, t.beat - dx / view.ppb)) : t.pos + dy / view.pps);
});
for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, (e) => {
  const t = touch.get(e.pointerId);
  touch.delete(e.pointerId);
  if (t && t.k !== undefined) { eng.noteOff(t.k); piano.release(t.v); }
  if (ev === 'pointerup' && t?.drag && !t.moved) toggle();
});

// bandeau des mesures
const strip = $('strip');
let stripDirty = true, stripDrag = null;
function sizeStrip() { const d = window.devicePixelRatio || 1; strip.width = strip.clientWidth * d; strip.height = strip.clientHeight * d; stripDirty = true; }
function drawStrip() {
  const g = strip.getContext('2d'), n = song.measures.length, w = strip.width / n, h = strip.height, l = eng.opt.loop;
  g.fillStyle = '#0a2329'; g.fillRect(0, 0, strip.width, h);
  for (let i = 0; i < n; i++) {
    const v = rec.stats.m[i], inl = !l || (i >= l[0] && i <= l[1]);
    g.globalAlpha = inl ? 1 : 0.35;
    g.fillStyle = v === undefined || v === null ? '#2a5c67' : heatColor(v);
    g.fillRect(i * w, h * 0.22, Math.max(1, w - (w > 5 ? 1.5 : 0.4)), h * 0.56);
  }
  g.globalAlpha = 1;
  if (l) { g.strokeStyle = '#fff'; g.lineWidth = 2 * (window.devicePixelRatio || 1); g.strokeRect(l[0] * w + 1, h * 0.1, (l[1] - l[0] + 1) * w - 2, h * 0.8); }
  const b = song.toBeat(Math.max(0, eng.pos)), m = song.measures[song.measureAt(b)];
  g.fillStyle = '#fff'; g.fillRect((m.i + Math.min(1, (b - m.beat) / m.len)) * w - 1.5, 0, 3, h);
}
const stripAt = (e) => { const r = strip.getBoundingClientRect(); return Math.max(0, Math.min(song.measures.length - 1, Math.floor((e.clientX - r.left) / r.width * song.measures.length))); };
strip.onpointerdown = (e) => { strip.setPointerCapture(e.pointerId); stripDrag = { a: stripAt(e), x: e.clientX }; };
strip.onpointermove = (e) => { if (stripDrag && Math.abs(e.clientX - stripDrag.x) > 10) { stripDrag.moved = true; setLoop([stripDrag.a, stripAt(e)].sort((a, b) => a - b)); } };
strip.onpointerup = (e) => { if (stripDrag && !stripDrag.moved) { const m = stripAt(e), l = eng.opt.loop; if (l && (m < l[0] || m > l[1])) setLoop(null); eng.seek(song.measures[m].t); } stripDrag = null; };
strip.onpointercancel = () => { stripDrag = null; };

// --- commandes ------------------------------------------------------------------
$('import').onclick = () => $('file').click();
$('file').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; importFiles(f); };
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); if (!$('home').hidden && e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]); });
$('back').onclick = leave;
$('play').onclick = toggle;
$('restart').onclick = () => { eng.seek(eng.startT); };
$('slower').onclick = () => setRate(eng.opt.rate - 0.05);
$('faster').onclick = () => setRate(eng.opt.rate + 0.05);
$('loop').onclick = () => { if (eng.opt.loop) setLoop(null); else { const m = song.measureAt(song.toBeat(eng.pos)); setLoop([m, m + 3]); } };
const nudge = (i, d) => () => { const l = [...eng.opt.loop]; l[i] += d; if (l[0] <= l[1]) setLoop(l); };
$('l0m').onclick = nudge(0, -1); $('l0p').onclick = nudge(0, 1); $('l1m').onclick = nudge(1, -1); $('l1p').onclick = nudge(1, 1);
$('metro').onclick = () => { const v = !eng.opt.metro; eng.set({ metro: v }); $('metro').setAttribute('aria-pressed', v); };

$('gear').onclick = () => {
  eng.pause();
  seg('level-seg', rec.opt.level, (v) => { rec.opt.level = v; rebuild(); });
  seg('view-seg', settings.view, (v) => { settings.view = view.mode = v; view.layout(); saveSettings(); });
  $('names').checked = settings.names; $('accomp').checked = settings.accomp; $('ramp').checked = settings.ramp; $('vol').value = settings.volume;
  $('tracks').hidden = false;
  $('trackrows').replaceChildren(...raw.tracks.map((t, i) => {
    const l = document.createElement('label'), s = document.createElement('select'); l.className = 'trk'; s.id = `trk-${i}`;
    for (const [v, n] of [['R', 'Main droite'], ['L', 'Main gauche'], ['auto', 'Séparer les mains'], ['none', 'Ne pas jouer']]) s.add(new Option(n, v, false, rec.opt.tracks[i] === v));
    s.onchange = () => { rec.opt.tracks[i] = s.value; rebuild(); };
    const span = document.createElement('span'); span.textContent = `${t.name} ${raw.tracks.length > 1 ? i + 1 : ''} (${t.notes.length} notes)`;
    l.append(span, s);
    return l;
  }));
  $('settings').showModal();
};
$('names').onchange = (e) => { settings.names = view.names = e.target.checked; saveSettings(); };
$('accomp').onchange = (e) => { settings.accomp = e.target.checked; eng.set({ accomp: settings.accomp }); saveSettings(); };
$('ramp').onchange = (e) => { settings.ramp = e.target.checked; saveSettings(); };
$('vol').oninput = (e) => { settings.volume = +e.target.value; piano.setVolume(settings.volume); saveSettings(); };
$('settings').addEventListener('close', save);

addEventListener('keydown', (e) => {
  if ($('practice').hidden || document.querySelector('dialog[open]') || e.target.closest('button,input,select') && e.code !== 'Space') return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) toggle(); } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
    const m = song.measureAt(song.toBeat(eng.pos)) + (e.code === 'ArrowLeft' ? -1 : 1);
    if (song.measures[m]) eng.seek(song.measures[m].t);
  }
});
addEventListener('keyup', (e) => { if (e.code === 'Space' && !$('practice').hidden && !document.querySelector('dialog[open]')) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) eng.pause(); });

const ro = new ResizeObserver(() => { if (!$('practice').hidden) { view.resize(); sizeStrip(); } });
ro.observe($('stage'));

let lastWhere = '';
function loop() {
  requestAnimationFrame(loop);
  if ($('practice').hidden || !song) return;
  eng.frame();
  if (!song) return;
  view.draw(eng);
  if (eng.playing || stripDirty || drawStrip.at !== eng.pos) { drawStrip(); drawStrip.at = eng.pos; stripDirty = false; }
  const m = song.measureAt(song.toBeat(Math.max(0, eng.pos))), w = `Mesure ${m + 1} sur ${song.measures.length}, ♩ = ${Math.round(tempoAt() * eng.opt.rate)}`;
  if (w !== lastWhere) $('where').textContent = lastWhere = w;
  if (mic.on) $('level').style.setProperty('--v', `${Math.min(100, Math.round(140 + 40 * Math.log10(mic.level + 1e-5)))}%`);
}
const tempoAt = () => { const b = song.toBeat(Math.max(0, eng.pos)); return 60 / (song.toSec(b + 0.01) - song.toSec(b)) * 0.01; };

// --- illustration d'accueil : un grand clavier et des notes qui tombent ------------
function deco() {
  const c = $('deco'), d = Math.min(window.devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight, g = c.getContext('2d');
  if (!w) return;
  c.width = w * d; c.height = h * d; g.scale(d, d);
  const n = Math.max(9, Math.round(w / 62)), kw = w / n, ky = h - Math.min(150, h * 0.34);
  g.fillStyle = C.night; g.fillRect(0, 0, w, h);
  const right = (i) => i * kw > w * 0.44 || w < 560;
  const bars = [[0.52, 0.55, 0.3, 'R'], [0.6, 0.2, 0.3, 'R'], [0.68, 0.62, 0.38, 'R'], [0.76, 0.1, 0.36, 'R'], [0.84, 0.5, 0.24, 'R'], [0.91, 0.2, 0.42, 'R'], [0.97, 0.7, 0.3, 'R'], [0.46, 0.1, 0.26, 'L'], [0.56, 0.86, 0.14, 'L']];
  const lit = new Map();
  for (const [x, y, l, hand] of bars) {
    const i = Math.min(n - 1, Math.floor(x * n));
    if (w < 560 && y < 0.6) continue;
    if (!right(i)) continue;
    const y0 = y * ky, y1 = Math.min(ky, (y + l) * ky);
    const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, C[hand]); gr.addColorStop(1, C[hand + 'b']);
    g.fillStyle = gr; g.beginPath(); g.roundRect(i * kw + kw * 0.12, y0, kw * 0.76, y1 - y0 - 3, 9); g.fill();
    if (y1 >= ky - 1) lit.set(i, C[hand]);
  }
  g.fillStyle = '#081a1e'; g.fillRect(0, ky - 9, w, 9);
  g.fillStyle = C.felt; g.fillRect(0, ky - 5, w, 6);
  for (let i = 0; i < n; i++) {
    const gr = g.createLinearGradient(0, ky, 0, h), on = lit.get(i);
    gr.addColorStop(0, on || '#d8dcd9'); gr.addColorStop(0.12, on || '#fbfaf6'); gr.addColorStop(1, on || '#f1f1ec');
    g.fillStyle = gr; g.beginPath(); g.roundRect(i * kw + 1, ky, kw - 2, h - ky + 8, 0); g.fill();
  }
  for (let i = 1; i < n; i++) {
    if ([0, 3].includes(i % 7)) continue;
    const x = i * kw - kw * 0.29, bw = kw * 0.58, bh = (h - ky) * 0.62;
    g.fillStyle = '#0003'; g.beginPath(); g.roundRect(x + 5, ky, bw, bh + 5, [0, 0, 6, 6]); g.fill();
    g.fillStyle = '#0a1417'; g.beginPath(); g.roundRect(x, ky, bw, bh, [0, 0, 5, 5]); g.fill();
    g.fillStyle = '#2c3f45'; g.beginPath(); g.roundRect(x + 4, ky, bw - 8, bh - 10, [0, 0, 4, 4]); g.fill();
  }
}
const ro2 = new ResizeObserver(deco);
ro2.observe($('deco'));

// --- démarrage ---------------------------------------------------------------------
piano.volume = settings.volume;
document.fonts.load('40px Bravura', '\uE050').catch(() => {});
document.fonts.load('700 16px Figtree').catch(() => {});
if (!midiSupported()) $('midi').hidden = true;
if (!(await store.open())) $('week').textContent = 'Le stockage est désactivé dans ce navigateur : les morceaux importés seront oubliés à la fermeture.';
await list();
let again = null;
try { again = sessionStorage.getItem('lexo.open'); } catch { /* sans importance */ }
if (again) { const r = (await store.all()).find((x) => x.id === again) || EXAMPLES.filter((x) => x.id === again).map(exampleRec)[0]; if (r) openSong(r); }
requestAnimationFrame(loop);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.lexo = { eng, view, mic, get song() { return song; } };
