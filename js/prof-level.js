// Quand on parle de difficulté au prof : « trop dur », « plus facile », « une version moins dure », « la marche turque est facile ? ».
// On cherche d'abord dans quel sens va la phrase, puis de quoi elle parle : une version, un endroit, un autre morceau, ou celui-ci.
import { findSongs, plain } from './find.js';

const ORDER = ['easy', 'medium', 'full'], NAME = { easy: 'facile', medium: 'moyenne', full: 'complète' };
const KEEP = { easy: 'La version facile garde la mélodie et une basse simple.', medium: 'La version moyenne garde deux notes au plus par main.', full: 'La version complète a toutes les notes de la partition.' };
const LV = ['', 'débutant', 'facile', 'intermédiaire', 'avancé'], START = ['ex-ode', 'anniversaire', 'menuet-sol', 'greensleeves'];
export const levelName = (s) => (s.lv || s.d !== undefined ? LV[s.lv || (s.d < 20 ? 1 : s.d < 38 ? 2 : s.d < 55 ? 3 : 4)] : '');

const NAMED = [
  ['easy', / (?:(?:versions?|modes?) (?:(?:la|le) plus )?(?:faciles?|simples?|simplifiee?s?|allegee?s?|(?:pour |de )?debutante?s?)|en (?:facile|simple))(?= )/],
  ['medium', / (?:versions?|modes?) (?:moyenne?s?|intermediaires?)(?= )/],
  ['full', / (?:(?:versions?|modes?) (?:(?:la|le) plus )?(?:completes?|entieres?|originales?|normale?s?|d origine|dure?s?|difficiles?)|(?:vraies?|bonnes?) versions?|(?:avec|mets|remets|veux|voudrais) toutes les notes)(?= )/],
];
const ADV = '(?:(?:trop|tres|si|aussi|vraiment|super|hyper|bien|encore|toujours|tellement|forcement|du tout|franchement) )*';
const TOK = { top: '(?:le|la|les) (?:plus DUR|moins FAC)', low: '(?:le|la|les) (?:plus FAC|moins DUR)', more: '(?:plus DUR|moins FAC)', less: '(?:plus FAC|moins DUR)', mild: 'MILD', firm: 'FIRM', hard: 'DUR', easy: 'FAC' };
const IS = '(?:est|sont|etait|etaient|devient|deviennent|reste|restent|parait|semble|semblent|(?:je|on) trouve)';
const PIECE = / (?:un|une|des|quels?|quelles?|quelques|d autres?|autres?|les) (?:(?:petite?s?|autres?|belles?|beaux?) )?(?:morceaux?|musiques?|chansons?|partitions?|trucs?) | quelque chose | morceaux /;
const SELF = / (?:ce|cette|le|la|mon|ma) (?:morceau|musique|chanson|partition) /;
const PART = / (?:passages?|mesures?|endroits?|mains?|gauche|droite|parties?|rythmes?|accords?|notes?|doigtes?|doigts?|etapes?|debut|fin|milieu) /;
const WISH = / (?:veux|voudrais|aimerais|envie|propose\w*|donne\w*|montre\w*|cherche\w*|tu as|t as|as tu|y a|trouves? moi|mets|met|passe|passer|faut|rends?|rendre) /;
const FILL = /^(?:dur|fac|mild|firm|versions?|modes?|plus|moins|trop|pas|tres|super|hyper|vraiment|assez|peu|beaucoup|tout|niveau|difficulte|sont|etait|devient|passe|passer|rends?|rendre|soit|serait|tellement|quand|meme|maintenant|que|y|propose|autre|autres|quelque|chose|main|mains|abord|simplifie\w*|simplifier|allege\w*)$/;
// ce qui reste d'une phrase quand on enlève les mots de difficulté : peut-être un titre
const title = (q) => q.toLowerCase().split(' ').filter((w) => w && !FILL.test(w)).join(' ');

