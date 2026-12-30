import test from 'node:test';
import assert from 'node:assert/strict';

// un AudioContext de théâtre : son horloge avance quand on le dit, et il peut se couper comme sur iPad
let now = 0; const made = [], played = [];
const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
const node = (o = {}) => ({ gain: param(), connect: (x) => x, disconnect() {}, ...o });
class Ctx {
  constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; this.cut = false; made.push(this); }
  createGain() { return node(); }
  createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
  createOscillator() { const c = this; return node({ frequency: param(), start: (t) => played.push({ c, t }), stop() {} }); }
  resume() { if (this.cut) return new Promise(() => {}); this.state = 'running'; return Promise.resolve(); }
  suspend() { return this.cut ? new Promise(() => {}) : Promise.resolve(); }
  close() { this.closed = true; return Promise.resolve(); }
}
globalThis.window = { AudioContext: Ctx }; globalThis.document = globalThis.document || { addEventListener() {} };
globalThis.fetch = async () => { throw new Error('pas de réseau'); };
performance.now = () => now * 1000;
const { Piano } = await import('../js/audio.js');
// la vie passe : l'horloge de l'appareil avance toujours, celle du son seulement si elle n'est pas arrêtée
const live = (p, s, each) => { for (let k = 0; k < Math.round(s * 50); k++) { now += 0.02; for (const c of made) if (!c.cut && !c.closed && c.state === 'running') c.currentTime += 0.02; p.watch(); each?.(p.time); } };
const fresh = async () => { made.length = played.length = 0; const p = new Piano(); await p.start(); return p; };

test('tout va bien : l’heure du jeu suit celle du son', async () => {
  const p = await fresh(), a = p.time, c = p.ctx.currentTime; live(p, 5);
  assert.ok(Math.abs((p.time - a) - (p.ctx.currentTime - c)) < 1e-6); assert.ok(!p.stuck); assert.equal(made.length, 1);
  p.note(60, 80, p.time + 0.5, 1); assert.ok(Math.abs(played[0].t - (p.ctx.currentTime + 0.5)) < 1e-6, 'la note sonne à l’heure du son');
});
test('le son se fige : les notes avancent quand même, sans jamais reculer, et sans s’entasser pour plus tard', async () => {
  const p = await fresh(); live(p, 2); const a = p.time; p.ctx.cut = true;
  let last = a; live(p, 5, (t) => { assert.ok(t >= last); last = t; });
  assert.ok(last - a > 4.5 && last - a <= 5.01, `avancé de ${last - a}`); assert.ok(p.stuck);
  assert.equal(p.note(60, 80, p.time, 1), null); p.click(p.time, 1); assert.equal(played.length, 0);
  // le son revient de lui-même : l'heure continue d'où elle était, et les notes sonnent à nouveau au bon moment
  p.ctx.cut = false; const b = p.time; live(p, 1, (t) => { assert.ok(t >= last); last = t; });
  assert.ok(Math.abs(p.time - b - 1) < 0.05); assert.ok(!p.stuck); p.note(60, 80, p.time + 0.2, 1); assert.ok(Math.abs(played[0].t - (p.ctx.currentTime + 0.2)) < 1e-6);
});
test('coupé pour de bon : au toucher suivant, un son neuf s’ouvre, et rien n’attend une réponse qui ne vient pas', async () => {
  for (const state of ['interrupted', 'running', 'suspended']) {
    const p = await fresh(), old = p.ctx; live(p, 2); old.cut = true; old.state = state; live(p, 1); const a = p.time;
    await p.start(); assert.notEqual(p.ctx, old, state); assert.ok(old.closed); assert.equal(made.length, 2);
    assert.ok(p.time >= a && p.time - a < 0.05); assert.ok(p.note(60, 80, p.time, 1)); assert.equal(played[0].c, p.ctx); live(p, 1); assert.ok(p.time - a > 0.95 && !p.stuck);
  }
});
test('le son ne répond pas : on démarre quand même en une demi-seconde', async () => {
  const p = await fresh(); live(p, 1); p.ctx.cut = true; p.ctx.state = 'interrupted'; // trop récent pour être vu comme arrêté
  const t = process.hrtime.bigint(); await p.start(); const ms = Number(process.hrtime.bigint() - t) / 1e6; assert.ok(ms > 300 && ms < 1500, `${ms} ms`);
});
test('pendant que le micro écoute, le son n’est pas remplacé en douce', async () => {
  const p = await fresh(), c = p.ctx; live(p, 1); p.recording = true; c.cut = true; live(p, 1); assert.ok(p.stuck); c.cut = false; c.state = 'running'; await p.start(); assert.equal(p.ctx, c);
});
