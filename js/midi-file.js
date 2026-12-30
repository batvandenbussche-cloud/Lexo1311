// Lecture d'un fichier MIDI standard (formats 0 et 1). Les temps sont exprimés en noires.

export function parseMidi(buffer) {
  const d = new DataView(buffer), u8 = new Uint8Array(buffer);
  let p = 0;
  const str = (n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(u8[p++]); return s; };
  if (u8.length > 20 && str(4) === 'RIFF') p = 20; else p = 0;
  if (str(4) !== 'MThd') throw new Error('Ce fichier n’est pas un fichier MIDI.');
  const hlen = d.getUint32(p); p += 4;
  const format = d.getUint16(p), ntrk = d.getUint16(p + 2), div = d.getUint16(p + 4);
  p += hlen;
  if (div & 0x8000) throw new Error('Ce fichier MIDI utilise un minutage vidéo (SMPTE), non pris en charge.');
  const raw = { tracks: [], tempos: [], timesigs: [], keysigs: [], pedals: [] };
  const dec = new TextDecoder(), prog = new Map(); // l'instrument choisi sur chaque canal

  for (let tr = 0; tr < ntrk && p + 8 <= u8.length; tr++) {
    const id = str(4), len = d.getUint32(p); p += 4;
    const end = Math.min(p + len, u8.length);
    if (id !== 'MTrk') { p = end; tr--; continue; }
    const vlq = () => { let v = 0, b; do { b = u8[p++]; v = (v << 7) | (b & 127); } while (b & 128 && p < end); return v; };
    let tick = 0, status = 0, name = '';
    const open = new Map(), byCh = new Map();
    const close = (key, beat) => { const n = open.get(key)?.shift(); if (n) n.dur = Math.max(beat - n.beat, 0.02); };
    while (p < end) {
      tick += vlq();
      const beat = tick / div;
      if (u8[p] & 128) status = u8[p++];
      if (status === 0xff) {
        const type = u8[p++], n = vlq(), at = p; p += n;
        if (type === 3) name = dec.decode(u8.subarray(at, at + n));
        else if (type === 0x51) raw.tempos.push({ beat, spq: ((u8[at] << 16) | (u8[at + 1] << 8) | u8[at + 2]) / 1e6 });
        else if (type === 0x58) raw.timesigs.push({ beat, num: u8[at] || 4, den: 2 ** u8[at + 1] });
        else if (type === 0x59) raw.keysigs.push({ beat, fifths: d.getInt8(at) });
        else if (type === 0x2f) break;
      } else if (status === 0xf0 || status === 0xf7) { p += vlq(); }
      else {
        const cmd = status >> 4, ch = status & 15, a = u8[p++], b = cmd === 12 || cmd === 13 ? 0 : u8[p++];
        const key = ch * 128 + a;
        if (cmd === 9 && b > 0) {
          const n = { beat, dur: 0.25, midi: a, vel: b, ch };
          if (!open.has(key)) open.set(key, []);
          open.get(key).push(n);
          if (!byCh.has(ch)) byCh.set(ch, []);
          byCh.get(ch).push(n);
        } else if (cmd === 8 || cmd === 9) close(key, beat);
        else if (cmd === 12) { if (!byCh.has(ch) || !prog.has(ch)) prog.set(ch, a); }
        else if (cmd === 11 && a === 64) raw.pedals.push({ beat, ch, on: b >= 64 });
      }
    }
    for (const [ch, notes] of byCh) {
      if (ch === 9) continue; // batterie
      raw.tracks.push({ name: name || `Piste ${tr + 1}`, notes, ch });
    }
    p = end;
  }
  for (const t of raw.tracks) t.prog = prog.has(t.ch) ? prog.get(t.ch) : prog.size ? 0 : -1;
  if (!raw.tracks.length) throw new Error('Aucune note trouvée dans ce fichier MIDI.');
  return raw;
}
