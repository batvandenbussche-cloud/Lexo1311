// Fabrique les phrases de la voix : node tools/voice.mjs <piper> <voix.onnx> <voix.onnx.json>
// Voix : fr_FR-siwis-medium (Piper), entraînée sur SIWIS, CC BY 4.0
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { LINES } from '../js/voice.js';
const [, , piper, model, conf] = process.argv, dir = new URL('../assets/voice/', import.meta.url).pathname, tmp = fs.mkdtempSync('/tmp/voix-');
fs.mkdirSync(dir, { recursive: true });
for (const [id, text] of LINES) {
  execFileSync(piper, ['-m', model, '-c', conf, '--length-scale', '1.15', '-f', `${tmp}/${id}.wav`], { input: text.replace(/’/g, "'"), stdio: ['pipe', 'ignore', 'ignore'] });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${tmp}/${id}.wav`, '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-17:TP=-2', '-ar', '24000', '-ac', '1', '-b:a', '40k', '-map_metadata', '-1', `${dir}${id}.mp3`]);
}
fs.rmSync(tmp, { recursive: true });
