// Fabrique les phrases de la voix : node tools/voice.mjs <piper> <voix.onnx> <voix.onnx.json>
// Voix : fr_FR-siwis-medium (Piper), entraînée sur SIWIS, CC BY 4.0
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { TEXTS } from '../js/lessons.js';
import { LINES, nameOf, script } from '../js/voice.js';
const [, , piper, model, conf] = process.argv, dir = new URL('../assets/voice/', import.meta.url).pathname, tmp = fs.mkdtempSync('/tmp/voix-');
fs.mkdirSync(`${dir}l`, { recursive: true }); fs.mkdirSync(`${tmp}/l`);
// les phrases du guide, puis celles du cours, rangées dans l/ sous une empreinte de leur texte
for (const [id, text] of [...LINES, ...TEXTS.filter((t) => !script(t).length).map((t) => [nameOf(t), t])]) {
  execFileSync(piper, ['-m', model, '-c', conf, '--length-scale', '1.15', '-f', `${tmp}/${id}.wav`], { input: text.replace(/’/g, "'"), stdio: ['pipe', 'ignore', 'ignore'] });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${tmp}/${id}.wav`, '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-17:TP=-2', '-ar', '24000', '-ac', '1', '-b:a', '40k', '-map_metadata', '-1', `${dir}${id}.mp3`]);
}
fs.rmSync(tmp, { recursive: true });
