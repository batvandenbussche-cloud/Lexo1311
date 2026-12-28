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
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) { this.piano.session('playback'); throw e; }
    const ctx = this.piano.ctx;
    if (ctx.state !== 'running') await ctx.resume();
    this.src = ctx.createMediaStreamSource(this.stream);
    this.an = ctx.createAnalyser();
    this.an.fftSize = BUFFER;
    this.src.connect(this.an);
    this.det = new Detector(ctx.sampleRate);
    this.buf = new Float32Array(BUFFER);
    this.on = true;
    this.stream.getAudioTracks()[0].onended = () => { this.stop(); this.onStop?.(); };
    this.timer = setInterval(() => this.tick(), 20);
  }

  tick() {
    this.an.getFloatTimeDomainData(this.buf);
    const r = this.det.process(this.buf, this.piano.time, this.expected());
    this.level = r.level;
    for (const m of r.hits) this.onNote(m);
    if (r.heard !== null) this.onHeard(r.heard);
  }

  stop() {
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    this.src?.disconnect();
    this.on = false;
    this.level = 0;
    this.piano.session('playback');
  }
}
