/**
 * Package the offline Genesis CLI and studio from the same files used in
 * development. Keep local recordings, dictionaries and evaluation data out.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");

export const STANDALONE_FILES = Object.freeze([
  "LICENSE",
  "README.md",
  ".gitignore",
  "genesis.mjs",
  "quickstart.py",
  "test/quickstart.test.mjs",
  "test/standalone.test.mjs",
  "web/index.html",
  "tools/build-studio.mjs",
  // Optional Japanese MIMI importer. Never copy local data or caches.
  "mimi/ASR.md",
  "mimi/README.md",
  "mimi/bridge.mjs",
  "mimi/check.mjs",
  "mimi/fit.mjs",
  "mimi/fit.py",
  "mimi/recognize.py",
  "mimi/mimi_phones/LICENSE",
  "mimi/mimi_phones/__init__.py",
  "mimi/mimi_phones/acoustics.py",
  "mimi/mimi_phones/audit_rules.py",
  "mimi/mimi_phones/bank.py",
  "mimi/mimi_phones/dsp.py",
  "mimi/mimi_phones/kana.py",
  "mimi/mimi_phones/recognition.py",
  "mimi/mimi_phones/search.py",
  "mimi/references.mjs",
  // English spelling, prosody and articulation
  "concepts/genesis/english/speak.mjs",
  "concepts/genesis/english/instrument.mjs",
  "concepts/genesis/english/delivery.mjs",
  "concepts/genesis/english/phrasing.mjs",
  "concepts/genesis/english/prosody.mjs",
  "concepts/genesis/english/settings.mjs",
  "concepts/genesis/english/words.mjs",
  "concepts/genesis/english/lexicon.mjs",
  "concepts/genesis/english/g2p.mjs",
  "concepts/genesis/english/README.md",
  // Leaf DSP, codec & anti-Goodhart ear meters
  "src/wav.mjs",
  "src/mimi_audit.mjs",
  "src/cross_band_link.mjs",
  // FS01/132 + Sparkless codecs
  "neon/fs01/fs01_codec.mjs",
  "neon/fs01/sparkless.mjs",
  // AKINA NEON shared kana resolver / algebra modules required by operators
  "concepts/akina/neon/algebra.mjs",
  "concepts/akina/neon/audio.mjs",
  "concepts/akina/neon/codec.mjs",
  "concepts/akina/neon/clock.mjs",
  "concepts/akina/neon/direction.mjs",
  "concepts/akina/neon/mind.mjs",
  "concepts/akina/neon/resolver.mjs",
  "concepts/akina/neon/score.mjs",
  // On-air Sparkless/FS01 runtime
  "concepts/genesis/on_air/render.cjs",
  "concepts/genesis/on_air/sieve.cjs",
  "concepts/genesis/on_air/sparkless.cjs",
  "concepts/genesis/algebra/desk-engine.mjs",
  // Vocal Operator Algebra, VesselOp Lie group & g_vessel tangent flows
  "concepts/genesis/operators/algebra.mjs",
  "concepts/genesis/operators/utterance.mjs",
  "concepts/genesis/operators/projections.mjs",
  "concepts/genesis/operators/inverse.mjs",
  "concepts/genesis/operators/vessel.mjs",
  "concepts/genesis/operators/vessel_flow.mjs",
  "concepts/genesis/operators/cli.mjs",
  "concepts/genesis/operators/index.mjs",
  // Generalized Law-Discovery, Algebra Forge & Anti-Goodhart Engine
  "concepts/genesis/discovery/expr.mjs",
  "concepts/genesis/discovery/core.mjs",
  "concepts/genesis/discovery/algebra_forge.mjs",
  "concepts/genesis/discovery/proposers.mjs",
  "concepts/genesis/discovery/vocal_domain.mjs",
  "concepts/genesis/discovery/dynamics_domain.mjs",
  "concepts/genesis/discovery/bytecode.mjs",
  "concepts/genesis/discovery/cli.mjs",
  "concepts/genesis/discovery/index.mjs",
  // Quickstart unified package (Two-Tier: 524s pure-JS FS01 + Sparkless, 2.9KB QR GVOX DNA, Blood v0.0.23)
  "concepts/genesis/quickstart/phonology.mjs",
  "concepts/genesis/quickstart/fs01_vocalizer.mjs",
  "concepts/genesis/quickstart/voicelaws_fit.mjs",
  "concepts/genesis/quickstart/gvox.mjs",
  "concepts/genesis/quickstart/blood_bridge.mjs",
  "concepts/genesis/quickstart/reading.mjs",
  "concepts/genesis/quickstart/engine.mjs",
  "concepts/genesis/quickstart/speech.mjs",
  "concepts/genesis/quickstart/voices.mjs",
  "concepts/genesis/quickstart/pack.mjs",
  "concepts/genesis/quickstart/cli.mjs",
  "concepts/genesis/quickstart/index.mjs",
  "concepts/genesis/quickstart/README.md",
  "concepts/genesis/quickstart/presets/orphan.voicelaws.json",
  "concepts/genesis/quickstart/presets/orphan.gvox.txt",
  "concepts/genesis/quickstart/presets/orphan.vessel.json",
  "concepts/genesis/quickstart/presets/default.lawbook.json",
  "concepts/genesis/quickstart/presets/hidamari.vessel.json",
  "concepts/genesis/quickstart/web/index.html",
  "concepts/genesis/quickstart/web/studio.mjs",
  // Optional native Blood v0.0.23 engine & exhaustive formal model checker
  "concepts/genesis/quickstart/blood/package.blood",
  "concepts/genesis/quickstart/blood/blood-lint.json",
  "concepts/genesis/quickstart/blood/README.md",
  "concepts/genesis/quickstart/blood/src/math_dsp.blood",
  "concepts/genesis/quickstart/blood/src/sparkless.blood",
  "concepts/genesis/quickstart/blood/src/gvox.blood",
  "concepts/genesis/quickstart/blood/src/japanese.blood",
  "concepts/genesis/quickstart/blood/src/bytecode_forge.blood",
  "concepts/genesis/quickstart/blood/src/vocal_forge.blood",
  "concepts/genesis/quickstart/blood/src/inverse.blood",
  "concepts/genesis/quickstart/blood/src/formal_verify.blood",
  "concepts/genesis/quickstart/blood/src/main.blood",
  "concepts/genesis/quickstart/blood/src/bgenesis_tests.blood",
]);

export function packStandaloneGenesis(targetDir) {
  const outRoot = path.resolve(targetDir);
  if (fs.existsSync(outRoot) &&
      (!fs.lstatSync(outRoot).isDirectory() || fs.readdirSync(outRoot).length)) {
    throw new Error(`Pack requires a new or empty directory: ${outRoot}`);
  }

  // Validate the complete source list before creating any output.
  for (const rel of STANDALONE_FILES) {
    const src = path.join(REPO_ROOT, rel);
    if (!fs.lstatSync(src, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Missing required source file for standalone pack: ${rel}`);
    }
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  pkg.scripts.test = "node --test test/quickstart.test.mjs test/standalone.test.mjs";

  const files = [];
  function copy(source, relativePath) {
    const dest = path.join(outRoot, relativePath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(REPO_ROOT, source), dest, fs.constants.COPYFILE_EXCL);
    files.push(relativePath);
  }
  const presetDir = "concepts/genesis/quickstart/presets/";
  for (const rel of STANDALONE_FILES) {
    copy(rel, rel);
    if (rel.startsWith(presetDir)) copy(rel, "presets/" + rel.slice(presetDir.length));
  }
  for (const entry of ["genesis.mjs", "quickstart.py"]) {
    fs.chmodSync(path.join(outRoot, entry), 0o755);
  }
  fs.writeFileSync(path.join(outRoot, "package.json"), JSON.stringify(pkg, null, 2) + "\n", { flag: "wx" });
  files.push("package.json");
  return { ok: true, targetDir: outRoot, copiedCount: files.length, files };
}
