import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { vocabulary } from "../concepts/genesis/english/lexicon.mjs";
import { parseCMU, readEnglish } from "../concepts/genesis/english/words.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const cli = (args, cwd = root) => JSON.parse(execFileSync(process.execPath, ["genesis.mjs", "g2p", ...args],
  { cwd, encoding: "utf8" }));
const read = (text, opts) => readEnglish(text, opts).map(w => w.phones.join(" "));
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), "genesis-g2p-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("The CLI preserves phone stress, punctuation and visible provenance without rendering", () => {
  const text = "We record a record. The apple, TTS, 15! She's running.";
  const rows = cli(["--trace", "--", text]);
  assert.deepEqual(rows, readEnglish(text, { trace: true }));
  assert.deepEqual(rows.map(w => w.source),
    ["lexicon", "context", "lexicon", "context", "context", "guess", "letters", "number", "morphology", "guess"]);
  assert.deepEqual(rows.map(w => w.after), ["", "", "", ".", "", ",", ",", "!", "", "."]);
  assert.deepEqual(rows[4].phones, ["DH", "IY0"]);
  assert.deepEqual(rows[9].steps.at(-1), { rule: "inflection", stem: "run", ending: "ing", last: "N", tail: ["IH0", "NG"] });
  const plain = cli(["--", text]);
  assert.deepEqual(plain, rows.map(({ steps, ...row }) => row));
});

test("The independent list is unique and every entry still reads in strict mode", () => {
  const entries = parseCMU(vocabulary);
  assert.equal(entries.size, 233);
  assert.equal(entries.size, vocabulary.trim().split("\n").length);
  for (const [key, phones] of entries) {
    const [w] = readEnglish(key, { strict: true });
    assert.equal(w.source, "lexicon", key);
    assert.deepEqual(w.phones, phones, key);
    assert.ok(phones.some(p => /[012]$/.test(p)), key);
  }
});

test("Number names, contractions, punctuation and local heteronym cues", () => {
  const strict = { strict: true };
  const [w] = readEnglish("-1,042.07?", strict);
  assert.equal(w.after, "?");
  assert.deepEqual(w.phones, readEnglish("minus one thousand forty two point zero seven", strict).flatMap(r => r.phones));
  assert.deepEqual(read("007"), ["Z IH1 R OW0 Z IH1 R OW0 S EH1 V AH0 N"]);
  assert.deepEqual(read("I’m we’ve don’t", strict), ["AY1 M", "W IY1 V", "D OW1 N T"]);
  assert.deepEqual(read("I record a record", strict), ["AY1", "R IH0 K AO1 R D", "AH0", "R EH1 K ER0 D"]);
  assert.deepEqual(read("live here. A live show").filter((_,i) => i === 0 || i === 3), ["L IH1 V", "L AY1 V"]);
  assert.deepEqual(read("read yesterday. read. yesterday").filter((_,i) => i % 2 === 0), ["R EH1 D", "R IY1 D"]);
  assert.equal(readEnglish("go\n\nnow")[0].after, "\n");
  assert.deepEqual(readEnglish(" ... "), []);
});

test("Productive endings use the final phone and do not invent article stems", () => {
  assert.deepEqual(read("bakes trains glasses"), ["B EY1 K S", "T R EY1 N Z", "G L AE1 S IH0 Z"]);
  assert.deepEqual(read("stopped played needed"), ["S T AA1 P T", "P L EY1 D", "N IY1 D IH0 D"]);
  assert.deepEqual(read("writing carried smiles"), ["R AY1 T IH0 NG", "K AE1 R IY0 D", "S M AY1 L Z"]);
  assert.deepEqual(read("used using voices", { strict: true }), ["Y UW1 Z D", "Y UW1 Z IH0 NG", "V OY1 S IH0 Z"]);
  assert.deepEqual(read("thing need hiss"), ["TH IH1 NG", "N IY1 D", "HH IH1 S"]);
  for (const w of ["thing", "as", "shleep"])
    assert.throws(() => readEnglish(w, { strict: true }), /Unknown English word/);
});

test("A supplied dictionary is local to one invocation, editable and separate from built-in data", t => {
  const dir = temp(t), file = join(dir, "user.txt");
  const text = ";;; test\nSHIP SH IY1 P # deliberate change\nship(2) SH IH1 P\nread R AY1 D\n";
  writeFileSync(file, text);
  const [ship, ships] = cli(["--dictionary", file, "--strict", "--trace", "ship ships"]);
  assert.equal(ship.source, "cmu");
  assert.deepEqual(ship.phones, ["SH", "IY1", "P"]);
  assert.equal(ships.steps[0].source, "cmu");
  assert.deepEqual(ships.phones, ["SH", "IY1", "P", "S"]);
  const dictionary = parseCMU(text);
  assert.equal(dictionary.size, 2);
  assert.deepEqual(read("read", { dictionary }), ["R IY1 D"]);
  assert.deepEqual(read("read", { dictionary, edited: new Set(["read"]) }), ["R AY1 D"]);
  readEnglish("ship", { dictionary })[0].phones.pop();
  assert.equal(dictionary.get("ship").length, 3);
  assert.deepEqual(read("ship"), ["SH IH1 P"]);
  assert.deepEqual(cli(["ship"])[0].phones, ["SH", "IH1", "P"]);
  assert.throws(() => parseCMU("thing TH IH NG"), /line 1/);
  assert.throws(() => readEnglish("ship", { dictionary: new Map([["ship", ["SH", "X"]]]) }), /Invalid/);
});

