import assert from "node:assert/strict";
import test from "node:test";
import { VesselOp } from "../concepts/genesis/operators/index.mjs";
import {
  FS01_HEADER_BYTES,
  FS01_HOP,
  FS01_ROW_BYTES,
  compileFramesToFs01_132,
  generateWithPhonology,
  loadDefaultLawBook,
  loadDefaultVessel,
  loadDefaultVoiceLaws,
  speakGenesis,
} from "../concepts/genesis/quickstart/index.mjs";

const reading = "ほしのひかり、すこしずつ、ちかづいてきたよ。";
const preset = loadDefaultLawBook();
const voice = loadDefaultVoiceLaws();

function checkTimeline({ events, trace, fs01Bytes, wav }) {
  assert.equal(events.length, trace.length + 2);
  assert.equal(events[0].lo, 0);
  assert.equal(events[0].hi, 8);
  assert.equal(events.at(-1).hi - events.at(-1).lo, 12);
  for (const [i, t] of trace.entries()) {
    const e = events[i + 1];
    assert.equal(t.eventIndex, i + 1);
    assert.equal(t.group, e.group);
    assert.equal(t.symbol, e.spelling ?? e.symbol);
    assert.equal(t.renderedSymbol, e.symbol);
    assert.equal(t.lo, events[i].hi);
    assert.equal(t.lo, e.lo);
    assert.equal(t.hi, e.hi);
    assert.equal(t.hops, e.hi - e.lo);
  }
  assert.equal(events.at(-1).lo, trace.at(-1).hi);
  const hops = events.at(-1).hi;
  assert.equal(fs01Bytes.length, FS01_HEADER_BYTES + hops * FS01_ROW_BYTES);
  assert.equal(wav.length, hops * FS01_HOP);
}

function packetSpan(result, lo, hi = result.events.at(-1).hi) {
  return Buffer.from(result.fs01Bytes.subarray(
    FS01_HEADER_BYTES + lo * FS01_ROW_BYTES,
    FS01_HEADER_BYTES + hi * FS01_ROW_BYTES,
  ));
}

test("stock output matches native UAP and duration edits retime real final nuclei", () => {
  const stock = speakGenesis(reading);
  checkTimeline(stock);
  const native = generateWithPhonology(reading, voice, { variants: true, link: Boolean(voice.P.link) });
  assert.deepEqual(stock.events, native.events);
  assert.deepEqual(stock.fs01Bytes, compileFramesToFs01_132(native.frames, stock.vessel));

  const shorter = speakGenesis(reading, { lawBook: preset.without("law_06_final_lengthen") });
  checkTimeline(shorter);
  let removed = 0;
  for (const [i, t] of shorter.trace.entries()) {
    const base = stock.trace[i].hops;
    const final = t.features.isPhraseFinal;
    assert.equal(t.hops, final ? Math.round(base * Math.exp(-0.16)) : base);
    assert.equal(t.delta.dLogDur, final ? -0.16 : 0);
    removed += base - t.hops;
  }
  assert.ok(removed > 0);
  assert.equal(stock.wav.length - shorter.wav.length, removed * FS01_HOP);
});

test("coartic_logit edits native spectral retention and PCM without changing timing", () => {
  const stock = speakGenesis(reading);
  const less = speakGenesis(reading, { lawBook: preset.without("law_08_coartic_flow") });
  checkTimeline(less);
  assert.equal(less.wav.length, stock.wav.length);
  assert.ok(less.wav.some((v, i) => v !== stock.wav[i]));
  const nucleus = less.trace.find((t) => t.features.isNucleus);
  const { eventIndex, lo, hi } = nucleus;
  const p = stock.events[eventIndex].retention[0];
  const q = less.events[eventIndex].retention[0];
  assert.ok(Math.abs(Math.log(q / (1 - q)) - Math.log(p / (1 - p)) + 0.42) < 1e-10);
  assert.equal(voice.A.memory.vow.k[0], p);
  assert.ok(!packetSpan(less, lo, hi).equals(packetSpan(stock, lo, hi)));
});

test("log_dur edits preserve release offsets, fixed pads and unselected gaps at vessel speed", () => {
  const lawBook = preset.append({
    id: "stretch", generator: "log_dur", when: "isStop > 0 || isLongPause > 0", expr: "0.69",
  });
  const text = "きって？あー、すし。";
  const stock = speakGenesis(text, { voice: "hidamari" });
  const longer = speakGenesis(text, { voice: "hidamari", lawBook });
  checkTimeline(longer);
  for (const [i, t] of longer.trace.entries()) {
    const selected = t.features.isStop || t.features.isLongPause;
    assert.equal(t.hops, stock.trace[i].hops * (selected ? 2 : 1));
    const ev = longer.events[t.eventIndex];
    if (voice.A.stops[ev.symbol]) {
      assert.equal(ev.release.offset, t.hops - voice.A.stops[ev.symbol].to);
    }
  }
});

