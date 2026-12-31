// Lecture de partitions MusicXML (.musicxml, .xml) et compressées (.mxl).

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

async function unzipScore(buffer) {
  const d = new DataView(buffer), u8 = new Uint8Array(buffer);
  let e = u8.length - 22;
  while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Fichier .mxl illisible.');
  let p = d.getUint32(e + 16, true);
  const files = [];
  for (let i = d.getUint16(e + 10, true); i > 0; i--) {
    const nl = d.getUint16(p + 28, true);
    files.push({ name: new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)), method: d.getUint16(p + 10, true), size: d.getUint32(p + 20, true), at: d.getUint32(p + 42, true) });
    p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  const f = files.find((x) => /\.(musicxml|xml)$/i.test(x.name) && !x.name.startsWith('META-INF'));
  if (!f) throw new Error('Aucune partition dans ce fichier .mxl.');
  const start = f.at + 30 + d.getUint16(f.at + 26, true) + d.getUint16(f.at + 28, true);
  const bytes = u8.subarray(start, start + f.size);
  if (f.method === 0) return bytes;
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// Ordre de lecture des mesures, reprises et fins 1/2 comprises.
export function unroll(ms) {
  const order = [];
  let start = 0, pass = 1, i = 0;
  while (i < ms.length && order.length < 5000) {
    const m = ms[i];
    if (m.forward && start !== i) { start = i; pass = 1; }
    if (m.ending && !m.ending.includes(pass)) { i++; continue; }
    order.push(i);
    if (m.backward && pass < m.backward) { pass++; i = start; continue; }
    if (m.backward) { start = i + 1; pass = 1; }
    i++;
  }
  return order;
}

export async function parseMusicXml(buffer) {
  const head = new Uint8Array(buffer, 0, 2);
  const bytes = head[0] === 0x50 && head[1] === 0x4b ? await unzipScore(buffer) : new Uint8Array(buffer);
  const enc = bytes[0] === 0xfe || bytes[0] === 0xff ? (bytes[0] === 0xff ? 'utf-16le' : 'utf-16be') : 'utf-8';
  const doc = new DOMParser().parseFromString(new TextDecoder(enc).decode(bytes), 'text/xml');
  if (!doc.querySelector('score-partwise')) throw new Error('Ce fichier XML n’est pas une partition MusicXML.');
  const txt = (el, q) => el.querySelector(q)?.textContent.trim();
  const raw = { tracks: [], tempos: [], timesigs: [], keysigs: [], pedals: [], title: txt(doc, 'work-title') || txt(doc, 'movement-title') };

  [...doc.querySelectorAll('score-partwise > part')].forEach((part, pi) => {
    let div = 1, ts = { num: 4, den: 4 }, ending = null;
    const ms = [...part.children].filter((x) => x.tagName === 'measure').map((el) => {
      const m = { notes: [], tempos: [], len: 0 };
      let at = 0, last = 0;
      for (const x of el.children) {
        if (x.tagName === 'attributes') {
          div = +txt(x, 'divisions') || div;
          if (x.querySelector('time beats')) m.ts = ts = { num: txt(x, 'beats').split('+').reduce((a, b) => a + +b, 0), den: +txt(x, 'beat-type') };
          if (x.querySelector('key fifths')) m.key = +txt(x, 'fifths');
        } else if (x.tagName === 'backup') at -= +txt(x, 'duration') / div;
        else if (x.tagName === 'forward') at += +txt(x, 'duration') / div;
        else if (x.tagName === 'direction' || x.tagName === 'sound') {
          const s = x.tagName === 'sound' ? x : x.querySelector('sound[tempo]');
          if (s?.getAttribute('tempo')) m.tempos.push({ at, spq: 60 / +s.getAttribute('tempo') });
        } else if (x.tagName === 'barline') {
          const r = x.querySelector('repeat'), n = x.querySelector('ending');
          if (r?.getAttribute('direction') === 'forward') m.forward = true;
          if (r?.getAttribute('direction') === 'backward') m.backward = +r.getAttribute('times') || 2;
          if (n?.getAttribute('type') === 'start') ending = (n.getAttribute('number') || '1').split(/[ ,]+/).map(Number);
          m.ending = ending;
          if (n && n.getAttribute('type') !== 'start') ending = null;
        } else if (x.tagName === 'note') {
          if (x.querySelector('grace')) continue;
          const dur = (+txt(x, 'duration') || 0) / div, chord = x.querySelector('chord');
          const beat = chord ? last : at;
          if (!chord) { last = at; at += dur; }
          const pit = x.querySelector('pitch');
          if (pit) {
            const step = txt(pit, 'step'), alter = Math.round(+txt(pit, 'alter') || 0), oct = +txt(pit, 'octave');
            const ties = [...x.querySelectorAll(':scope > tie')].map((t) => t.getAttribute('type'));
            m.notes.push({ at: beat, dur, midi: 12 * (oct + 1) + STEP[step] + alter, step, alter, staff: +txt(x, 'staff') || 1, tieStart: ties.includes('start'), tieStop: ties.includes('stop') });
          }
        }
        m.len = Math.max(m.len, at);
      }
      m.ending ??= ending;
      m.len ||= ts.num * 4 / ts.den;
      return m;
    });

    let beat = 0;
    const staves = new Map(), tied = new Map();
    for (const i of unroll(ms)) {
      const m = ms[i];
      if (pi === 0) {
        if (m.ts) raw.timesigs.push({ beat, ...m.ts });
        if (m.key !== undefined) raw.keysigs.push({ beat, fifths: m.key });
        for (const t of m.tempos) raw.tempos.push({ beat: beat + t.at, spq: t.spq });
      }
      for (const n of m.notes) {
        const b = beat + n.at, k = n.staff + ':' + n.midi, prev = tied.get(k);
        if (n.tieStop && prev) { prev.dur = b + n.dur - prev.beat; if (!n.tieStart) tied.delete(k); continue; }
        const note = { beat: b, dur: n.dur, midi: n.midi, vel: 80, step: n.step, alter: n.alter, ch: 0 };
        if (n.tieStart) tied.set(k, note);
        if (!staves.has(n.staff)) staves.set(n.staff, []);
        staves.get(n.staff).push(note);
      }
      beat += m.len;
    }
    for (const [s, notes] of [...staves].sort((a, b) => a[0] - b[0])) raw.tracks.push({ name: `Partie ${pi + 1}, portée ${s}`, notes, ch: 0 });
  });
  if (!raw.tracks.length) throw new Error('Aucune note trouvée dans cette partition.');
  return raw;
}
