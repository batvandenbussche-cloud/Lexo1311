// Fabrique assets/airs.bin : de quoi reconnaître chaque morceau à l'oreille. À relancer quand un morceau est ajouté ou changé (deux minutes).
import fs from 'node:fs';
import { CATALOG } from '../js/catalog.js';
import { decode } from '../js/catalog-format.js';
import { buildSong } from '../js/song.js';
import { entry, pack, rank, shapeOf } from '../js/airs.js';
const at = (f) => new URL(`../assets/${f}`, import.meta.url), D = 12;
const list = CATALOG.map(({ id }) => [id, shapeOf(buildSong(decode(JSON.parse(fs.readFileSync(at(`pieces/${id}.json`))))).notes)]);
// vingt secondes de chaque morceau face à tous les autres : certains ressemblent à tout, on en tient compte (en partie)
const index = list.map(([id, C]) => entry(id, C)), sum = {};
for (const [id, C] of list) { const a = Math.floor(C.length / D * 0.4); for (const r of rank(C.slice(a * D, (a + 100) * D), index, index.length)) if (r.id !== id) (sum[r.id] ||= []).push(r.score); }
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, all = mean(Object.values(sum).map(mean));
const common = Object.fromEntries(Object.entries(sum).map(([id, a]) => [id, +(0.4 * (mean(a) - all)).toFixed(4)]));
fs.writeFileSync(at('airs.bin'), pack(list, common)); console.log(list.length, 'morceaux', fs.statSync(at('airs.bin')).size, 'octets');
