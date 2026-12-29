// Entrées : piano numérique (Web MIDI) et micro.
import { Detector, BUFFER } from './dsp.js';

export const midiSupported = () => typeof navigator.requestMIDIAccess === 'function';

export class MidiInput {
  constructor(onOn, onOff, onChange) { Object.assign(this, { onOn, onOff, onChange, names: [] }); }
  async start() {
    this.access ??= await navigator.requestMIDIAccess();
    const wire = () => {
      this.names = [];
      for (const inp of this.access.inputs.values()) {
        if (inp.state === 'disconnected') continue;
        this.names.push(inp.name || 'Piano MIDI');
        inp.onmidimessage = (e) => {
          const [s, n, v] = e.data, c = s >> 4;
          if (c === 9 && v > 0) this.onOn(n, v); else if (c === 8 || c === 9) this.onOff(n);
        };
      }
      this.onChange(this.names);
    };
    this.access.onstatechange = wire;
    wire();
    return this.names;
  }
}

export class MicInput {
  // expected() donne les notes attendues ; onNote(midi) une note validée ; onHeard(midi) une autre note entendue
  constructor(piano, expected, onNote, onHeard) { Object.assign(this, { piano, expected, onNote, onHeard, level: 0, on: false }); }

  async start() {
    await this.piano.start();
    this.piano.session('play-and-record');
    try { await this.open(); } catch (e) { this.piano.session('playback'); throw e; }
    this.on = true; this.tries = 0; this.zeros = false; this.deafT = -1e9;
    this.timer = setInterval(() => this.tick(), 20);
  }

  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const ctx = this.piano.ctx;
    if (ctx.state !== 'running') await ctx.resume();
    this.src = ctx.createMediaStreamSource(this.stream);
    this.an = ctx.createAnalyser();
    this.an.fftSize = BUFFER;
    this.src.connect(this.an);
    this.det = new Detector(ctx.sampleRate);
    this.buf = new Float32Array(BUFFER);
    this.okAt = this.heardAt = performance.now();
  }

  // l'iPad coupe parfois le micro sans prévenir (voix, appel, autre son) : piste arrêtée, horloge figée ou silence parfait
  alive() {
    const t = this.stream?.getAudioTracks()[0], now = this.piano.time, moved = now !== this.clock;
    this.clock = now;
    if (this.buf.some((x) => x !== 0)) this.heardAt = performance.now();
    // certains micros rendent un vrai zéro quand la pièce est calme : on ne rouvre qu'une fois pour ça
    const mute = performance.now() - this.heardAt > 2500 && !this.zeros;
    if (mute) this.zeros = true;
    return !!t && t.readyState === 'live' && !t.muted && this.piano.ctx.state === 'running' && moved && !mute;
  }

  tick() {
    if (this.reviving) return;
    this.an.getFloatTimeDomainData(this.buf);
    const now = performance.now();
    const was = this.zeros, ok = this.alive();
    if (this.zeros && !was) { this.revive(); return; }
    if (ok) { this.okAt = now; if (this.tries) { this.tries = 0; this.onBack?.(); } }
    else if (now - this.okAt > 500) { this.revive(); return; }
    const fuss = this.det.fuss, r = this.det.process(this.buf, this.piano.time, this.expected());
    this.level = r.level;
    // quand l'application parle, le micro l'entend : ce n'est ni une note ni du bruit dans la pièce
    if (this.deaf?.()) this.deafT = now;
    if (now - this.deafT < 350) { this.det.fuss = fuss; this.det.wait = []; return; }
    for (const m of r.hits) this.onNote(m, r.late);
    if (r.heard !== null) this.onHeard(r.heard);
  }

  // rouvre le micro ; après deux essais sans résultat, on demande un toucher (l'iPad l'exige parfois)
  async revive(touched = false) {
    if (!this.on || (this.reviving && !touched)) return;
    const mine = this.reviving = {};
    this.tries++; this.level = 0;
    if (this.tries > 2) this.onLost?.();
    this.close();
    const limit = new Promise((r, no) => setTimeout(() => no(new Error('trop long')), 2500));
    try { this.piano.session('play-and-record'); this.piano.ctx.resume().catch(() => {}); await Promise.race([this.open(), limit]); } catch { /* nouvel essai plus bas */ }
    if (this.reviving !== mine) return;
    if (!this.on) { this.close(); this.reviving = null; return; }
    // laisse au micro le temps de repartir, de plus en plus longtemps
    this.okAt = performance.now() + Math.min(3000, 400 * this.tries);
    this.reviving = null;
    if (!this.an) this.an = this.piano.ctx.createAnalyser();
  }

  close() { this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; try { this.src?.disconnect(); } catch { /* déjà débranché */ } }

  stop() {
    clearInterval(this.timer);
    this.on = false; this.reviving = null;
    this.close();
    this.level = 0;
    this.piano.session('playback');
  }
}
