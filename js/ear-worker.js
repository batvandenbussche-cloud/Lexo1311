// L'oreille travaille à part, pour que l'écran reste fluide : elle reçoit la suite du son, et rend une réponse par tranche de 20 ms.
import { Ear } from './ear.js';

let ear = null;
self.onmessage = ({ data }) => {
  if (data.weights) { ear = new Ear(data.rate, data.weights); self.postMessage({ ready: true }); return; }
  if (data.clear) ear.reset();
  const out = [], from = performance.now();
  ear.hear(data.x, (e, after) => out.push({ on: e.on.slice(), up: e.up.slice(), t: data.t - after / e.rate }));
  self.postMessage({ out, ms: performance.now() - from, tuned: ear.tuned });
};
