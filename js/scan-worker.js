// Lit les pages d'une partition à part, pour que l'écran reste fluide.
import { eye, prepare, turn, upright } from './scan-eye.js';
import { read, toRaw } from './scan.js';

const here = (f) => new URL(`../assets/${f}`, import.meta.url).href;
const get = async (f) => { const r = await fetch(here(f)); if (!r.ok) throw new Error('réseau'); return r; };
let look = null;
self.onmessage = async ({ data }) => {
  try {
    if (data.start) {
      const [ort, trunk, judge, meta] = await Promise.all([import(here('ecoute/ort.wasm.min.mjs')), get('scan/regard.onnx').then((r) => r.arrayBuffer()), get('scan/juge.onnx').then((r) => r.arrayBuffer()), get('scan/signes.json').then((r) => r.json())]);
      ort.env.wasm.wasmPaths = here('ecoute/'); ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
      look = await eye(ort, new Uint8Array(trunk), new Uint8Array(judge), meta); self.postMessage({ ok: true });
    } else if (data.page) {
      const x = new Float32Array(data.page.length); for (let i = 0; i < x.length; i++) x[i] = data.page[i] / 255;
      const tick = (v) => self.postMessage({ tick: v }), page = { data: x, w: data.w, h: data.h };
      // une photo couchée est redressée d'un côté, puis de l'autre si les clés n'y sont pas
      const { img } = prepare(upright(page)); let signs = [];
      const clefs = (l) => l.filter((o) => o.c.startsWith('clef_') && o.p > 0.5).length;
      if (img) { signs = await look(img, tick); if (!clefs(signs)) { const other = await look(turn(turn(img)), tick); if (clefs(other)) signs = other; } }
      self.postMessage({ signs });
    } else {
      const r = read(data.pages), raw = toRaw(r, { bpm: data.bpm || 90 });
      self.postMessage({ raw, bars: r.ms.length, doubt: r.doubt });
    }
  } catch (e) { self.postMessage({ error: String(e?.message || e) }); }
};
