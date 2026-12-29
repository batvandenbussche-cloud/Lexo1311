// La voix qui guide : celle de l'appareil, en français. Rien n'est envoyé sur internet par l'application.
const synth = globalThis.speechSynthesis, FUNNY = /eddy|flo\b|grand|reed|rocko|sandy|shelley/i, NICE = /siri|premium|enhanced|amélior|audrey|aurélie|thomas|google|natural/i;
let until = 0, ready = false;

export const aloud = (t) => t.replace(/♯/g, ' dièse').replace(/♭/g, ' bémol').replace(/ ?%/g, ' pour cent').replace(/n° ?/g, 'numéro ').replace(/op\. ?/gi, 'opus ').replace(/ :/g, ',').replace(/\s+/g, ' ').trim();
export function pick(list) {
  const score = (v) => (/^fr/i.test(v.lang) ? 10 : -99) + (/^fr[-_](FR|BE)/i.test(v.lang) ? 2 : 0) + (NICE.test(v.name) ? 3 : 0) + (v.localService ? 1 : 0) - (FUNNY.test(v.name) ? 6 : 0);
  return [...list].sort((a, b) => score(b) - score(a)).find((v) => score(v) > 0) || null;
}
// Safari n'autorise la voix qu'après un premier toucher : on l'éveille à ce moment-là
export function wake() {
  if (ready || !synth) return;
  ready = true;
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } catch { /* pas de voix : le texte suffit */ }
}
export function speak(text) {
  if (!synth) return;
  try {
    synth.cancel();
    const u = new SpeechSynthesisUtterance(aloud(text)), v = pick(synth.getVoices());
    u.lang = v?.lang || 'fr-FR'; if (v) u.voice = v;
    u.rate = 1.05;
    // durée estimée : Safari oublie parfois de prévenir que la phrase est finie
    const mine = until = performance.now() + 500 + u.text.length * 70;
    u.onend = u.onerror = () => { if (until === mine) until = 0; };
    synth.speak(u);
  } catch { until = 0; }
}
export function quiet() { until = 0; try { synth?.cancel(); } catch { /* rien à couper */ } }
export const speaking = () => until > performance.now();
