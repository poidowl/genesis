// Also shipped with the standalone pack. Run from outside the project to
// exercise the public command and catch accidental cwd-relative imports.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { Script } from "node:vm";
import { buildStudio } from "../tools/build-studio.mjs";
import { listBuiltinVoices, packStandaloneGenesis, resolveQuickstartVessel, speakGenesis } from "../concepts/genesis/quickstart/index.mjs";
import { encodeWav } from "../src/wav.mjs";

const entry = fileURLToPath(new URL("../genesis.mjs", import.meta.url));
function sandbox(t) {
  const cwd = mkdtempSync(join(tmpdir(), "genesis speech "));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const run = (...args) => spawnSync(process.execPath, [entry, "say", "--json", ...args],
    { cwd, encoding: "utf8" });
  const say = (...args) => {
    const r = run(...args);
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  return { cwd, run, say };
}

function checkAudio(info, api) {
  const wav = readFileSync(info.saved);
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.toString("ascii", 8, 12), "WAVE");
  assert.equal(wav.readUInt32LE(24), 48000);
  assert.equal(wav.readUInt16LE(22), 1);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.length, 44 + 2 * api.wav.length);
  assert.ok(wav.equals(Buffer.from(encodeWav(api.wav, 48000))), "CLI and API WAV differ");
  assert.ok(api.wav.every(x => Number.isFinite(x) && Math.abs(x) < 1));
  assert.ok(api.wav.some(x => Math.abs(x) > 0.001));
  assert.equal(info.renderer, "fs01");
  assert.equal(Buffer.from(api.fs01Bytes.subarray(0, 4)).toString(), "FS01");
  assert.equal(info.encodedBytes, api.fs01Bytes.length);
  assert.equal(info.encodedBytes, 16 + 132 * (api.wav.length / 480));
}

test("English default phrase renders offline from known words", t => {
  const { say } = sandbox(t);
  const info = say("--lang", "en", "--strict");
  assert.equal(info.text, "Hello, world! This is Genesis.");
  assert.equal(info.vessel, "kawaii");
  assert.equal(info.style, "conversational");
  assert.deepEqual(info.estimated, []);
  checkAudio(info, speakGenesis(undefined, { lang: "en" }));
});

test("A shared voice speaks both languages and boolean flags preserve following text", t => {
  const { say } = sandbox(t);
  const voice = "mellow";
  const ja = say("--voice", voice, "--no-play", "こんにちは！");
  assert.equal(ja.lang, "ja");
  assert.equal(ja.text, "こんにちは！");
  checkAudio(ja, speakGenesis(ja.text, { voice }));
  const en = say("--lang", "en", "--trace", "--no-play", "Planet moves.", "--voice", voice,
    "--style", "reflective", "--ending", "rise", "--focus", "2");
  assert.equal(en.text, "Planet moves.");
  assert.equal(en.vessel, ja.vessel);
  assert.equal(en.vessel, voice);
  assert.ok(en.words[0].steps.some(s => s.rule === "reduce"));
  assert.ok(en.estimated.includes("planet"));
  assert.equal(en.phrases.at(-1).ending, "rise");
  assert.ok(en.trace.some(r => r.wordIndex === 1 && r.rule.startsWith("focus")));
  assert.deepEqual(en.trace.map(r => r.phone + (r.stress ?? "")), en.words.flatMap(w => w.phones));
  const options = { lang: "en", voice, ending: "rise", focus: 1 };
  const api = speakGenesis(en.text, { ...options, style: "reflective" });
  checkAudio(en, api);
  assert.notDeepEqual(api.fs01Bytes, speakGenesis(en.text, { ...options, style: "lively" }).fs01Bytes);
});

test("Optional pronunciations are scoped to one render and inputs stay intact", t => {
  const { cwd, run, say } = sandbox(t);
  const file = join(cwd, "my words.txt"), data = "SHLEEP SH L EH1 P\n";
  writeFileSync(file, data);
  const args = ["--lang", "en", "--strict", "Shleep"];
  const info = say(...args, "--dictionary", file);
  assert.equal(info.reading, "SH L EH1 P");
  assert.deepEqual(info.estimated, []);
  assert.equal(run(...args, "--dictionary", file, "--out", file).status, 1);
  assert.equal(readFileSync(file, "utf8"), data);
  const first = readFileSync(info.saved);
  assert.equal(run(...args).status, 1);
  assert.ok(first.equals(readFileSync(info.saved)));
});

