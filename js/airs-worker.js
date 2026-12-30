// Compare ce qui est entendu à tous les morceaux, à part, pour que l'écran reste fluide.
import { entry, rank, shape, spectra, unpack } from './airs.js';

let index = [];
self.onmessage = ({ data }) => {
  try {
    if (data.index) { index = unpack(data.index).concat(data.mine.map(([id, C]) => entry(id, C))); self.postMessage({ ok: true }); return; }
    const Q = shape(data.x ? spectra(data.x, data.rate) : data); self.postMessage({ list: Q ? rank(Q, index) : [] });
  } catch (e) { self.postMessage({ error: String(e?.message || e) }); }
};
