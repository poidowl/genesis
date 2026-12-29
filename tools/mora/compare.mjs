import fs from "node:fs";
import path from "node:path";
import { decodeWav, encodeWav, resampleTo } from "../../src/wav.mjs";
import { speakGenesis, resolveQuickstartVoiceLaws } from "../../concepts/genesis/quickstart/engine.mjs";
import { normalizeQuickstartText } from "../../concepts/genesis/quickstart/reading.mjs";
import { observePcm10ms, alignTranscriptHsmm } from "../../concepts/genesis/quickstart/voicelaws_fit.mjs";
import { learn, shape } from "./contours.mjs";

const [manifest, folder, edited] = process.argv.slice(2);
if (!manifest || !folder) throw Error("Usage: node tools/mora/compare.mjs split.json NEW_DIR [edited.json]");
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const local = file => path.resolve(path.dirname(manifest), file);
const { train, test, voiceLaws, voice, strength = 1 } = read(manifest);
const options = { voiceLaws: voiceLaws && local(voiceLaws), voice, seed: 108 };
const prior = resolveQuickstartVoiceLaws(options.voiceLaws);
const norm = text => normalizeQuickstartText(text).replace(/[’'、。,.!?\s]/g,"");
const held = new Set(test.map(norm));
if (!test.length || train.some(r => held.has(norm(r.kana)))) throw Error("Check train/test separation");

function* observations() {
  for (const {wav, kana} of train) {
    const {samples, sampleRate} = decodeWav(fs.readFileSync(local(wav)));
    const obs = observePcm10ms(resampleTo(samples,sampleRate,48000));
    const {aligned, alignmentCost} = alignTranscriptHsmm(normalizeQuickstartText(kana),prior,obs);
    if (alignmentCost === 9.99) throw Error("Proportional alignment fallback, check training clip " + wav);
    yield { events: aligned.map(e => ({ ...e, lo:e.obsLo, hi:e.obsHi })),
      pitchSt: obs.pitchSt, db: obs.db };
  }
}

const table = edited ? read(edited) : learn(observations());
const apply = shape(table,strength);
const dir = path.resolve(folder);
for (let d = dir; ; d = path.dirname(d)) {
  if (fs.existsSync(path.join(d,".git","HEAD")) || fs.statSync(path.join(d,".git"),{throwIfNoEntry:false})?.isFile())
    throw Error("Choose a private output outside Git");
  if (d === path.dirname(d)) break;
}
fs.mkdirSync(dir, {mode:0o700});
const write = (file, data) => fs.writeFileSync(path.join(dir,file), data, {flag:"wx",mode:0o600});
write("contours.json", JSON.stringify(table,null,2));
function stats(samples) {
  const {pitchSt, db} = observePcm10ms(samples);
  const a = Array.from(pitchSt).filter((x,i) => Number.isFinite(x) && db[i]>-55).sort((x,y)=>x-y);
  const q = p => a[Math.floor((a.length-1)*p)];
  return { voicedFrames:a.length, p95_p05_st:a.length ? +(q(.95)-q(.05)).toFixed(3) : null };
}
const report = test.map((text,i) => {
  const a = speakGenesis(text,options);
  const b = speakGenesis(text,{...options,shapeJapanese:apply});
  if (a.wav.length !== b.wav.length) throw Error("Clock changed");
  const row = {index:i};
  for (const [label,sound] of [["A",a],["B",b]]) {
    const bytes = encodeWav(sound.wav, sound.sampleRate);
    write(i+"-"+label+".wav", bytes);
    row[label] = stats(decodeWav(bytes).samples);
  }
  return row;
});
write("report.json",JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