test("Invalid requests fail without creating output", t => {
  const { cwd, run } = sandbox(t);
  for (const args of [["--lang", "fr"], ["--lang", "ja", "--style", "lively"],
    ["--lang", "en", "--flow", "neutral"], ["--lang", "en", "???"],
    ["--lang", "en", "--focus", "0"], ["--lang", "en", "--out"]]) {
    const r = run(...args);
    assert.equal(r.status, 1, args.join(" "));
    assert.equal(r.stdout, "");
    assert.ok(r.stderr.trim());
  }
  assert.deepEqual(readdirSync(cwd), []);
});

test("Studio is offline, syntactically valid and built from this copy of the speech core", () => {
  const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.ok(html === buildStudio(), "Run npm run studio after editing the Studio or speech sources");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.ok(!/<script[^>]*\bsrc=/i.test(html));
  const code = scripts[0][1];
  assert.doesNotMatch(code, /akina\/neon\/codec\.mjs|neon\/fs01\/fs01_codec\.mjs/);
  const digest = createHash("sha256").update(code).digest("base64");
  assert.ok(html.includes("script-src 'sha256-" + digest + "'"));
  new Script(code);
});

test("Menu names, blended voices and saved settings select the same parameters", t => {
  for (const { id, vessel } of listBuiltinVoices()) {
    assert.deepEqual(resolveQuickstartVessel(id).toJSON(), vessel);
  }
  const { cwd, say } = sandbox(t);
  const name = "hidamari:70+mellow:30";
  const preset = join(cwd, "blend.vessel.json");
  const v = resolveQuickstartVessel(name);
  writeFileSync(preset, JSON.stringify(v.toJSON()));
  const original = readFileSync(say("--lang", "en", "--voice", name, "Hello.").saved);
  const replay = readFileSync(say("--lang", "en", "--voice", preset, "Hello.").saved);
  assert.ok(original.equals(replay));
});

test("Standalone pack renders both languages without comparison codecs or duplicate presets", t => {
  const { cwd } = sandbox(t);
  const dir = join(cwd, "packed");
  const { files } = packStandaloneGenesis(dir);
  assert.deepEqual(files.filter(f => f.endsWith("orphan.voicelaws.json")), ["presets/orphan.voicelaws.json"]);
  assert.ok(!files.some(f => f === "concepts/akina/neon/codec.mjs" || f.startsWith("neon/fs01/")));
  for (const [lang, text] of [["ja", "ほんきだしていい？"], ["en", "Hello, world!"]]) {
    const run = spawnSync(process.execPath, [join(dir, "genesis.mjs"), "say", "--lang", lang,
      text, "--no-play", "--json"], { cwd, encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    checkAudio(JSON.parse(run.stdout), speakGenesis(text, { lang }));
  }
});

test("Standalone pack includes the optional Japanese MIMI importer and can fit and speak", t => {
  const { cwd } = sandbox(t);
  const dir = join(cwd, "packed");
  const pack = spawnSync(process.execPath, [entry, "pack", dir], { cwd, encoding: "utf8" });
  assert.equal(pack.status, 0, pack.stderr);
  assert.deepEqual(readdirSync(join(dir, "mimi")).sort(),
    ["README.md", "bridge.mjs", "check.mjs", "fit.mjs", "fit.py", "mimi_phones", "references.mjs"]);
  assert.deepEqual(readdirSync(join(dir, "mimi/mimi_phones")).sort(),
    ["LICENSE", "__init__.py", "audit_rules.py", "bank.py", "dsp.py", "search.py"]);
  const deps = spawnSync("python3", ["-c", "import sys, numpy, scipy; sys.exit(sys.version_info < (3, 10))"], { cwd });
  if (deps.status !== 0) return t.skip("MIMI requires python3 >= 3.10, NumPy and SciPy");
  const result = spawnSync(process.execPath, ["mimi/check.mjs"], { cwd: dir, encoding: "utf8" });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
