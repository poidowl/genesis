import assert from "node:assert/strict";
import test from "node:test";

import { GBC_CONST_SCALE } from "../concepts/genesis/discovery/bytecode.mjs";
import {
  GBC_OP,
  compileSimpleRuleToGbc,
  createDiscoveryDomain,
  createGbcProgram,
  createGbcVmState,
  decompileGbcRule,
  decompileGbcToLawBook,
  deserializeGbcProgram,
  execGbcStep,
  loadDefaultLawBook,
  packInsn,
  serializeGbcProgram,
} from "../concepts/genesis/quickstart/index.mjs";

const domain = createDiscoveryDomain("vocal_operators");
const features = domain.features.map((f) => f.name);
const rise = loadDefaultLawBook().rules.find((r) => r.id === "law_02_question_rise");

test("question rise fires only on the final nucleus of a question, including after GBC serialization", () => {
  const compiled = compileSimpleRuleToGbc(rise, features);
  const restored = deserializeGbcProgram(serializeGbcProgram(compiled), features);
  for (const prog of [compiled, restored]) {
    const vm = createGbcVmState();
    const [readable] = decompileGbcToLawBook(domain.name, [prog]).rules;
    assert.equal(readable.when, rise.when);
    for (const isPhraseFinal of [0, 1]) {
      for (const isQuestion of [0, 1]) {
        const ctx = { isPhraseFinal, isQuestion };
        const expected = rise.applyAt(domain, ctx);
        const value = execGbcStep(prog, features.map((name) => ctx[name] ?? 0), vm);
        assert.equal(value, Math.round(expected.value * GBC_CONST_SCALE) / GBC_CONST_SCALE);
        const replay = readable.applyAt(domain, ctx);
        assert.equal(replay.fired, expected.fired);
        assert.equal(replay.value, value);
      }
    }
  }
});

test("unsupported or unknown guards cannot turn into unconditional GBC rules", () => {
  for (const when of [
    "false",
    "isQuestion >= 0",
    "isQuestion > 0 || isPhraseFinal > 0",
    "unknown > 0",
    "isQuestion > 0 && unknown > 0",
    "isQuestion > 0 &&",
  ]) {
    assert.throws(() => compileSimpleRuleToGbc({ ...rise, when }, features), /Unsupported guard/);
  }
  const tooMany = Array.from({ length: 17 }, (_, i) => `f${i}`);
  assert.throws(() => compileSimpleRuleToGbc({ ...rise, when: "f16 > 0" }, tooMany), /Unsupported guard/);
});

test("a gate followed by arithmetic stays inside the expression", () => {
  const prog = createGbcProgram({
    generator: "pitch_st",
    featureNames: ["isQuestion", "tail"],
    insns: [
      packInsn(GBC_OP.MOV, 24, 1),
      packInsn(GBC_OP.POS_GATE, 24, 0, 24),
      packInsn(GBC_OP.ADD, 24, 24, 1),
    ],
  });
  assert.equal(decompileGbcRule(prog).when, "true");
  const [readable] = decompileGbcToLawBook(domain.name, [prog]).rules;
  assert.equal(readable.applyAt(domain, { isQuestion: 0, tail: 1 }).value, 1);
});
