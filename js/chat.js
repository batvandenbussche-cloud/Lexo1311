// La discussion avec le prof : les messages, les propositions, et la vraie IA quand la page en offre une.
import { reply, hello, chips, brief } from './prof.js';
import { HABITS, habitName } from './profile.js';

const $ = (id) => document.getElementById(id);
// jamais un signe ou un guillemet seul en début de ligne
const tidy = (t) => t.replace(/ ([:;?!»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// context() : ce que l'application sait en ce moment. perform(act) : fait ce que dit un bouton ; vrai s'il faut fermer la discussion.
// keep(question) : garde ce à quoi il n'a pas su répondre. closed(acted) : la discussion se ferme.
export function chat({ context, perform, keep, closed }) {
  const box = $('prof'), log = $('chat'), input = $('chat-text'), form = $('chat-form');
  let ctx = null, seen = '', last = [], ai = null, talk = [], job = null, acted = false;

  const note = () => { $('chat-note').textContent = ai ? 'Pour les questions libres, ton message est envoyé à Claude, qui peut se tromper.' : 'Il répond sur le piano, tes morceaux et l’application. Tes messages restent sur cet appareil.'; };
  const down = () => { log.scrollTop = log.scrollHeight; };
  function bubble(who, text, acts = []) {
    const p = make('p', { textContent: tidy(text) }), li = make('li', { className: who }, p);
    log.append(li); buttons(li, acts); down();
    return { li, p };
  }
  function buttons(li, acts) {
    if (!acts.length) return;
    last = acts;
    li.append(make('div', { className: 'acts' }, ...acts.map((a) => { const b = make('button', { type: 'button', className: 'soft', textContent: a.label }); b.onclick = () => go(a); return b; })));
  }
  async function go(a) {
    if (a.say) return send(a.say); // comme si la personne l'avait écrit
    acted = true;
    if (await perform(a, ctx, () => box.close())) return;
    acted = false;
    ctx = await context();
  }
  function suggest() { $('chat-chips').replaceChildren(...chips(ctx).map((t) => { const b = make('button', { type: 'button', textContent: t }); b.onclick = () => send(t); return b; })); }

  async function open() {
    if (box.open) return;
    acted = false;
    ctx = await context();
    const w = ctx.weak?.[0], now = [ctx.title, w && [w.spot.m, w.last]].join('|');
    // les boutons d'avant parlaient d'un autre morceau
    if (now !== seen) { for (const x of log.querySelectorAll('.acts')) x.remove(); last = []; talk = []; const h = hello(ctx); bubble('prof', h.text, h.acts); }
    seen = now;
    suggest(); note(); fit();
    box.showModal(); down();
  }

  async function send(text) {
    text = text.trim();
    if (!text) return;
    job?.abort(); job = null;
    bubble('me', text); input.value = '';
    const r = reply(text, { ...ctx, last });
    if (r.kind === 'lost' && (r.song || !ai)) keep(text);
    if (ai && r.kind !== 'do' && await think(text, r)) return;
    bubble('prof', r.text, r.acts);
    if (r.run) await go(r.run);
  }

  // la vraie IA : elle connaît les morceaux et les endroits difficiles, et peut poser des boutons
  async function think(text, r) {
    const mine = (job = new AbortController()), b = bubble('prof', '…'), acts = r.song ? r.acts.slice(0, 1) : [...r.acts];
    b.li.classList.add('wait');
    const tools = [{
      name: 'proposer', description: 'Ajoute un bouton sous ta réponse. type "apprendre" ou "ecouter" avec l’identifiant d’un morceau de la liste ; type "mesure" avec un numéro de mesure du morceau ouvert ; type "exercice" avec un geste (leap : grand saut, chord : accord, thumb : passage du pouce, pair : notes doubles, black : touches noires, both : deux mains) et une main (R droite, L gauche) ; type "seance" pour la séance du jour.',
      inputSchema: { type: 'object', properties: { type: { type: 'string', enum: ['apprendre', 'ecouter', 'mesure', 'exercice', 'seance'] }, id: { type: 'string' }, mesure: { type: 'integer' }, geste: { type: 'string', enum: Object.keys(HABITS) }, main: { type: 'string', enum: ['R', 'L'] } }, required: ['type'] },
      execute({ type, id, mesure, geste, main }) {
        if (acts.length >= 3) return 'Déjà trois boutons.';
        if (type === 'exercice') { if (!ctx.title || !HABITS[geste]) throw new Error('ouvre un morceau et choisis un geste'); const h = { kind: geste, hand: geste === 'both' ? null : main || 'R' }; acts.push({ label: `Un exercice pour ${habitName(h)}`, do: 'gym', arg: h }); return 'Bouton ajouté.'; }
        if (type === 'seance') { if (!ctx.title) throw new Error('aucun morceau ouvert'); acts.push({ label: 'Commencer ma séance', do: 'session' }); return 'Bouton ajouté.'; }
        if (type === 'mesure') { if (!ctx.title || !(mesure >= 1 && mesure <= ctx.measures)) throw new Error('mesure inconnue'); acts.push({ label: `Travailler la mesure ${mesure}`, do: 'measure', arg: { m: mesure - 1 } }); return 'Bouton ajouté.'; }
        const s = ctx.songs.find((x) => x.id === id);
        if (!s) throw new Error('morceau inconnu');
        acts.push({ label: `${type === 'ecouter' ? 'Écouter' : 'Apprendre'} ${s.title}`, do: type === 'ecouter' ? 'hear' : 'open', arg: s.id });
        return 'Bouton ajouté.';
      },
    }];
    const msgs = [...talk.slice(-8), { role: 'user', content: text }];
    try {
      const out = await ai([{ role: 'user', content: `${brief(ctx)}\n\n${msgs[0].content}` }, ...msgs.slice(1)], { signal: mine.signal, tools, onText: ({ text: t }) => { if (job === mine) { b.p.textContent = t; down(); } } });
      if (job !== mine) { b.li.remove(); return true; }
      if (!out?.text?.trim()) throw new Error('vide');
      b.p.textContent = tidy(out.text.trim());
      b.li.classList.remove('wait');
      buttons(b.li, acts); down();
      talk.push({ role: 'user', content: text }, { role: 'assistant', content: out.text.trim() });
      return true;
    } catch (e) {
      b.li.remove();
      if (e?.code === 'not_granted') { ai = null; note(); }
      return job !== mine; // un nouveau message a pris la place : rien à ajouter
    }
  }

  // le clavier de la tablette ne doit pas cacher la ligne où l'on écrit
  const vv = window.visualViewport;
  function fit() { box.style.setProperty('--vh', `${vv?.height || innerHeight}px`); box.style.setProperty('--vt', `${vv?.offsetTop || 0}px`); if (box.open) down(); }
  vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit);

  form.onsubmit = (e) => { e.preventDefault(); send(input.value); };
  $('prof-close').onclick = () => box.close();
  box.addEventListener('close', () => { job?.abort(); job = null; closed(acted); });
  window.claude?.use?.('sample').then((s) => { ai = s; note(); }, () => {});
  return { open };
}