test("Malformed CLI input is rejected without emitting partial JSON", () => {
  for (const args of [["--strict", "one shleep"], ["--unknown"], [], ["hello 世界"], ["10%"]]) {
    const r = spawnSync(process.execPath, ["genesis.mjs", "g2p", ...args], { cwd: root, encoding: "utf8" });
    assert.equal(r.status, 1, args.join(" "));
    assert.equal(r.stdout, "");
    assert.ok(r.stderr.trim());
  }
});

test("Glide, final consonant versus syllabic l, and switchable reduction", () => {
  assert.deepEqual(read("musician cube tube"), ["M Y UW0 Z IH1 SH AH0 N", "K Y UW1 B", "T UW1 B"]);
  assert.deepEqual(read("whale apple"), ["W EY1 L", "AE1 P AH0 L"]);
  const [on] = cli(["--trace", "planet"]);
  const [off] = cli(["--trace", "--no-reduction", "planet"]);
  assert.equal(on.phones.join(" "), "P L AE1 N AH0 T");
  assert.equal(off.phones.join(" "), "P L AE1 N EH0 T");
  assert.deepEqual(on.steps.filter(s => s.rule === "reduce"), [{ rule: "reduce", from: "EH", to: "AH", offset: 4 }]);
  assert.ok(!off.steps.some(s => s.rule === "reduce"));
});

test("Pack includes the English reader and speech modules without evaluation data", t => {
  const dir = temp(t);
  execFileSync(process.execPath, ["genesis.mjs", "pack", dir], { cwd: root });
  const text = "I watched the little clock!";
  assert.deepEqual(cli([text], dir), cli([text]));
  for (const name of ["LICENSE", "README.md", "web/index.html", "test/quickstart.test.mjs",
    "test/standalone.test.mjs", "concepts/genesis/english/lexicon.mjs", "concepts/genesis/english/words.mjs"])
    assert.deepEqual(readFileSync(join(dir, name)), readFileSync(join(root, name)));
  assert.deepEqual(readdirSync(join(dir, "concepts/genesis/english")).sort(),
    ["README.md", "delivery.mjs", "g2p.mjs", "instrument.mjs", "lexicon.mjs", "phrasing.mjs",
      "prosody.mjs", "settings.mjs", "speak.mjs", "words.mjs"]);
  assert.deepEqual(readdirSync(join(dir, "test")).sort(), ["quickstart.test.mjs", "standalone.test.mjs"]);
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  assert.equal(pkg.scripts.test, "node --test test/quickstart.test.mjs test/standalone.test.mjs");
  const retry = spawnSync(process.execPath, ["genesis.mjs", "pack", dir], { cwd: root, encoding: "utf8" });
  assert.equal(retry.status, 1);
  assert.match(retry.stderr, /empty directory/);
});

test("Frozen diagnostics run through the CLI. All mismatches remain visible.", t => {
  const seen = new Set();
  for (const [name, size, guesses, hash] of [
    ["dev", 50, 50, "c1fd5153df6f7283cd72959e4c397b587f58b5d62c1d6e8472deb06cb82a74f5"],
    ["transfer", 40, 33, "b1b6d205e3b6e717c4406b7ec8c0fb31872823b3015696b5747b5010ce29b4d7"],
    ["check", 48, 48, "9fcadedba4fd7cc0cf1e8ae64be6b71ceec69e1039d06ee5708aa269bfb1fc8a"],
  ]) {
    const input = readFileSync(join(root, "test/fixtures/english-g2p-" + name + ".txt"), "utf8");
    assert.equal(createHash("sha256").update(input).digest("hex"), hash);
    const rows = input.trim().split("\n").map(s => s.split(" "));
    assert.equal(rows.length, size);
    const text = rows.map(([word]) => word).join(". ");
    const normal = cli([text]), control = cli(["--no-reduction", text]);
    assert.equal(normal.length, size);
    assert.equal(normal.filter(w => w.source === "guess").length, guesses);
    let exact = 0, without = 0, ruleOnly = 0;
    for (const [i, [word, ...phones]] of rows.entries()) {
      assert.ok(!seen.has(word), word);
      seen.add(word);
      assert.equal(normal[i].word, word);
      assert.deepEqual(normal[i].phones, readEnglish(word)[0].phones);
      const expected = phones.join(" "), actual = normal[i].phones.join(" ");
      if (actual === expected) {
        exact++;
        if (normal[i].source === "guess") ruleOnly++;
      } else t.diagnostic(word + " -> " + actual + " | target " + expected);
      if (control[i].phones.join(" ") === expected) without++;
    }
    t.diagnostic(name + " exact " + exact + "/" + size + ", rules " + ruleOnly + "/" + guesses +
      ", reduction off " + without + "/" + size);
  }
});