// how : le sens. say : la personne constate ; sinon elle demande
export function gauge(text) {
  const raw = plain(text), asks = /\?/.test(text) || /\best ce qu/.test(raw);
  let q = ` ${raw} `.replace(/ est ce qu\w*(?= )/g, ' ').replace(/ de plus en plus(?= )/g, ' toujours plus').replace(/ (versions?|modes?) plus (?:completes?|riches?|entieres?)(?= )/g, ' $1 plus dure').replace(/ sonate facile(?= )/g, ' sonate FACILE').replace(/ c est ((?:(?:trop|super|hyper|tres|vraiment|un peu) )*)chaud(?= )/g, ' c est $1dur'), version = null;
  for (const [id, re] of NAMED) if (!version && re.test(q)) { version = id; q = q.replace(re, ' version'); }
  q = q.replace(/ (?:dure?s?|difficiles?|compliquee?s?|costaude?s?|corsee?s?)(?= )/g, ' DUR').replace(/ (?:faciles?|simples?|abordables?|accessibles?|evidente?s?)(?= )/g, ' FAC')
    .replace(/ pas (?:encore )?assez DUR(?= )/g, ' trop FAC').replace(/ pas (?:encore )?assez FAC(?= )/g, ' trop DUR')
    .replace(/ pas (?:(?:un|une|de|des|quelque chose) )?(?:(?:morceaux?|trucs?|musiques?|chansons?) )?(?:de )?trop DUR(?= )/g, (m) => (/ (?:morceau|truc|musique|chanson|quelque)/.test(m) ? ' un morceau MILD' : ' MILD'))
    .replace(new RegExp(` (?:pas (?:plus )?${ADV}|plus (?:trop|si|aussi|tres|vraiment|du tout) )DUR(?= )`, 'g'), ' MILD').replace(new RegExp(` (?:pas (?:plus )?${ADV}|plus (?:trop|si|aussi|tres|vraiment|du tout) )FAC(?= )`, 'g'), ' FIRM');
  const has = (re) => re.test(q);
  const many = has(/ trop de notes /), few = has(/ (?:manque (?:des|les|plein de|beaucoup de)|pas assez de) notes /), lighten = has(/ (?:simplifi|alleg)\w* /);
  const how = Object.keys(TOK).find((k) => has(new RegExp(` ${TOK[k]} `))) || (many || lighten ? 'less' : few ? 'more' : has(/ je m ennuie /) ? 'easy' : null);
  const strong = ['hard', 'easy'].includes(how) && (has(/ trop (?:\w+ )?(?:DUR|FAC) /) || has(/ je m ennuie /)), wish = WISH.test(q) || lighten, piece = PIECE.test(q), part = PART.test(q) && !many && !few;
  const named = how && TOK[how], direct = named && has(new RegExp(` ${IS} (?:[a-z0-9]+ )?${ADV}(?:(?:un peu|beaucoup|bien|encore) )*${named} `)), loose = named && has(new RegExp(` ${IS} (?:[a-z0-9]+ ){0,5}?${named} `));
  // « un morceau qui est plus facile », « quels morceaux sont plus durs ? » restent des demandes
  let say = !has(/ qui (?:est|sont|soit|soient|serait) | (?:quels?|quelles?) (?:autres? )?(?:morceaux?|musiques?|chansons?) /) && (direct || (loose && !wish));
  // sans verbe : « plus dur » est une demande, « trop dur » un constat, et « un passage plus dur » aussi
  if (!say) say = strong || (['hard', 'easy', 'firm', 'mild'].includes(how) ? !(piece || wish) : how === 'more' && part && !wish);
  const than = q.match(/ (?:DUR|FAC|MILD) (?:que|qu) (.+)$/);
  return {
    how, say, direct: !!direct, asks, strong, few, version, piece, part, wish, self: SELF.test(q), swap: !!version || many || few || lighten || has(/ (?:versions?|modes?) | en (?:plus|moins) (?:DUR|FAC) /),
    rank: has(/ (?:quel\w*|de quel|c est quoi l[ea]) (?:niveau|difficulte) | niveau (?:de|du) /), mine: has(/ mon niveau | (?:je suis|j ai) (?:de |a )?quel niveau | quel niveau (?:je suis|j ai) /) && !has(/ a mon niveau /),
    fit: has(/ (?:a mon niveau|a ma portee|la marche au dessus|niveau (?:au dessus|suivant)) /), what: has(/ (?:quel\w*|quoi|lequel|laquelle|lesquels|lesquelles) /), finger: has(/ (?:doigtes?|doigts?) /), rhythm: has(/ rythmes? /), hand: has(/ (?:mains?|gauche|droite|accords?|notes?) /),
    bare: has(/^ (?:(?:tres|super|hyper) )?FAC $/), rest: title(than ? q.slice(0, than.index + 1) : q), than: than ? title(than[1]) || 'this' : '',
    // une plainte : c'est trop dur, ou plus dur qu'avant
    moan: !!how && ((['hard', 'firm', 'more', 'top'].includes(how) && say) || (how === 'hard' && strong)),
  };
}

