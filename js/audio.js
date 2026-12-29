// Son : piano échantillonné (Salamander Grand Piano) et métronome.

const KEYS = Array.from({ length: 30 }, (_, i) => 21 + i * 3);

export class Piano {
  constructor() { this.ctx = null; this.buf = new Map(); this.voices = new Set(); this.volume = 1.5; }

  // à appeler depuis un geste de l'utilisateur
  async start() {
    if (!this.ctx) {
      this.session('playback');
      const C = window.AudioContext || window.webkitAudioContext;
      this.ctx = new C({ latencyHint: 'interactive' });
      this.out = this.ctx.createGain();
      this.out.gain.value = this.volume;
      // limiteur : fort sans saturer, même sur un haut-parleur de téléphone
      const lim = this.ctx.createDynamicsCompressor();
      lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.16;
      this.out.connect(lim).connect(this.ctx.destination);
      this.lim = lim;
      this.loading = this.load();
    }
    this.unmute();
    if (this.ctx.state !== 'running') await this.ctx.resume().catch(() => {});
  }

  // iPhone et iPad coupent le son des pages quand le bouton silencieux est mis.
  // Une piste audio muette, lancée au toucher, les fait passer sur le volume des médias.
  // Pas pendant que le micro est ouvert : relancer cette piste le couperait.
  unmute() {
    if (this.recording) { this.silent?.pause(); return; }
    if (!/iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) || !('ontouchend' in document)) return;
    if (!this.silent) {
      const n = 4000, b = new Uint8Array(44 + n), d = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => { b[o + i] = c.charCodeAt(0); });
      w(0, 'RIFF'); d.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); w(36, 'data'); d.setUint32(40, n, true); b.fill(128, 44);
      this.silent = new Audio('data:audio/wav;base64,' + btoa(String.fromCharCode(...b)));
      this.silent.loop = true;
      this.silent.setAttribute('playsinline', '');
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.silent.pause(); });
    }
    if (this.silent.paused) this.silent.play().catch(() => {});
  }

  // iPad : jouer même en mode silencieux, et garder le haut-parleur quand le micro est ouvert
  session(type) { this.recording = type === 'play-and-record'; if (this.recording) this.silent?.pause(); try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* non pris en charge */ } }

  async load() {
    const order = [...KEYS].sort((a, b) => Math.abs(a - 60) - Math.abs(b - 60));
    await Promise.all(order.map(async (k) => {
      try {
        const r = await fetch(`assets/samples/${k}.mp3`);
        const b = await new Promise((ok, no) => r.arrayBuffer().then((a) => this.ctx.decodeAudioData(a, ok, no), no));
        const d = b.getChannelData(0);
        let i = 0;
        while (i < d.length && Math.abs(d[i]) < 0.004) i++; // silence ajouté par le MP3
        // toutes les notes au même niveau d'écoute
        let e = 0;
        const len = Math.min(d.length - i, b.sampleRate / 2);
        for (let j = i; j < i + len; j++) e += d[j] * d[j];
        const gain = Math.min(9, 0.17 / Math.sqrt(e / len || 1));
        this.buf.set(k, { b, gain, off: Math.max(0, i / b.sampleRate - 0.002) });
      } catch { /* le son de secours prend le relais */ }
    }));
  }

  get time() { return this.ctx ? this.ctx.currentTime : performance.now() / 1000; }
  setVolume(v) { this.volume = v; if (this.out) this.out.gain.value = v; }

  note(midi, vel = 80, when = 0, dur = 1) {
    if (!this.ctx) return null;
    const ctx = this.ctx, t = Math.max(when, ctx.currentTime), g = ctx.createGain();
    const amp = 0.3 + 0.7 * (vel / 127) ** 1.2;
    let k = null;
    for (const x of this.buf.keys()) if (k === null || Math.abs(x - midi) < Math.abs(k - midi)) k = x;
    let src;
    if (k !== null && Math.abs(k - midi) < 8) {
      src = ctx.createBufferSource();
      src.buffer = this.buf.get(k).b;
      src.playbackRate.value = 2 ** ((midi - k) / 12);
      g.gain.setValueAtTime(amp * this.buf.get(k).gain, t);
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

  click(when, force) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = Math.max(when, this.ctx.currentTime);
    o.frequency.value = force === 1 ? 1812 : force > 0.4 ? 1209 : 906; // entre deux touches : le micro ne les confond pas avec une note
    g.gain.setValueAtTime(0.35 * force, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + 0.06);
    const v = { src: o, g };
    this.voices.add(v);
    o.onended = () => this.voices.delete(v);
  }
}
