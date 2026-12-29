// L'écran d'une leçon : une image, une phrase dite à voix haute, et un clavier. Les petites mélodies se jouent dans l'écran des morceaux.
// Rien n'est chronométré pour la personne : seules les cartes à lire avancent toutes seules, et on peut les revoir.
import { CHAPTERS, LESSONS, TEXTS } from './lessons.js';
import { Quiz, begun, isWhite, learnt, lesson, mergeCourse, named, nextLesson, pitches, progress, rank, review, start, tune } from './course.js';
import { Keys, ball, blackPacks, hands, litBy, pedal, sit, staff, values } from './lesson-art.js';

const OK = ['Oui.', 'C’est ça.', 'Parfait.'];
const IDLE = 7000; // la personne cherche depuis ce temps-là : on lui montre la touche

export function course(ctx) {
  const { $, el, svg, ICON, piano, prefs, settings, tie, reading, voice } = ctx;
  const load = () => mergeCourse(prefs.get('course', null), null);
  let st = load(), cur = null, turn = 0, timer = 0, idle = 0, t0 = 0, wake = null;
  voice.learn(TEXTS);
  const keep = () => prefs.set('course', st);
  const number = (l) => LESSONS.indexOf(LESSONS.find((x) => x.id === l.id)) + 1;
  const wait = (ms) => new Promise((ok) => { timer = setTimeout(ok, ms); });

  const keys = new Keys($('l-keys'), {
    down(m) { const v = piano.note(m, 85, 0, null); held.set(m, v); piano.start(); note(m, true, 'touch'); },
    up(m) { piano.release(held.get(m)); held.delete(m); off(m); },
  });
  const held = new Map();
  const touching = () => !['mic', 'midi'].includes(settings.source);

  // --- ce qui s'affiche ---
  const show = (id, text) => { const n = $(id); n.textContent = tie(text || ''); n.hidden = !text; };
  function tip(text, c = '') { show('l-tip', text); $('l-tip').className = c; }
  // dit la phrase, et rend la main quand la voix a fini (ou quand on a eu le temps de lire)
  async function said(text) {
    const at = performance.now(), mine = turn;
    if (settings.voice) { voice.speak(text); do await wait(120); while (mine === turn && voice.speaking()); }
    const left = (settings.voice && voice.knows(text) ? 0 : reading(text)) - (performance.now() - at);
    if (left > 0 && mine === turn) await wait(left);
  }
  function bar(node) {
    const n = cur.steps.length;
    node.replaceChildren(...cur.steps.map((_, i) => { const x = el('i', { className: i === cur.k ? 'now' : '' }); x.style.setProperty('--p', i < cur.k ? '100%' : '0%'); return x; }));
    node.hidden = n < 2;
  }
  function dots(q) { $('l-dots').replaceChildren(...(q && q.size > 1 ? Array.from({ length: q.size }, (_, i) => el('i', { className: i < q.at ? 'ok' : i === q.at ? 'now' : '' })) : [])); }
  function next(label, soft) { const b = $('l-next'); b.textContent = label; b.className = soft ? 'soft' : 'big'; b.hidden = !label; }
  function source() {
    const s = settings.source || 'touch', on = (s === 'mic' && ctx.mic.on) || (s === 'midi' && ctx.midi.names.length > 0);
    $('l-source').hidden = !settings.source; $('l-source-ico').setAttribute('d', ICON[s]); $('l-source-name').textContent = ctx.sourceName(s); $('l-source').classList.toggle('live', on);
    $('l-voice').setAttribute('aria-pressed', settings.voice); $('l-voice-ico').setAttribute('d', settings.voice ? ICON.listen : 'M4 9v6h4l5 4V5L8 9zM16.500 9.500l5 5M21.500 9.500l-5 5');
  }

  // --- ouvrir, avancer, partir ---
  async function open(id, step = null) {
    const l = lesson(id);
    if (!l) return;
    ctx.ready(); // dans le toucher lui-même, sinon le téléphone refuse le son
    ctx.clear();
    const from = step ?? (st.at?.id === id ? Math.min(st.at.step, l.steps.length - 1) : 0), first = from === 0 && !st.done[id] ? review(st) : null;
    cur = { l, steps: first ? [first, ...l.steps] : [...l.steps], off: first ? 1 : 0, k: from, used: [], tries: 0, quiz: null, busy: false, scene: CHAPTERS[l.chapter].scene };
    voice.load(l.steps.map((s) => s.t));
    if (settings.source === 'midi') ctx.midi.start().then(source, () => {});
    navigator.wakeLock?.request('screen').then((w) => { if (cur) wake = w; else w.release(); }).catch(() => {});
    t0 = performance.now();
    render();
  }
  // le temps passé à la leçon compte dans la semaine, comme celui des morceaux
  function clock() { const s = Math.min(90, (performance.now() - t0) / 1000); t0 = performance.now(); if (s > 2 && !$('lesson').hidden) ctx.played(s); }
  function halt() { turn++; clearTimeout(timer); clearTimeout(idle); voice.quiet(); piano.stopAll(); keys.clear(); $('l-next').classList.remove('count'); if (cur) { cur.busy = false; } }
  function leave() {
    clock(); halt();
    wake?.release().catch(() => {}); wake = null;
    if (cur) cur.quiz = null;
    cur = null; ctx.stopMic(); ctx.closeTune();
    page(); ctx.show('home'); ctx.home();
  }
  function forward(lead = '') {
    clock(); cur.k++; cur.tries = 0;
    if (cur.k >= cur.steps.length) finish(); else render(lead);
  }

  async function render(lead = '') {
    halt();
    const mine = turn, s = cur.steps[cur.k], l = cur.l;
    cur.quiz = null; cur.over = false;
    st.at = { id: l.id, step: Math.max(0, cur.k - cur.off), t: Date.now() }; keep();
    if (s.k === 'joue') {
      if (!await ctx.ensureSource()) { if (mine === turn) leave(); return; }
      if (mine === turn) ctx.tune(s, { lead, scene: cur.scene, where: `Leçon ${number(l)}` });
      return;
    }
    ctx.closeTune(); ctx.show('lesson'); source(); bar($('l-bar'));
    $('l-title').textContent = l.title; $('l-where').textContent = `Leçon ${number(l)}`;
    const src = `assets/scenes/${cur.scene}.jpg`; if ($('l-bg').getAttribute('src') !== src) $('l-bg').src = src;
    $('l-pick').replaceChildren(); $('l-end').hidden = true; show('l-ask', ''); tip(''); dots(null);
    draw(s);
    show('l-text', s.t); $('l-next').onclick = advance; $('l-again').hidden = s.k === 'morceau' || s.k === 'choix';
    if (s.k === 'voir') return card(s, mine, lead);
    if (s.k === 'morceau') return real(s, mine, lead);
    if (s.k === 'choix') return pick(s, lead);
    return quiz(s, mine, lead);
  }

  // l'image du haut, et le clavier du bas
  function draw(s) {
    const a = s.art || {}, art = $('l-art'), kb = a.kb || {}, q = s.k === 'trouve' || s.k === 'lis';
    art.innerHTML = a.staff ? staff(a.staff) : a.values ? values(a.values, { num: a.num, left: a.left }) : a.hands ? hands(a.hands) : a.sit ? sit() : a.ball ? ball() : a.pedal ? pedal() : '';
    art.hidden = !art.innerHTML && s.k !== 'lis' && !s.hear;
    if (s.hear) art.append(el('div', { className: 'ears' }, ...pitches(s.want).map(() => el('i'))));
    $('lesson').classList.toggle('talk', art.hidden);
    const seen = [kb.on, kb.left, s.any ? '' : s.want, s.set, a.values && a.values.replace(/[:/][\d.]+|\||\br\b/g, ' ').trim().replace(/\s+/g, ' ')].filter(Boolean).flatMap((x) => pitches(x).flat());
    $('l-keys').hidden = s.k === 'morceau' || s.k === 'choix';
    keys.fit(seen, $('lesson').clientWidth || innerWidth, { wide: !!kb.wide || !!s.group || !!s.zone || !!s.any, touch: touching() && q });
    if (a.kb && !q) { keys.paint({ on: litBy(kb), packs: kb.group ? blackPacks(keys.lo, keys.hi, kb.group) : [] }); return; }
    paint(s, null, kb.group);
  }
  // pendant un exercice : les noms demandés, et la touche à montrer
  function paint(s, q, group) {
    const on = new Map(), c = s.hand === 'L' || s.low || s.clef === 'f' ? 'l' : 'r';
    if (s.show === 'names' && s.want) {
      const all = [...new Set(pitches(s.want).flat())], lo = Math.min(...all), chord = s.want.includes('+');
      for (const m of all) if (s.any) for (let x = keys.lo; x <= keys.hi; x++) { if (x % 12 === m % 12) on.set(x, { name: true }); } else { const d = rank(m) - rank(lo); on.set(m, { name: true, f: chord ? all.indexOf(m) * 2 + 1 : isWhite(m) && d < 5 && lo % 12 === 0 ? (c === 'l' ? 5 - d : d + 1) : '' }); }
    }
    for (const m of q?.lit() || []) on.set(m, { ...on.get(m), c, ask: true, name: true });
    keys.paint({ on, packs: group ? blackPacks(keys.lo, keys.hi, group) : [] });
  }

  // l'application joue un exemple, et les touches s'allument. blind : on écoute sans voir
  async function demo(str, { blind = false, spq = 0.62 } = {}) {
    const mine = turn, { notes, beats } = tune(str), at = piano.time + 0.15, end = at + beats * spq;
    cur.busy = true;
    for (const n of notes) piano.note(n.midi, 78, at + n.beat * spq, Math.max(0.3, n.dur * spq * 0.96));
    let was = '';
    while (mine === turn && piano.time < end) {
      const b = (piano.time - at) / spq, now = notes.map((n, i) => [n, i]).filter(([n]) => b >= n.beat && b < n.beat + n.dur * 0.94), key = now.map((x) => x[1]).join();
      if (key !== was) {
        was = key;
        if (blind) $('l-art').querySelectorAll('.ears i').forEach((x, i) => x.classList.toggle('on', now.some((y) => y[1] === i)));
        else { keys.clear(); for (const [n] of now) keys.mark(n.midi, 'down'); for (const x of $('l-art').querySelectorAll('.note')) x.classList.toggle('on', now.some((y) => y[1] === +x.dataset.i)); }
      }
      for (const x of $('l-art').querySelectorAll('.beat')) x.classList.toggle('on', Math.floor(b) === +x.dataset.b);
      await wait(30);
    }
    for (const x of $('l-art').querySelectorAll('.on')) x.classList.remove('on');
    if (mine === turn) { keys.clear(); cur.busy = false; }
  }

  // une carte : on lit, on écoute, et la suite arrive
  async function card(s, mine, lead) {
    next('Continuer');
    await said([lead, s.t].filter(Boolean).join(' '));
    if (mine !== turn) return;
    if (s.play) { await wait(250); if (mine === turn) await demo(s.play); }
    if (mine !== turn || cur.over) return;
    const b = $('l-next'), sec = 4;
    b.style.setProperty('--s', `${sec}s`); b.classList.add('count');
    timer = setTimeout(() => { if (mine === turn && !document.hidden) forward(); }, sec * 1000);
  }

  // un exercice de touches
  async function quiz(s, mine, lead) {
    next('Passer', true);
    if (!settings.source || (settings.source === 'mic' && !ctx.mic.on) || settings.source === 'midi') { if (!await ctx.ensureSource()) { if (mine === turn) leave(); return; } if (mine !== turn) return; source(); draw(s); }
    const q = new Quiz(s, { avoid: cur.used, lo: keys.lo, hi: keys.hi, screen: touching() });
    dots(q); look(s, q); paint(s, q, s.art?.kb?.group);
    if (!s.hear) { cur.quiz = q; cur.since = piano.time; show('l-ask', q.ask); }
    const text = [lead, s.t].filter(Boolean).join(' ');
    await said(text);
    if (mine !== turn) return;
    if (s.hear) { await wait(200); await demo(s.want, { blind: true }); if (mine !== turn) return; cur.quiz = q; cur.since = piano.time; tip('À toi.'); if (settings.voice) voice.speak('À toi.'); }
    if (q.i === 0 && !q.over) call(q);
    rest(q);
  }
  // la note demandée, à voix haute
  function call(q) { show('l-ask', q.ask); if (q.ask && settings.voice) voice.speak(q.ask); }
  // la note à lire
  function look(s, q) { if (s.k === 'lis' && q.target) $('l-art').innerHTML = staff({ notes: NAME(q.target[0]), clef: s.clef || 'g', big: true }); }
  // quand la personne cherche longtemps, la touche s'allume
  function rest(q) {
    clearTimeout(idle);
    idle = setTimeout(() => {
      if (cur?.quiz !== q || q.over) return;
      if (voice.speaking() || cur.busy || document.querySelector('dialog[open]')) { rest(q); return; }
      const t = q.hint(); paint(cur.steps[cur.k], q, cur.steps[cur.k].art?.kb?.group);
      if (t) { tip(t); if (settings.voice) voice.speak(t); }
    }, IDLE);
  }
  // une touche est jouée, sur le piano ou à l'écran. sure : faux au micro
  function note(m, sure, from) {
    const q = cur?.quiz, s = cur?.steps[cur.k];
    if (!cur || $('lesson').hidden) return;
    if (!q || q.over) { if (!cur.busy) { keys.mark(m, 'down'); if (from === 'mic') setTimeout(() => keys.mark(m), 400); stay(); } return; }
    if (from !== 'mic') voice.quiet();
    const r = q.note(m, { now: piano.time, sure });
    keys.mark(m, r.ok ? 'ok' : r.bad || r.say ? 'no' : 'down');
    if (from === 'mic') setTimeout(() => { if (cur?.quiz === q) keys.mark(m); }, 500);
    cur.since = piano.time;
    if (r.ok) {
      tip(r.say || ''); dots(q);
      if (s.hear) $('l-art').querySelectorAll('.ears i').forEach((x, i) => x.classList.toggle('ok', i < q.at));
      if (r.done) { won(q, s); return; }
      if (r.next) {
        const mine = turn, name = s.k === 'lis';
        if (name) { const n = $('l-art').querySelector('svg'); n?.classList.add('good'); tip(`${named(m)}.`, 'good'); }
        clearTimeout(timer);
        timer = setTimeout(() => { if (mine !== turn) return; if (name) tip(''); look(s, q); paint(s, q, null); call(q); }, name ? 650 : q.ask ? 180 : 60);
      } else paint(s, q, s.art?.kb?.group);
    } else if (r.say) {
      tip(r.say, 'bad'); paint(s, q, s.art?.kb?.group);
      if (settings.voice) voice.speak(r.say);
    }
    rest(q);
  }
  function off(m) { if (!cur) return; const k = keys.keys.get(m); if (!k) return; if (k.classList.contains('ok')) setTimeout(() => { if (k.classList.contains('ok')) keys.mark(m); }, 220); else keys.mark(m); }
  // la personne essaie des touches pendant une carte : on ne la presse pas
  function stay() { const b = $('l-next'); if (!b.classList.contains('count')) { if (cur) cur.over = true; return; } clearTimeout(timer); b.classList.remove('count'); }
  async function won(q, s) {
    const mine = turn, good = OK[Math.floor(Math.random() * OK.length)];
    clearTimeout(idle); cur.used = q.used; learnt(st, q.marks); keep();
    show('l-ask', ''); tip(good, 'good'); $('l-art').querySelector('svg')?.classList.add('good');
    paint({ ...s, show: '' }, null, null); dots(q);
    await wait(450);
    if (mine === turn) await said(good);
    if (mine === turn) forward();
  }

  // --- les vrais morceaux ---
  const tile = (id, on) => { const r = ctx.records().find((x) => x.id === id), b = el('button', { type: 'button' }, el('img', { src: `assets/covers/${id}.jpg`, alt: '', decoding: 'async' }), el('b', { textContent: r?.title || '' }), el('small', { textContent: ctx.byline(r) })); b.onclick = on; return el('li', {}, b); };
  async function piece(id, level) { const l = cur.l; st.done[l.id] = Date.now(); st.at = null; keep(); clock(); halt(); cur = null; wake?.release().catch(() => {}); wake = null; ctx.stopMic(); await ctx.piece(id, level); }
  function real(s, mine, lead) { next('Apprendre ce morceau'); $('l-pick').replaceChildren(el('ul', { className: 'tiles one' }, tile(s.id, () => piece(s.id, s.level)))); $('l-next').onclick = () => piece(s.id, s.level); if (settings.voice) voice.speak([lead, s.t].join(' ')); }
  function pick(s, lead) { next(''); $('l-pick').replaceChildren(el('ul', { className: 'tiles grid' }, ...s.of.map((id) => tile(id, () => piece(id, 'easy'))))); if (settings.voice) voice.speak([lead, s.t].join(' ')); }

  // la leçon est finie
  function finish() {
    const l = cur.l; halt();
    st.done[l.id] = Date.now(); st.at = null; keep();
    ctx.closeTune(); ctx.stopMic(); ctx.show('lesson');
    const p = progress(st), n = nextLesson(st);
    cur.quiz = null; cur.over = true; bar($('l-bar')); $('l-pick').replaceChildren(); $('l-art').hidden = true; $('lesson').classList.add('talk'); dots(null); tip(''); show('l-ask', ''); show('l-text', '');
    $('l-keys').hidden = true; $('l-again').hidden = true; next('');
    $('l-end').hidden = false; $('l-end-title').textContent = l.title; $('l-end-line').textContent = `${p.done} leçon${p.done > 1 ? 's' : ''} sur ${p.total}`; $('l-end-gauge').style.setProperty('--p', `${100 * p.done / p.total}%`);
    $('l-end-next').hidden = !n; if (n) { $('l-end-next').textContent = `Continuer : ${n.title}`; $('l-end-next').onclick = () => open(n.id); }
    $('l-end-stop').onclick = leave;
    if (settings.voice) voice.speak('Leçon finie. Repose-toi un peu, ou continue.');
  }
  $('l-close').onclick = leave;
  const advance = () => { if (!cur) return; const s = cur.steps[cur.k]; if (s.k === 'voir') forward(); else skip(); };
  function skip() { halt(); if (cur) forward(); }
  $('l-again').onclick = () => { const q = cur.quiz, s = cur.steps[cur.k]; ctx.ready(); if (s.k === 'voir' || !q) { render(); return; } halt(); const mine = turn; if (s.hear) { q.restart(); dots(q); $('l-art').querySelectorAll('.ears i').forEach((x) => x.classList.remove('ok')); cur.quiz = null; demo(s.want, { blind: true }).then(() => { if (mine === turn) { cur.quiz = q; cur.since = piano.time; rest(q); } }); } else { if (settings.voice) voice.speak([s.t, q.ask].filter(Boolean).join(' ')); rest(q); } };
  $('l-voice').onclick = () => { settings.voice = !settings.voice; ctx.saveSettings(); if (!settings.voice) voice.quiet(); source(); };
  $('l-source').onclick = async () => { halt(); if (ctx.mic.on) ctx.stopMic(); await ctx.chooseSource(); if (cur) render(); };

  // --- l'onglet Cours et la carte de l'accueil ---
  function row(l) {
    const done = st.done[l.id], now = nextLesson(st)?.id === l.id, b = el('button', { type: 'button' }, el('i', {}, ...(done ? [svg(ICON.check)] : [document.createTextNode(number(l))])), el('span', {}, el('b', { textContent: l.title }), el('small', { textContent: l.sub })), el('em', { textContent: `${l.min} min` }));
    b.onclick = () => open(l.id);
    return el('li', { className: done ? 'done' : now ? 'now' : '' }, b);
  }
  function page() {
    const p = progress(st), n = nextLesson(st);
    $('c-line').textContent = !begun(st) ? 'De tes premières touches à ton premier vrai morceau, par petites leçons de quelques minutes.' : n ? `${p.done ? `${p.done} leçon${p.done > 1 ? 's' : ''} sur ${p.total}.` : `Tu en es à la leçon ${number(n)} sur ${p.total}.`} Encore ${p.min} minutes, à ton rythme.` : 'Tu as fini toutes les leçons. Tu peux les refaire quand tu veux.';
    $('c-gauge').hidden = !p.done; $('c-gauge').style.setProperty('--p', `${100 * p.done / p.total}%`);
    $('c-go').hidden = !n; if (n) { $('c-go').textContent = begun(st) ? `Continuer : ${n.title}` : 'Commencer la première leçon'; $('c-go').onclick = () => open(n.id); }
    $('c-list').replaceChildren(...CHAPTERS.map((c, i) => el('section', { className: 'chap' }, el('div', { className: 'chaphead' }, el('img', { src: `assets/scenes/${c.scene}.jpg`, alt: '', loading: 'lazy', decoding: 'async' }), el('h2', { textContent: c.title }), el('small', { textContent: `${c.lessons.reduce((a, l) => a + l.min, 0)} minutes` })), el('ol', { className: 'steps' }, ...LESSONS.filter((l) => l.chapter === i).map(row)))));
  }
  // sur l'accueil : proposer le cours à qui débute, ou reprendre là où l'on en était
  function invite(started) {
    const n = nextLesson(st), on = begun(st), box = $('course');
    box.hidden = !n || (!on && (started || prefs.get('nocourse', false)));
    if (box.hidden) return;
    const p = progress(st);
    $('course-img').src = `assets/scenes/${CHAPTERS[n.chapter].scene}.jpg`;
    $('course-title').textContent = on ? n.title : 'Tu débutes au piano ?';
    $('course-line').textContent = on ? `Leçon ${number(n)} sur ${p.total}. ${n.sub}, ${n.min} minutes.` : `Le cours part de zéro : ${p.total} petites leçons, du premier Do à ton premier vrai morceau.`;
    $('course-go').textContent = on ? 'Continuer le cours' : 'Commencer le cours'; $('course-go').onclick = () => open(n.id);
    $('course-no').hidden = on; $('course-no').onclick = () => { prefs.set('nocourse', true); box.hidden = true; };
  }

  return {
    open, page, invite, note, off, leave, skip, bar,
    info: () => ({ begun: begun(st), next: nextLesson(st)?.title || null, done: progress(st).done }),
    get on() { return !!cur; },
    get asking() { return !!cur && !$('lesson').hidden; },
    get where() { return cur ? `cours, leçon ${number(cur.l)}, « ${cur.l.title} », étape ${cur.k + 1}` : ''; },
    expected: () => (cur?.quiz && !cur.busy ? cur.quiz.expected() : []),
    get since() { return cur?.since ?? -9; },
    get busy() { return !!cur?.busy; },
    // un air vient d'être joué. Une seule deuxième chance, puis on avance : on y reviendra
    played(score, praise) {
      clock();
      if (score >= 60 || cur.tries) { forward(praise); return null; }
      cur.tries++;
      return 'Encore une fois. Je t’attends à chaque note.';
    },
    plug(names) { source(); if (cur && !$('lesson').hidden && settings.source === 'midi') tip(names.length ? '' : 'Ton piano s’est débranché. Rebranche le câble.'); },
    sleep() { if (cur && !$('lesson').hidden) { clock(); halt(); } },
    key(e) { if ($('lesson').hidden || document.querySelector('dialog[open]')) return; if (e.code === 'Escape') { e.preventDefault(); leave(); } else if ((e.code === 'Space' || e.code === 'ArrowRight') && !e.target.closest?.('button')) { e.preventDefault(); if (!$('l-next').hidden && !e.repeat) $('l-next').click(); } },
    reload() { st = mergeCourse(st, load()); keep(); page(); },
    refresh() { if (cur && !$('lesson').hidden && !$('l-keys').hidden) { const s = cur.steps[cur.k]; keys.lo = 0; const art = $('l-art').innerHTML; draw(s); if (cur.quiz) { $('l-art').innerHTML = art; paint(s, cur.quiz, s.art?.kb?.group); } } },
    get state() { return st; }, advance,
  };
}
const SPELL = ['c', 'c#', 'd', 'eb', 'e', 'f', 'f#', 'g', 'g#', 'a', 'bb', 'b'], NAME = (m) => SPELL[m % 12] + (Math.floor(m / 12) - 1);
