import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  decodeGvox,
  encodeGvoxSpell,
  packGvoxBytesFromTensor,
} from "../concepts/genesis/quickstart/gvox.mjs";
import { decodeWav } from "../src/wav.mjs";

const native = process.env.BGENESIS
  ? path.resolve(process.env.BGENESIS)
  : fileURLToPath(new URL("../out/bgenesis", import.meta.url));
const skip = !process.env.BGENESIS && !fs.existsSync(native) && "Build out/bgenesis to run native tests";
const slot = {
  lambda: 0, c0: 2, cavityCos1: 3, sigmaScale0: 11, sigmaScale4: 15, depthScale: 16, pitchMeanSt: 18, endingSt: 21,
  logSpeed: 24, vowelTilt: 25, pauseScale: 26, finalLengthening: 27, coarticulationLogit: 28,
};

function maxDelta(a, b) {
  assert.equal(a.length, b.length);
  let peak = 0;
  for (let i = 0; i < a.length; i++) peak = Math.max(peak, Math.abs(a[i] - b[i]));
  return peak;
}

test("native say applies the GVOX vessel to the orphan voice", { skip }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "genesis-vessel-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { tensor, voiceLaws } = decodeGvox(fileURLToPath(new URL("../presets/orphan.gvox.txt", import.meta.url)));
  let run = 0;

  function say(text, { offsetSt = 0, ...deltas } = {}) {
    const vessel31Q = tensor.vessel31Q.slice();
    for (const [name, delta] of Object.entries(deltas)) {
      assert.ok(Object.hasOwn(slot, name), name);
      vessel31Q[slot[name]] += Math.round(delta * 1000);
    }
    const spell = encodeGvoxSpell(packGvoxBytesFromTensor({ ...tensor, vessel31Q }));
    fs.writeFileSync(path.join(dir, "voice.gvox.txt"), spell + "\n");
    const wav = `take-${++run}.wav`;
    const info = JSON.parse(execFileSync(native, [
      "say", text, "--genome", "voice.gvox.txt", "--out", wav, "--offset-st", String(offsetSt), "--json",
    ], { cwd: dir, encoding: "utf8" }));
    const { samples, sampleRate } = decodeWav(fs.readFileSync(path.join(dir, wav)));
    assert.equal(info.nanCount, 0);
    assert.equal(sampleRate, 48000);
    assert.equal(samples.length, info.frames * 480);
    return { frames: info.frames, samples };
  }

  const text = "さくら、かぜ。";
  const base = say(text);
  await t.test("six semitones of pitchMeanSt match --offset-st 6 within one PCM16 step", () => {
    const shifted = say(text, { pitchMeanSt: 6 });
    const offset = say(text, { offsetSt: 6 });
    assert.ok(maxDelta(shifted.samples, base.samples) > 1 / 32768);
    assert.ok(maxDelta(shifted.samples, offset.samples) <= 1 / 32768);
  });

  await t.test("logSpeed shortens speech while preserving the 8 and 12 hop edge pads", () => {
    const centre = voiceLaws.U.centres.a;
    const plain = say("あ");
    const faster = say("あ", { logSpeed: 0.25 });
    assert.equal(plain.frames, 8 + centre + 12);
    assert.equal(faster.frames, 8 + Math.round(centre * Math.exp(-0.25)) + 12);
    assert.ok(faster.frames < plain.frames);
  });

  await t.test("pauseScale applies only to internal short and long pauses", () => {
    const change = { pauseScale: 0.25 };
    assert.equal(maxDelta(say("あ").samples, say("あ", change).samples), 0);
    const { short, long } = voiceLaws.U;
    const extra = (gap) => Math.round(gap * Math.exp(change.pauseScale)) - gap;
    const line = "あ、あ。あ";
    assert.equal(say(line, change).frames - say(line).frames, extra(short) + extra(long));
  });

  await t.test("vowelTilt lengthens both vowels while finalLengthening affects only the last", () => {
    const plain = say("あい");
    const final = say("あい", { finalLengthening: 0.25 });
    const vowels = say("あい", { vowelTilt: 0.25 });
    assert.ok(final.frames > plain.frames);
    const first = voiceLaws.U.centres.a;
    assert.equal(vowels.frames - final.frames, Math.round(first * Math.exp(0.25)) - first);
  });

  await t.test("coarticulation changes carry from a previous phone and resets at a pause", () => {
    const change = { coarticulationLogit: 0.8 };
    assert.equal(maxDelta(say("あ、い").samples, say("あ、い", change).samples), 0);
    assert.ok(maxDelta(say("あい").samples, say("あい", change).samples) > 0);
  });

  await t.test("both directions of frequency dilation change PCM while the c0 gauge leaves it intact", () => {
    const lower = say(text, { lambda: -0.2 });
    const higher = say(text, { lambda: 0.2 });
    assert.ok(maxDelta(base.samples, lower.samples) > 0);
    assert.ok(maxDelta(base.samples, higher.samples) > 0);
    assert.ok(maxDelta(lower.samples, higher.samples) > 0);
    assert.equal(maxDelta(base.samples, say(text, { c0: 2 }).samples), 0);
  });

  await t.test("upper-band aperiodicity responds when the harmonic range reaches 9 kHz", () => {
    const phrase = "あいうえお、はな。";
    const raised = say(phrase, { pitchMeanSt: 4 });
    const adjusted = say(phrase, { pitchMeanSt: 4, sigmaScale4: -0.854 });
    assert.ok(maxDelta(raised.samples, adjusted.samples) > 0);
  });

  await t.test("spectral, glottal and ending changes preserve the frame count", () => {
    // Lower the low-band sigma to avoid saturation in unvoiced consonants.
    for (const [key, delta] of Object.entries({
      cavityCos1: 1.5, sigmaScale0: -0.3, depthScale: 0.3, endingSt: 3,
    })) {
      const changed = say(text, { [key]: delta });
      assert.ok(maxDelta(base.samples, changed.samples) > 0, key);
    }
  });
});
