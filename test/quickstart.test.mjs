import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

import {
  DEFAULT_SENTENCE,
  fitLocalVoice,
  listBuiltinVoices,
  speakGenesis,
} from "../concepts/genesis/quickstart/index.mjs";
import { encodeWav } from "../src/wav.mjs";

test("1. Instant zero-setup Genesis speaks cleanly with MIMI SOLO=0 and COHERENT link", () => {
  const res = speakGenesis(DEFAULT_SENTENCE);
  assert.ok(res.wav.length > 48000);
  assert.equal(res.lawBookAudit.ok, true);
  assert.ok(res.lawBookAudit.byteLength < 4096);
  assert.equal(res.vesselAudit.ok, true);
  assert.ok(res.vesselAudit.byteLength < 2048);
  assert.equal(res.metrics.mimiSolo, 0);
  assert.equal(res.metrics.crossBandLink.status, "COHERENT");
  assert.ok(res.trace.some((t) => t.fired.length > 0));
});

test("2. LawBook rules causally drive pitch arch, question rise, and ablation", () => {
  const withLaws = speakGenesis("あきなのこえ、きこえる？", { laws: "default" });
  const emptyLaws = speakGenesis("あきなのこえ、きこえる？", { laws: "empty" });
  assert.ok(withLaws.trace.some((t) => t.fired.some((f) => f.id === "law_02_question_rise")));
  assert.ok(emptyLaws.trace.every((t) => t.fired.length === 0));
  assert.ok(withLaws.trace.at(-1).dSt > 2.5);
  assert.equal(emptyLaws.trace.at(-1).dSt, 0);
  assert.notDeepEqual(
    withLaws.trace.map((t) => t.hops),
    emptyLaws.trace.map((t) => t.hops),
  );
});

test("3. Vessel geodesic blend and dual FS01/DM02 renderers work offline", () => {
  assert.ok(listBuiltinVoices().length >= 6);
  const blended = speakGenesis("こんにちは、じぇねしすです。", {
    voice: "hidamari:0.6+yorukaze:0.4",
    renderer: "fs01",
  });
  const dm02 = speakGenesis("こんにちは、じぇねしすです。", {
    voice: "akina_mc",
    renderer: "dm02",
  });
  assert.ok(blended.wav.length > 24000);
  assert.ok(dm02.wav.length > 24000);
});

test("4. Local WAV fit extracts privacy-audited VesselOp and LawBook with zero HuBERT/PyWORLD", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "genesis-standalone-fit-"));
  try {
    const src = speakGenesis("さくらがさく、かぜがふく。", { voice: "suzume_bright" });
    const wavPath = path.join(tmpDir, "sample.wav");
    fs.writeFileSync(wavPath, encodeWav(src.wav, src.sampleRate));
    const fitted = await fitLocalVoice(wavPath, { kana: "さくらがさく、かぜがふく。", name: "roundtrip", rounds: 2 });
    assert.equal(fitted.vesselAudit.ok, true);
    assert.equal(fitted.lawBookAudit.ok, true);
    const replay = speakGenesis("こんにちは", { vessel: fitted.vessel, lawBook: fitted.lawBook });
    assert.ok(replay.wav.length > 12000);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("5. CLI genesis.mjs say --no-play executes cleanly in isolation", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "genesis-standalone-cli-"));
  try {
    const outWav = path.join(tmpDir, "out.wav");
    const out = execFileSync(
      process.execPath,
      [path.resolve("genesis.mjs"), "say", "--no-play", "--json", "--out", outWav],
      { encoding: "utf8" },
    );
    const info = JSON.parse(out);
    assert.equal(info.mimiSolo, 0);
    assert.equal(info.crossBandLink.status, "COHERENT");
    assert.ok(fs.statSync(outWav).size > 44000);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
