// Son : piano échantillonné (Salamander Grand Piano) et métronome.

const KEYS = Array.from({ length: 30 }, (_, i) => 21 + i * 3);

export class Piano {
  constructor() { this.ctx = null; this.buf = new Map(); this.voices = new Set(); this.volume = 0.9; }

  // à appeler depuis un geste de l'utilisateur
  async start() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      this.ctx = new C({ latencyHint: 'interactive' });
      this.out = this.ctx.createGain();
      this.out.gain.value = this.volume;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      this.out.connect(comp).connect(this.ctx.destination);
      this.session('playback');
      this.loading = this.load();
    }
    if (this.ctx.state !== 'running') await this.ctx.resume().catch(() => {});
  }

  // iPad : jouer même en mode silencieux, et garder le haut-parleur quand le micro est ouvert
  session(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* non pris en charge */ } }

  async load() {
    const order = [...KEYS].sort((a, b) => Math.abs(a - 60) - Math.abs(b - 60));
    await Promise.all(order.map(async (k) => {
      try {
        const r = await fetch(`assets/samples/${k}.mp3`);
        const b = await new Promise((ok, no) => r.arrayBuffer().then((a) => this.ctx.decodeAudioData(a, ok, no), no));
        const d = b.getChannelData(0);
        let i = 0;
        while (i < d.length && Math.abs(d[i]) < 0.004) i++; // silence ajouté par le MP3
        this.buf.set(k, { b, off: Math.max(0, i / b.sampleRate - 0.002) });
      } catch { /* le son de secours prend le relais */ }
    }));
  }

  get time() { return this.ctx ? this.ctx.currentTime : performance.now() / 1000; }
  setVolume(v) { this.volume = v; if (this.out) this.out.gain.value = v; }

  note(midi, vel = 80, when = 0, dur = 1) {
    if (!this.ctx) return null;
    const ctx = this.ctx, t = Math.max(when, ctx.currentTime), g = ctx.createGain();
    const amp = 0.15 + 0.75 * (vel / 127) ** 1.4;
    let k = null;
    for (const x of this.buf.keys()) if (k === null || Math.abs(x - midi) < Math.abs(k - midi)) k = x;
    let src;
    if (k !== null && Math.abs(k - midi) < 8) {
      src = ctx.createBufferSource();
      src.buffer = this.buf.get(k).b;
      src.playbackRate.value = 2 ** ((midi - k) / 12);
      g.gain.setValueAtTime(amp, t);
      src.connect(g).connect(this.out);
      src.start(t, this.buf.get(k).off);
    } else {
      src = ctx.createOscillator();
      src.type = 'triangle';
      src.frequency.value = 440 * 2 ** ((midi - 69) / 12);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp * 0.4, t + 0.005);
      src.connect(g).connect(this.out);
      src.start(t);
    }
    const v = { src, g };
    this.voices.add(v);
    src.onended = () => this.voices.delete(v);
    if (dur !== null) this.release(v, t + Math.max(dur, 0.08));
    return v;
  }

  release(v, at = this.time) {
    if (!v) return;
    v.g.gain.setTargetAtTime(0, at, 0.07);
    try { v.src.stop(at + 0.5); } catch { /* déjà arrêté */ }
  }

  stopAll() {
    const t = this.time;
    for (const v of this.voices) {
      try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, 0.03); v.src.stop(t + 0.2); } catch { /* déjà arrêté */ }
    }
  }

  click(when, accent) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = Math.max(when, this.ctx.currentTime);
    o.frequency.value = accent ? 1760 : 1175;
    g.gain.setValueAtTime(accent ? 0.35 : 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + 0.06);
    const v = { src: o, g };
    this.voices.add(v);
    o.onended = () => this.voices.delete(v);
  }
}