// ce qu'on peut proposer autour du morceau ouvert, plus dur ou plus facile
function around(ctx, who = null) {
  const songs = ctx.songs || [], now = songs.find((s) => (ctx.rec ? s.id === ctx.rec.id : s.title === ctx.title)), k = now?.d, cur = ORDER.includes(ctx.level) ? ctx.level : 'full', at = ORDER.indexOf(cur);
  // toujours sans le morceau ouvert, et de préférence sans ceux qu'on sait déjà
  const others = songs.filter((s) => s !== now && s.d !== undefined && (!who || s.by === who)), rare = (l, n) => { const f = l.filter((s) => !(s.pct >= 80)); return (f.length ? f : l).slice(0, n); };
  const below = (d, n = 3) => rare(others.filter((s) => s.d < d - 1).sort((a, b) => b.d - a.d), n), above = (d, n = 3) => rare(others.filter((s) => s.d > d).sort((a, b) => a.d - b.d), n);
  const known = (ctx.harder || []).map((x) => songs.find((s) => s.id === x.id)).filter(Boolean);
  return {
    songs, now, k, cur, at, others, below, above, known, down: ctx.title ? ORDER.slice(0, at) : [], up: ctx.title ? ORDER.slice(at + 1) : [],
    // un peu au-dessus de ce que la personne sait jouer ; à défaut, au-dessus du morceau ouvert
    harder: (n = 3, fit = false) => { const l = who ? [] : known.filter((s) => k === undefined || fit || s.d > k); return [...l, ...(k === undefined || fit && l.length ? [] : above(k, n).filter((s) => !l.includes(s)))].slice(0, n); },
    softer: (n = 3) => (k !== undefined ? below(k, n) : who ? [...others].sort((a, b) => a.d - b.d).slice(0, n) : START.map((id) => songs.find((s) => s.id === id)).filter((s) => s && s !== now).slice(0, n)),
  };
}
// c'est trop dur : une version plus simple, une allure plus tranquille, ou un morceau plus abordable
export function relief(ctx, { done, act, open }) {
  const { down, softer } = around(ctx), way = act('Changer mon allure', 'way');
  if (down.length) return done('Tu peux prendre une version plus simple de ce morceau, ou apprendre plus tranquillement.', act('Passer à la version facile', 'version', 'easy'), way, ...(ctx.next && !ctx.run ? [act(ctx.next, 'next')] : []));
  const l = softer(2);
  return done(`Tu peux apprendre plus tranquillement${l.length ? ', ou prendre un morceau plus abordable' : ''}.`, way, ...l.map(open));
}

