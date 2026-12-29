import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { speakGenesis } from "../../concepts/genesis/quickstart/engine.mjs";
import { encodeWav } from "../../src/wav.mjs";
import { shape } from "./contours.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(),"mora-"));
try {
  const train = ["あさ'のひかり","ゆめ'のはなし","あめ'のにおい","そら'のあおさ",
    "はな'がさく？","ゆき'がふる？","かぜ'がふく？","あめ'がやむ？"].map((kana,i) => {
    const wav = i+".wav";
    // Artificial reference with a strong fall after the second mora.
    const r = speakGenesis(kana, {shapeJapanese(frames,events) {
      const fall = events.find(e => e.acc).hi;
      for (const [j,f] of frames.entries()) if (f) f.hz *= 2**((j<fall ? 4 : -4)/12);
    }});
    fs.writeFileSync(path.join(dir,wav),encodeWav(r.wav,r.sampleRate));
    return {kana,wav};
  });
  const test = ["もり'のみどり","ほし'がでる？"];
  fs.writeFileSync(path.join(dir,"split.json"),JSON.stringify({train,test}));
  const cli = fileURLToPath(new URL("./compare.mjs",import.meta.url));
  const report = JSON.parse(execFileSync(process.execPath,[cli,"split.json","ab"],{cwd:dir}));
  console.log(report);
  const read = f => fs.readFileSync(path.join(dir,"ab",f));
  const table = JSON.parse(read("contours.json"));
  assert.ok(Object.keys(table.rules).some(k => k.includes("fall")));
  for (const [i,text] of test.entries()) {
    const base = speakGenesis(text,{shapeJapanese:shape(table,0)});
    assert.ok(read(i+"-A.wav").equals(encodeWav(base.wav,base.sampleRate)));
    assert.ok(!read(i+"-A.wav").equals(read(i+"-B.wav")));
    assert.ok(report[i].B.p95_p05_st > report[i].A.p95_p05_st);
  }
} finally {
  fs.rmSync(dir,{recursive:true,force:true});
}
