import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { decodeWav } from "../src/wav.mjs";
import { render } from "./bridge.mjs";
import { speakGenesis } from "../concepts/genesis/quickstart/engine.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genesis-"));
const here = fileURLToPath(new URL(".", import.meta.url));

function edits(ref, hyp) {
  let row = Array.from({ length: hyp.length + 1 }, (_, j) => j);
  for (const expected of ref) {
    const next = [row[0] + 1];
    hyp.forEach((actual, j) => next.push(Math.min(
      row[j] + Number(expected !== actual), row[j + 1] + 1, next[j] + 1
    )));
    row = next;
  }
  return row[hyp.length];
}

function checkLocalReferences() {
  const inputs = path.join(tmp, "inputs"), refs = path.join(tmp, "refs");
  fs.mkdirSync(inputs);
  fs.mkdirSync(refs);
  const manifest = path.join(refs, "files.jsonl");
  const samples = ["あしたのかぜ", "あっか、あった、あっぱ"].map((text, i) => ({
    recording_id: String(i), source_recording_id: String(i), speaker_id: "example",
    sentence_id: i, wav_path: i + ".wav", label_source: "synthetic",
    phones: render(text, path.join(refs, i + ".wav"), "orphan")
  }));
  const save = () => fs.writeFileSync(manifest, samples.map(s => JSON.stringify(s)).join("\n"));
  save();
  const target = path.join(inputs, "one.wav");
  render("かた", target, "orphan");
  const run = dest => spawnSync("python3", [path.join(here, "fit.py"), inputs, path.join(tmp, dest),
    "--references", manifest, "--analyze-only"], { encoding: "utf8", cwd: inputs });
  const good = run("analysis");
  assert.equal(good.status, 0, good.stderr);
  const raw = fs.readFileSync(path.join(tmp, "analysis/evidence.json"), "utf8");
  assert.ok(JSON.parse(raw)[0].segments.some(s => s.symbol === "a"));
  assert.ok(!raw.includes(tmp));
  assert.ok(!fs.existsSync(path.join(tmp, "analysis/local.voicelaws.json")));
  fs.copyFileSync(path.join(refs, "0.wav"), target);
  const copy = run("copy");
  assert.equal(copy.status, 2);
  assert.match(copy.stderr, /Train\/eval contamination/);
  samples[0].phones[0].end_sample = 0;
  save();
  const bad = run("invalid");
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /Invalid phone sample span/);
}

try {
  const original = ["あおいそら", "さくらがさく", "あめがふる", "そらがあかい", "あさのひかり", "あかいかさ"];
  const contrasts = ["あたた", "あたった", "さか", "さっか", "きて", "きって", "いか", "いっか", "かこ", "かっこ"];
  const texts = [...original, ...contrasts, "あっぱ", "あっさ", "あっちゃ", "あっしゃ",
    "あ、た", "あ、か", "あ、ぱ", "あ、さ", "あ、ちゃ", "あ、しゃ"];
  const truth = texts.map((text, i) => render(text, path.join(tmp, String(i).padStart(3, "0") + ".wav"),
    "orphan+hidamari_quickstart"));
  fs.writeFileSync(path.join(tmp, "000.txt"), "ignored");
  fs.writeFileSync(path.join(tmp, "broken.wav"), "invalid");
  const out = path.join(tmp, "private");
  const start = performance.now();
  execFileSync("python3", [path.join(here, "fit.py"), tmp, out], { stdio: "inherit" });
  const fitSeconds = (performance.now() - start) / 1000;
  const report = JSON.parse(fs.readFileSync(path.join(out, "evidence.json")));
  assert.ok(report.pop().skipped);
  assert.equal(report.length, texts.length);
  let closures = 0, contrastEdits = 0, contrastPhones = 0;
  let correct = 0, wrong = 0, held = 0;
  const errors = [];
  for (const { index, segments } of report) {
    const ref = truth[index].map(p => p.symbol).filter(s => s !== "_");
    const hyp = segments.map(s => s.symbol).filter(Boolean);
    if (contrasts.includes(texts[index])) {
      contrastEdits += edits(ref, hyp);
      contrastPhones += ref.length;
    }
    for (const [i, s] of segments.entries()) {
      assert.ok(s.hi > s.lo && (!i || s.lo === segments[i - 1].hi));
      if (!s.closure) continue;
      assert.ok(s.closure.closure_cost <= s.closure.closure_limit);
      assert.ok(s.closure.release_cost <= s.closure.release_limit);
      assert.equal(s.closure.accepted_release, segments[i + 1].symbol);
    }
    const expected = truth[index].filter(p => p.symbol === "cl");
    const found = segments.filter(s => s.symbol === "cl");
    assert.equal(found.length, expected.length, texts[index]);
    for (const p of expected) {
      const mid = (p.start_sample + p.end_sample) / 960;
      assert.ok(found.some(s => s.lo <= mid && mid < s.hi), texts[index]);
      closures++;
    }
    if (index >= original.length) continue;
    for (const { symbol, start_sample, end_sample } of truth[index]) {
      if (symbol === "_") continue;
      const mid = (start_sample + end_sample) / 960;
      const match = segments.find(s => s.lo <= mid && mid < s.hi);
      if (!match?.symbol) held++;
      else if (match.symbol !== symbol) wrong++;
      else {
        correct++;
        errors.push(Math.abs(match.lo * 10 - start_sample / 48), Math.abs(match.hi * 10 - end_sample / 48));
      }
    }
  }
  assert.ok(correct >= 45 && wrong <= 1);
  assert.ok(contrastEdits <= 2, JSON.stringify({ contrastEdits, contrastPhones }));
  const cassette = path.join(out, "local.voicelaws.json");
  const raw = fs.readFileSync(cassette, "utf8");
  assert.ok(!raw.includes(tmp));
  const voiceLaws = JSON.parse(raw);
  assert.equal(voiceLaws.meta.rawAudioBytes, 0);
  assert.equal(voiceLaws.meta.adaptedCounts.cl, closures);
  const novel = speakGenesis("なっか、なか", { voiceLaws });
  assert.deepEqual(novel.events.map(e => e.symbol), ["_", "n", "a", "cl", "k", "a", "_", "n", "a", "k", "a", "_"]);
  const { lo, hi } = novel.events[3];
  const core = novel.wav.subarray((lo + 2) * 480, (hi - 2) * 480);
  assert.ok(core.length && core.every(x => Math.abs(x) < 0.05));
  const wav = path.join(tmp, "novel.wav");
  execFileSync("node", [path.join(here, "../genesis.mjs"), "say", "ゆきのみちをあるく",
    "--voicelaws", cassette, "--out", wav, "--no-play"], { stdio: "inherit" });
  const { samples } = decodeWav(fs.readFileSync(wav));
  assert.ok(samples.every(Number.isFinite) && samples.some(x => Math.abs(x) > 0.01));
  checkLocalReferences();
  console.log({ correct, wrong, held, closures, contrastEdits, contrastPhones,
    meanMatchedEdgeMs: errors.reduce((a,b) => a+b, 0)/errors.length,
    fitSeconds, cassetteBytes: fs.statSync(cassette).size });
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