// to : ce que le prof sait faire d'une réponse. Rend null quand la phrase ne parle pas de difficulté, ou que c'est une plainte :
// alors il cherche d'abord où ça accroche
export function levelReply(g, ctx, to) {
  const { done, talk, act, open, hear, who } = to, define = to.define && !['top', 'low'].includes(g.how) && !g.mine && !g.rank;
  if (!g.how && !g.swap && !g.rank && !g.mine && !g.fit) return null;
  if (define && g.swap) return talk('Chaque morceau existe en trois versions. Facile : la mélodie et une basse simple. Moyenne : deux notes au plus par main. Complète : toutes les notes. Tu choisis sur la page du morceau.');
  if (define) return null;
  const { songs, now, k, cur, at, others, below, above, known, down, up, harder, softer } = around(ctx, who);
  const way = act('Changer mon allure', 'way'), swap = (v) => act(`Passer à la version ${NAME[v]}`, 'version', v), next = ctx.next && !ctx.run ? [act(ctx.next, 'next')] : [], by = who ? ` de ${who}` : '', me = cur === 'full' ? ctx.title : `${ctx.title}, version ${NAME[cur]}`;

  // --- un autre morceau, nommé
  const hits = g.rest ? findSongs(g.rest, songs) : [], far = hits.length && hits.length <= 4 && !hits.includes(now) ? hits : [];
  const than = g.than && g.than !== 'this' ? findSongs(g.than, songs)[0] : null, gap = (a, b) => { const d = a.d - b.d; return `${d < -15 ? 'bien plus facile que' : d < -4 ? 'plus facile que' : d <= 4 ? 'à peu près aussi dur que' : d <= 15 ? 'plus dur que' : 'bien plus dur que'} ${b === now ? me : b.title}`; };
  const level = (s, ref = now) => `${s.title}${s.by && !/^Trad/.test(s.by) ? `, ${s.by}` : ''} : niveau ${levelName(s)}${ref && ref !== s && ref.d !== undefined && s.d !== undefined ? `, ${gap(s, ref)}` : ''}.`;
  if (than && (far.length || (hits.includes(now) && now !== than))) { const s = far[0] || now; return done(level(s, than), ...(s === now ? [open(than), hear(than)] : [open(s), hear(s)])); }
  if (than && than !== now && !g.say && ['more', 'less', 'mild'].includes(g.how)) { const l = g.how === 'more' ? above(than.d) : below(than.d); if (l.length) return done(`Plus ${g.how === 'more' ? 'durs' : 'abordables'} que ${than.title} :`, ...l.map(open)); }
  if (far.length && !(who && far.length > 1)) {
    if (g.swap) {
      const v = g.version || (['more', 'top'].includes(g.how) ? 'full' : 'easy');
      return done(`${far.length > 1 ? 'J’en ai plusieurs. ' : `Oui, j’ai ${far[0].title}. `}${KEEP[v]}`, ...far.slice(0, 3).map((s) => act(`${far.length > 1 ? '' : 'Apprendre '}${s.title}, version ${NAME[v]}`, 'openAs', [s.id, v])), ...(far.length === 1 ? [hear(far[0])] : []));
    }
    if (g.how || g.rank) return far.length > 1 ? done(far.map((s) => `${s.title} : niveau ${levelName(s)}.`).join(' '), ...far.map(open)) : done(level(far[0]), open(far[0]), ...(levelName(far[0]) === LV[4] ? [act('L’apprendre en version facile', 'openAs', [far[0].id, 'easy'])] : []), hear(far[0]));
  }

  // --- la version du morceau ouvert
  if (g.swap) {
    if (!ctx.title) return done('Ouvre un morceau : sur sa page, tu choisis la version facile, moyenne ou complète.', act('Choisir un morceau', 'list'));
    const from = g.version && g.how ? ORDER.indexOf(g.version) : at, sign = !g.how ? 0 : g.say ? { less: 0, mild: 1, easy: 1 }[g.how] ?? -1 : ['less', 'mild', 'low', 'hard'].includes(g.how) ? -1 : 1;
    const want = (g.version && !g.how ? [g.version] : sign < 0 ? ORDER.slice(0, from) : sign > 0 ? ORDER.slice(from + 1) : ORDER).filter((v) => v !== cur), kept = ' Tes progrès dans l’autre version sont gardés.';
    if (want.length) return done(`${!g.version && !g.how ? `Tu joues la version ${NAME[cur]}. ` : ''}${want.map((v) => KEEP[v]).join(' ')}${kept}`, ...want.map(swap));
    if (sign < 0 || cur === 'easy') { const l = softer(); return done(`${cur === 'easy' ? 'Tu joues déjà la version facile, la plus simple.' : 'La version facile est déjà la plus simple.'}${l.length ? ' Voici des morceaux plus abordables :' : ''}`, ...(l.length ? l.map(open) : [way])); }
    if (g.few) return done('Tu joues la version complète : toutes les notes de la partition y sont.');
    const l = sign > 0 ? harder() : [];
    return done(`Tu joues déjà la version ${NAME[cur]}.${l.length ? ` Un peu plus dur que ${me} :` : ''}`, ...l.map(open));
  }

  // --- quel niveau ?
  if (g.mine) { const best = songs.filter((s) => s.got !== undefined).sort((a, b) => b.got - a.got)[0], l = known.slice(0, 2); return best ? done(`Le plus dur que tu saches jouer : ${best.title}, niveau ${levelName({ d: best.got })}.${l.length ? ' La marche au-dessus :' : ''}`, ...l.map(open)) : done('Je ne te connais pas encore assez. Apprends la moitié d’un morceau, et je saurai te le dire.', ...(next.length ? next : [act('Choisir un morceau', 'list')])); }
  if (now && ((g.rank && !g.part) || (g.asks && g.say && !g.strong && !g.part && ['hard', 'easy', 'mild', 'firm'].includes(g.how)))) return done(`${level(now)}${cur === 'full' ? '' : ` C’est celui de la version complète : tu joues la version ${NAME[cur]}.`}`, ...(down.length ? [swap(down[0])] : []), ...next);

  // --- un endroit du morceau
  if (g.part && ctx.title && g.how) {
    if (ctx.tough && !g.finger && !g.rhythm && !g.hand && (g.how === 'top' ? g.what || !g.say : g.how === 'more' && (!g.say || (!g.direct && !ctx.weak?.length)))) return done(`Le plus dur, c’est le passage ${ctx.tough.i + 1}, ${ctx.tough.a === ctx.tough.b ? `mesure ${ctx.tough.a + 1}` : `mesures ${ctx.tough.a + 1} à ${ctx.tough.b + 1}`}.`, act(`Travailler le passage ${ctx.tough.i + 1}`, 'passage', { i: ctx.tough.i }));
    if (!g.say && ['less', 'mild', 'low'].includes(g.how)) {
      if (g.finger) return talk('Le doigté proposé va à la plupart des mains. Si un autre te va mieux, prends-le, et garde toujours le même : c’est lui que tes doigts retiennent.');
      if (g.rhythm) return talk('Le rythme fait partie de la musique, il ne change pas. Mais tu peux le taper sur une seule touche, sans penser aux notes, autant de fois que tu veux.');
      if (g.hand) return done(down.length ? KEEP.easy : 'Tu joues déjà la version la plus simple. Prends cette main toute seule, tranquillement.', ...(down.length ? [swap('easy')] : []), ...(to.hand ? [act(`Travailler la ${to.hand === 'L' ? 'main gauche' : 'main droite'}`, 'hand', to.hand)] : []), ...(down.length || to.hand ? [] : [way]));
      return ctx.run ? done(`On peut le laisser et y revenir plus tard${down.length ? ', ou prendre une version plus simple' : ''}.`, act('Passer à un autre passage', 'skip', true), ...(down.length ? [swap('easy')] : [])) : done(down.length ? 'On continue, ou tu prends une version plus simple.' : 'On continue tranquillement.', ...next, ...(down.length ? [swap('easy')] : [way]));
    }
  }

  // --- c'est facile
  if (g.bare && !ctx.run) return to.mood(0);
  if (g.say && ['easy', 'mild', 'less'].includes(g.how)) {
    if (g.how === 'less') return done('Bon signe : ça rentre.', ...(ctx.run ? [act('Continuer', 'resume')] : next));
    const more = up.length ? [swap('full')] : [];
    if (ctx.run && !g.self && !g.piece) return done('Alors tu peux passer à la suite. Si c’est souvent trop facile, choisis une allure plus rapide.', act('Passer à la suite', 'skip'), way, ...more);
    if (g.part && ctx.title) return done('Alors on avance.', ...next, way);
    return done(more.length ? 'Prends la version complète, une allure plus rapide, ou un morceau un peu plus dur :' : 'Choisis une allure plus rapide, ou un morceau un peu plus dur :', ...more, way, ...(k === undefined ? above(25, 2) : harder(2)).map(open));
  }

  // --- les plus durs, les plus faciles de tous
  if (['top', 'low'].includes(g.how) && !g.part && (g.what || !g.say)) {
    if (!who) return to.mood(g.how === 'top' ? 5 : 0);
    const l = [...others].sort((a, b) => (g.how === 'top' ? b.d - a.d : a.d - b.d)).slice(0, 4);
    if (l.length) return done(`De ${who}, les plus ${g.how === 'top' ? 'durs' : 'abordables'} d’abord :`, ...l.map(open));
  }

  if (who && g.moan && !g.self && !g.part) return done(`De ${who}, les plus abordables :`, ...[...others].sort((a, b) => a.d - b.d).slice(0, 3).map(open));

  // --- un autre morceau, ou celui-ci autrement
  if (g.fit || (!g.say && !g.part && (g.how === 'more' || (g.how === 'firm' && (g.piece || g.wish))))) {
    const same = !g.piece && !g.fit && !who && up.length, l = harder(same ? 2 : 3, g.fit);
    if (l.length || same) return done(same ? `La version complète${l.length ? ', ou un morceau un peu plus dur' : ' a toutes les notes'} :` : known.includes(l[0]) ? 'Juste un peu au-dessus de ce que tu sais déjà jouer :' : `Un peu plus dur que ${me}${who ? `, de ${who}` : ''} :`, ...(same ? [swap('full')] : []), ...l.map(open));
    if (who) { const all = [...others].sort((a, b) => b.d - a.d).slice(0, 3); return done(k === undefined ? `De ${who}, les plus durs :` : `Rien de plus dur${by}. Les plus durs :`, ...all.map(open)); }
    if (k === undefined && g.how === 'firm') return done('Avec un peu de défi :', ...above(35).map(open));
    if (ctx.title && k !== undefined) return done(`${ctx.title} est déjà le plus dur de tous.`, ...next);
    return null;
  }
  if (!g.say && !g.part && (g.how === 'less' || (g.how === 'mild' && (g.piece || g.wish)))) {
    const same = !g.piece && !who, l = softer(same && down.length ? 2 : 3);
    if (same && ctx.run && !g.self) return done(`On peut laisser ce passage et y revenir plus tard${down.length ? ', ou prendre une version plus simple' : ''}.`, act('Passer à un autre passage', 'skip', true), ...(down.length ? [swap('easy')] : [way]));
    if (l.length) return done(same && down.length ? 'Une version plus simple de ce morceau, ou un autre morceau :' : k === undefined ? (who ? `De ${who}, les plus abordables :` : 'Pour commencer en douceur :') : `Plus abordable que ${me}${who ? `, de ${who}` : ''} :`, ...(same && down.length ? [swap('easy')] : []), ...l.map(open));
    if (who) { const all = [...others].sort((a, b) => a.d - b.d).slice(0, 3); if (all.length) return done(`Rien de plus facile${by}. Les plus abordables :`, ...all.map(open)); }
    if (ctx.title) return done(`${ctx.title} est déjà ce que j’ai de plus facile. Tu peux l’apprendre plus tranquillement.`, ...(down.length ? [swap('easy')] : []), way);
  }
  return null;
}
