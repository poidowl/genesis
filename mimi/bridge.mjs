import fs from "node:fs";
import path from "node:path";
import { encodeWav } from "../src/wav.mjs";
import { speakGenesis, fitLocalVoice } from "../concepts/genesis/quickstart/engine.mjs";
import { auditVoiceLaws } from "../concepts/genesis/quickstart/voicelaws_fit.mjs";

export function render(text, file, voice) {
  const { wav, sampleRate, events } = speakGenesis(text, { voice });
  fs.writeFileSync(file, encodeWav(wav, sampleRate));
  return events.map(({ symbol, lo, hi }) => ({ symbol, start_sample: lo * 480, end_sample: hi * 480 }));
}

export async function fit(records, dir) {
  const phoneRuns = new Map();
  const contexts = new Map();
  for (const { file, runs } of records) {
    const events = runs.map(({ symbol, group, lo, hi }) => ({ symbol, group, obsLo: lo, obsHi: hi }));
    if (!events.length) continue;
    phoneRuns.set(file, events);
    for (let i = 1; i < events.length; i++) {
      const a = events[i - 1], b = events[i];
      if (a.group !== b.group) continue;
      const key = `before|${a.symbol}|${b.symbol}`;
      if (!contexts.has(key)) contexts.set(key, []);
      contexts.get(key).push(a.obsHi - a.obsLo);
    }
  }
  if (!phoneRuns.size) throw Error("No usable phones. See evidence.json.");
  const { voiceLaws, alignmentSummary } = await fitLocalVoice([...phoneRuns.keys()], { phoneRuns });
  const { U } = voiceLaws;
  const learned = {};
  for (const [key, lengths] of contexts) {
    if (lengths.length < 3) continue;
    // Shrink the log-duration residual toward the bundled contextual prior.
    const centre = U.centres[key.split("|")[1]];
    const prior = U.effects[key]?.offset ?? 0;
    const typical = lengths.sort((a, b) => a - b)[Math.floor(lengths.length / 2)];
    const residual = Math.max(-0.25, Math.min(0.25, Math.log(typical / centre)));
    const w = lengths.length / (lengths.length + 6);
    U.effects[key] = { ...U.effects[key], offset: (1 - w) * prior + w * residual };
    learned[key] = lengths.length;
  }
  const audit = auditVoiceLaws(voiceLaws);
  if (!audit.ok) throw Error(audit.errors.join(", "));
  fs.writeFileSync(path.join(dir, "local.voicelaws.json"), JSON.stringify(voiceLaws));
  console.log(JSON.stringify({ ...alignmentSummary, learned }));
}
