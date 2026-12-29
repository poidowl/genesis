import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { decodeWav } from "../src/wav.mjs";
import { render } from "./bridge.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genesis-"));
const here = fileURLToPath(new URL(".", import.meta.url));
try {
  const texts = ["あおいそら", "さくらがさく", "あめがふる", "そらがあかい", "あさのひかり", "あかいかさ"];
  const truth = texts.map((text, i) => render(text, path.join(tmp, i + ".wav"), "orphan+hidamari_quickstart"));
  fs.writeFileSync(path.join(tmp, "0.txt"), "ignored");
  fs.writeFileSync(path.join(tmp, "broken.wav"), "invalid");
  const out = path.join(tmp, "private");
  const start = performance.now();
  execFileSync("python3", [path.join(here, "fit.py"), tmp, out], { stdio: "inherit" });
  const fitSeconds = (performance.now() - start) / 1000;
  const report = JSON.parse(fs.readFileSync(path.join(out, "evidence.json")));
  assert.ok(report.pop().skipped);
  let correct = 0, wrong = 0, held = 0;
  const errors = [];
  for (const { index, segments } of report) {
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
  assert.ok(correct > wrong && correct > 0);
  const cassette = path.join(out, "local.voicelaws.json");
  const raw = fs.readFileSync(cassette, "utf8");
  assert.ok(!raw.includes(tmp));
  assert.equal(JSON.parse(raw).meta.rawAudioBytes, 0);
  const wav = path.join(tmp, "novel.wav");
  execFileSync("node", [path.join(here, "../genesis.mjs"), "say", "ゆきのみちをあるく",
    "--voicelaws", cassette, "--out", wav, "--no-play"], { stdio: "inherit" });
  const { samples } = decodeWav(fs.readFileSync(wav));
  assert.ok(samples.every(Number.isFinite) && samples.some(x => Math.abs(x) > 0.01));
  console.log({ correct, wrong, held, meanMatchedEdgeMs: errors.reduce((a,b) => a+b, 0)/errors.length,
    fitSeconds, cassetteBytes: fs.statSync(cassette).size });
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