test("frame edits stay on the selected phone across unequal holds and pauses", () => {
  const text = "あーーい、あーーい？あーーい。";
  const lawBook = preset.append({
    id: "tilt", generator: "tilt_alpha", when: "isQuestion > 0 && isPhraseFinal > 0", expr: "0.25",
  });
  const stock = speakGenesis(text);
  const tilted = speakGenesis(text, { lawBook });
  const target = tilted.trace.find((t) => t.delta.dAlpha);
  assert.equal(target.group, 1);
  assert.equal(target.symbol, "i");
  // FS01 smooths neighboring rows. The preceding long vowel must still
  // sound unchanged well past the halfway point of the question.
  assert.ok(packetSpan(stock, 0, target.lo - 3).equals(packetSpan(tilted, 0, target.lo - 3)));
  assert.ok(!packetSpan(stock, target.lo, target.hi).equals(packetSpan(tilted, target.lo, target.hi)));
  assert.ok(packetSpan(stock, target.hi).equals(packetSpan(tilted, target.hi)));
});

test("empty-prosody controls follow revoiced events and reset at phrase boundaries", () => {
  const base = preset.withRules([], { baseline: "empty_prosody" });
  const lawBook = base.append({ id: "carry", generator: "coartic_logit", when: "isNucleus > 0", expr: "1" });
  const text = "かきくけこ、うつくしく";
  const flat = speakGenesis(text, { lawBook: base });
  const controlled = speakGenesis(text, { lawBook });
  checkTimeline(controlled);
  assert.ok(controlled.metrics.revoicedMoraCount > 0);
  assert.ok(controlled.wav.some((v, i) => v !== flat.wav[i]));
  const onset = controlled.trace.find((t) => t.group === 1);
  assert.equal(onset.dCoartic, 1);
  assert.equal(onset.delta.dCoartic, 0);
  assert.equal(controlled.events[onset.eventIndex].retention, undefined);
});

test("the native utterance limit applies after duration edits", () => {
  const lawBook = preset.append({ id: "hold", generator: "log_dur", when: "isNucleus > 0", expr: "0.69" });
  assert.throws(() => speakGenesis("あ".repeat(180), { lawBook }), /30秒/);
});

function relativeVoice(changes) {
  return loadDefaultVessel().then(new VesselOp(changes));
}

test("vessel duration controls distinguish vowels, final nuclei, consonants and interior gaps", () => {
  const text = "あか、あ。い";
  const durations = (changes) => {
    const result = speakGenesis(text, { vessel: relativeVoice(changes) });
    checkTimeline(result);
    return result.trace.map((t) => t.hops);
  };
  assert.deepEqual(durations({}), [9, 7, 12, 19, 9, 30, 9]);
  assert.deepEqual(durations({ vowelTilt: 0.25 }), [12, 6, 15, 19, 12, 30, 12]);
  assert.deepEqual(durations({ finalLengthening: 0.25 }), [9, 7, 15, 19, 12, 30, 12]);
  assert.deepEqual(durations({ pauseScale: 0.25 }), [9, 7, 12, 24, 9, 39, 9]);
});

test("vessel coarticulation adds to law edits and never crosses a pause", () => {
  const vessel = relativeVoice({ coarticulationLogit: 0.42 });
  const plain = speakGenesis("あい");
  const more = speakGenesis("あい", { vessel });
  assert.ok(more.wav.some((v, i) => v !== plain.wav[i]));

  const cancelled = speakGenesis("あい", { vessel, lawBook: preset.without("law_08_coartic_flow") });
  assert.deepEqual(cancelled.fs01Bytes, plain.fs01Bytes);
  assert.deepEqual(speakGenesis("あ、い", { vessel }).fs01Bytes, speakGenesis("あ、い").fs01Bytes);
});

test("removing exhale reduces breath on final nuclei without touching other events", () => {
  const text = "あい、あい";
  const stock = speakGenesis(text);
  const dry = speakGenesis(text, { lawBook: preset.without("law_09_exhale_tail") });
  for (const [i, t] of dry.trace.entries()) {
    const changed = !packetSpan(stock, t.lo, t.hi).equals(packetSpan(dry, t.lo, t.hi));
    assert.equal(changed, Boolean(t.features.isPhraseFinal));
    if (changed) assert.equal(t.delta.breathMix, -stock.trace[i].breathMix);
  }
});
