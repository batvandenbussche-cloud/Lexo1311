import fs from 'node:fs';
import { decode } from '../js/catalog-format.js';
export const piece = (id) => decode(JSON.parse(fs.readFileSync(new URL(`../assets/pieces/${id}.json`, import.meta.url))));
