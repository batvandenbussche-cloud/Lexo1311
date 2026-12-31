// Écoute un enregistrement à part, pour que l'écran reste fluide.
import { hearPart, pitchOf } from './transcribe.js';
import { listener } from './transcribe-fine.js';

let fine = null;
self.onmessage = async ({ data }) => {
  try {
    if (data.cnn) {
      const at = new URL('../assets/ecoute/', import.meta.url).href, ort = await import(`${at}ort.wasm.min.mjs`);
      ort.env.wasm.wasmPaths = at; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
      fine = await listener(ort, data.cnn, data.rnn);
      self.postMessage({ ok: true });
    } else if (data.bit) { const r = await fine(data.bit, data.again); self.postMessage({ r }, Object.values(r).map((v) => v.buffer)); }
    else if (data.tuned === undefined) self.postMessage({ tuned: pitchOf(data.x, data.rate, data.weights) });
    else { const r = hearPart(data.x, data.rate, data.weights, data.tuned, data.a, data.b, (tick) => self.postMessage({ tick })); self.postMessage(r, [r.on.buffer, r.up.buffer]); }
  } catch (e) { self.postMessage({ error: String(e?.message || e) }); }
};
