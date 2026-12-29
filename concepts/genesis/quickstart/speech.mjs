// One pure speech core for Node and the offline browser. Callers resolve any
// files and presets first. A language supplies the plan, then the same FS01
// compiler and Sparkless render the audio.
import { generateWithPhonology } from "./phonology.mjs";
import { normalizeQuickstartText } from "./reading.mjs";
import { planEnglishSpeech } from "../english/speak.mjs";
import { compileFramesToFs01_132, renderFs01Sparkless } from "./fs01_vocalizer.mjs";
import { evaluateMimi01 } from "../../../src/mimi_audit.mjs";
import { measureCrossBandLink1D } from "../../../src/cross_band_link.mjs";
import {
  FrameOp, REF_F0_HZ, SR, VACUUM, VesselOp, auditVesselFlowPrivacy, auditVesselPrivacy,
  composeOps, contourP1, contourP2, endingTailBasis, resolveVesselFlow, toGenesisFrame,
  vesselDistance,
} from "../operators/index.mjs";
import { LawBook, auditLawBook } from "../discovery/core.mjs";
import { createVocalLawDomain, parseKanaSegments } from "../discovery/vocal_domain.mjs";

export const ENGLISH_SENTENCE = "Hello, world! This is Genesis.";
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const round5 = (x) => Number(Number(x).toFixed(5));

const _vocalDomain = createVocalLawDomain({ mode: "ear" });

function lawBookSignature(lb) {
  return JSON.stringify(lb.rules.map((r) => [r.id, r.generator, r.when, r.expr]));
}

function buildLawFrameOp(vOp) {
  const ops = [];
  const lam = clamp(Math.exp(vOp.dLogLam), 0.72, 1.42);
  if (Math.abs(vOp.dAlpha) > 1e-9) ops.push(FrameOp.tilt(vOp.dAlpha));
  if (Math.abs(lam - 1.0) > 1e-9) ops.push(FrameOp.dilate(lam));
  if (Math.abs(vOp.dSt) > 1e-9 || Math.abs(vOp.dDb) > 1e-9) {
    ops.push(FrameOp.prosodyShift(vOp.dSt, vOp.dDb));
  }
  if (vOp.breathMix > 1e-9) ops.push(FrameOp.whisper(clamp(vOp.breathMix, 0.0, 0.9)));
  return ops.length ? composeOps(...ops) : FrameOp.identity();
}

function frameToVocalState(fr) {
  const curSt = 12.0 * Math.log2(Math.max(40.0, fr.hz) / REF_F0_HZ);
  return composeOps(
    FrameOp.setEnv129(fr.row.slice(0, 129)),
    new FrameOp({
      kSigma: [0, 0, 0, 0, 0],
      dSigma: fr.row.slice(129, 134).map((a) => clamp(a, 0.0, 1.0) ** 2),
      kBody: [0, 0, 0, 0, 0, 0],
      dBody: fr.row.slice(134, 140),
      kSt: 0,
      dSt: curSt,
      kLevel: 0,
      dLevel: fr.row[140],
      kDepth: 0,
      dDepth: 0,
    }),
  ).apply(VACUUM);
}

function applyRelativeVesselToFrames(frames, rel, basePitchSt = 7.376) {
  const out = frames.slice();
  let i = 0;
  while (i < out.length) {
    if (!out[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < out.length && out[j]) j++;
    const pLen = j - i;
    for (let t = i; t < j; t++) {
      const fr = out[t];
      const tau = (t - i + 0.5) / pLen;
      const tail = endingTailBasis(tau);
      const lowAp = 0.5 * (fr.row[129] ** 2 + fr.row[130] ** 2);
      const role = lowAp < 0.35 ? "nucleus" : "obstruent";
      const curSt = 12.0 * Math.log2(Math.max(40.0, fr.hz) / REF_F0_HZ);

      const terms = [];
      for (let idx = 0; idx < 4; idx++) {
        terms.push({
          scale: 1.0,
          weight: clamp(rel.cavityCos[idx] * 0.45, -1.2, 1.2),
          spec: { kind: "logfourier", order: idx + 1, trig: "cos" },
        });
        terms.push({
          scale: 1.0,
          weight: clamp(rel.cavitySin[idx] * 0.45, -1.2, 1.2),
          spec: { kind: "logfourier", order: idx + 1, trig: "sin" },
        });
      }

      const op = new FrameOp({
        lambda: clamp(rel.lambda, 0.72, 1.38),
        kEnv: 1.0,
        alpha: clamp(rel.dAlpha * 0.65, -0.8, 0.8),
        c0: 0.0,
        terms,
        kSigma: rel.sigmaScale.map(
          (s) => clamp(Math.pow(s, 0.55), 0.5, 1.8) * Math.exp(clamp(rel.endingBreathLogit, -0.6, 0.8) * tail),
        ),
        dSigma: [0, 0, 0, 0, 0],
        kBody: [rel.lambda, rel.lambda, rel.lambda, 1, 1, 1],
        dBody: [0, 0, 0, 0, 0, 0],
        kSt: 0,
        dSt:
          basePitchSt +
          clamp(rel.pitchRangeScale, 0.65, 1.45) * (curSt - basePitchSt) +
          rel.pitchMeanSt +
          rel.slopeSt * contourP1(tau) +
          rel.bowSt * contourP2(tau) +
          rel.endingSt * tail,
        kLevel: 1.0,
        dLevel:
          rel.levelShiftDb +
          clamp(rel.endingFeatherDb * 0.35, -3.5, 1.5) * tail +
          (role === "obstruent" ? clamp(rel.releaseGainDb * 0.35, -2.5, 1.5) : 0.0),
        kDepth: clamp(rel.depthScale, 0.5, 1.5),
        dDepth: 0.0,
      });

      out[t] = toGenesisFrame(op.apply(frameToVocalState(fr)));
    }
    i = j;
  }
  return out;
}

const STATIC_PROBE_FEATURES = Object.freeze({
  tau: 0.5,
  arch: 0,
  tail: 0,
  head: 0,
  isNucleus: 0,
  isObstruent: 0,
  isStop: 0,
  isFricative: 0,
  isNasal: 0,
  isPause: 0,
  isLongPause: 0,
  isPhraseFinal: 0,
  isQuestion: 0,
  devoiceCtx: 0,
  highVowel: 0,
});

function applyCustomLawDeltasToFrames(
  frames,
  defaultLaws,
  customLaws,
  lawPlanItems,
  { stripStaticSpeakerShifts = false } = {},
) {
  // When activeVoiceLaws/vessel already carry speaker register & VTL, prevent raw
  // metronome-relative observation laws (`when: "true"` static pitch_st / vtl_log_scale)
  // from double-shifting the speaker's F0 octave or vocal tract length.
  const baseStatic = stripStaticSpeakerShifts
    ? defaultLaws.operatorAt(_vocalDomain, STATIC_PROBE_FEATURES).op
    : null;
  const custStatic = stripStaticSpeakerShifts
    ? customLaws.operatorAt(_vocalDomain, STATIC_PROBE_FEATURES).op
    : null;
  const staticPitchOffset = stripStaticSpeakerShifts ? custStatic.dSt - baseStatic.dSt : 0.0;
  const staticVtlOffset = stripStaticSpeakerShifts ? custStatic.dLogLam - baseStatic.dLogLam : 0.0;

  // Group active phrase spans in generated frames
  const spans = [];
  let i = 0;
  while (i < frames.length) {
    if (!frames[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < frames.length && frames[j]) j++;
    spans.push([i, j]);
    i = j;
  }
  const phrases = lawPlanItems.filter((it) => it.kind === "phrase");
  const out = frames.slice();

  for (let pIdx = 0; pIdx < Math.min(spans.length, phrases.length); pIdx++) {
    const [lo, hi] = spans[pIdx];
    const segs = phrases[pIdx].segments;
    if (!segs.length || hi <= lo) continue;

    const deltas = segs.map((seg) => {
      const a = defaultLaws.operatorAt(_vocalDomain, seg.features).op;
      const b = customLaws.operatorAt(_vocalDomain, seg.features).op;
      return {
        dSt: b.dSt - a.dSt - staticPitchOffset,
        dDb: b.dDb - a.dDb,
        dAlpha: b.dAlpha - a.dAlpha,
        dLogLam: b.dLogLam - a.dLogLam - staticVtlOffset,
        breathMix: Math.max(0.0, b.breathMix - a.breathMix),
      };
    });

    const pLen = hi - lo;
    for (let t = lo; t < hi; t++) {
      const u = (t - lo + 0.5) / pLen;
      const sIdx = Math.min(deltas.length - 1, Math.floor(u * deltas.length));
      const d = deltas[sIdx];
      if (
        Math.abs(d.dSt) < 1e-9 &&
        Math.abs(d.dDb) < 1e-9 &&
        Math.abs(d.dAlpha) < 1e-9 &&
        Math.abs(d.dLogLam) < 1e-9 &&
        d.breathMix < 1e-9
      ) {
        continue;
      }
      const op = buildLawFrameOp(d);
      out[t] = toGenesisFrame(op.apply(frameToVocalState(out[t])));
    }
  }
  return out;
}

function applyFlowToFrames(frames, flow, basePitchSt = 7.376) {
  const out = frames.slice();
  let i = 0;
  while (i < out.length) {
    if (!out[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < out.length && out[j]) j++;
    const pLen = j - i;
    for (let t = i; t < j; t++) {
      const fr = out[t];
      const tau = (t - i + 0.5) / pLen;
      const rel = flow.at(tau);
      const tail = endingTailBasis(tau);
      const lowAp = 0.5 * (fr.row[129] ** 2 + fr.row[130] ** 2);
      const role = lowAp < 0.35 ? "nucleus" : "obstruent";
      const curSt = 12.0 * Math.log2(Math.max(40.0, fr.hz) / REF_F0_HZ);
      const terms = [];
      for (let idx = 0; idx < 4; idx++) {
        terms.push({
          scale: 1.0,
          weight: clamp(rel.cavityCos[idx] * 0.45, -1.2, 1.2),
          spec: { kind: "logfourier", order: idx + 1, trig: "cos" },
        });
        terms.push({
          scale: 1.0,
          weight: clamp(rel.cavitySin[idx] * 0.45, -1.2, 1.2),
          spec: { kind: "logfourier", order: idx + 1, trig: "sin" },
        });
      }
      const op = new FrameOp({
        lambda: clamp(rel.lambda, 0.72, 1.38),
        kEnv: 1.0,
        alpha: clamp(rel.dAlpha * 0.65, -0.8, 0.8),
        c0: 0.0,
        terms,
        kSigma: rel.sigmaScale.map(
          (s) => clamp(Math.pow(s, 0.55), 0.5, 1.8) * Math.exp(clamp(rel.endingBreathLogit, -0.6, 0.8) * tail),
        ),
        dSigma: [0, 0, 0, 0, 0],
        kBody: [rel.lambda, rel.lambda, rel.lambda, 1, 1, 1],
        dBody: [0, 0, 0, 0, 0, 0],
        kSt: 0,
        dSt:
          basePitchSt +
          clamp(rel.pitchRangeScale, 0.65, 1.45) * (curSt - basePitchSt) +
          rel.pitchMeanSt +
          rel.slopeSt * contourP1(tau) +
          rel.bowSt * contourP2(tau) +
          rel.endingSt * tail,
        kLevel: 1.0,
        dLevel:
          rel.levelShiftDb +
          clamp(rel.endingFeatherDb * 0.35, -3.5, 1.5) * tail +
          (role === "obstruent" ? clamp(rel.releaseGainDb * 0.35, -2.5, 1.5) : 0.0),
        kDepth: clamp(rel.depthScale, 0.5, 1.5),
        dDepth: 0.0,
      });
      out[t] = toGenesisFrame(op.apply(frameToVocalState(fr)));
    }
    i = j;
  }
  return out;
}

export function synthesizeJapanese(text, {
  resolvedLaws, defaultLaws, activeVoiceLaws, anchorVessel, resolvedVessel,
  flow = null, seed = 108, shapeJapanese,
}) {
  const lawBookAudit = auditLawBook(resolvedLaws.toJSON());
  const vesselAudit = auditVesselPrivacy(resolvedVessel.toJSON());
  if (!lawBookAudit.ok) throw new Error(`LawBook audit failed: ${lawBookAudit.errors.join("; ")}`);
  if (!vesselAudit.ok) throw new Error(`Vessel privacy audit failed: ${vesselAudit.errors.join("; ")}`);

  const isExactAnchor = vesselDistance(anchorVessel, resolvedVessel).total < 1e-6;
  const relVessel = isExactAnchor ? VesselOp.neutral() : VesselOp.relative(anchorVessel, resolvedVessel);
  const speed = clamp(Math.exp(relVessel.logSpeed), 0.55, 1.85);

  const isEmptyLaws = resolvedLaws.rules.length === 0;
  const isDefaultLaws = lawBookSignature(resolvedLaws) === lawBookSignature(defaultLaws);
  const useEmptyProsodyBase = resolvedLaws.metadata?.baseline === "empty_prosody";

  const reading = normalizeQuickstartText(text);
  const gen = generateWithPhonology(
    reading,
    activeVoiceLaws,
    isEmptyLaws
      ? {
          options: useEmptyProsodyBase ? "UA" : "A",
          speed,
          direction: "level",
          variants: useEmptyProsodyBase,
          link: false,
        }
      : useEmptyProsodyBase
        ? { options: "UA", speed, direction: "level", variants: true, link: false }
        : { options: "UAP", speed, direction: "auto", variants: true, link: Boolean(activeVoiceLaws.P?.link) },
  );

  const lawPlanItems = parseKanaSegments(reading);
  const trace = [];
  const activeEvents = gen.events.filter((ev) => ev.group >= 0);
  let evCursor = 0;

  for (const item of lawPlanItems) {
    if (item.kind === "pause") {
      const { op: vOp, fired } = resolvedLaws.operatorAt(_vocalDomain, item.features);
      const baseHops = item.features.isLongPause ? 31 : 19;
      const hops = Math.round(clamp((baseHops * Math.exp(vOp.dLogDur)) / speed, 4, 96));
      trace.push({
        kind: "pause",
        symbol: "_",
        hops,
        dLogDur: round5(vOp.dLogDur),
        features: item.features,
        fired,
      });
      continue;
    }
    for (const seg of item.segments) {
      const { op: vOp, fired } = resolvedLaws.operatorAt(_vocalDomain, seg.features);
      const matchedEv = activeEvents[evCursor++];
      const baseHops = matchedEv ? matchedEv.hi - matchedEv.lo : (seg.features.isNucleus ? 9 : 6);
      const hops = isEmptyLaws
        ? Math.max(2, baseHops)
        : Math.round(clamp(baseHops * Math.exp(vOp.dLogDur * 0.25), 2, 40));
      trace.push({
        kind: "seg",
        symbol: seg.symbol,
        group: item.group,
        hops,
        dSt: round5(vOp.dSt),
        dDb: round5(vOp.dDb),
        dLogDur: round5(vOp.dLogDur),
        dCoartic: round5(vOp.dCoartic),
        dAlpha: round5(vOp.dAlpha),
        dLogLam: round5(vOp.dLogLam),
        breathMix: round5(vOp.breathMix),
        features: seg.features,
        fired,
      });
    }
  }

  let frames = gen.frames;
  if (useEmptyProsodyBase && !isEmptyLaws) {
    frames = applyCustomLawDeltasToFrames(frames, LawBook.empty("vocal_operators"), resolvedLaws, lawPlanItems);
  } else if (!isDefaultLaws && !isEmptyLaws) {
    const stripStaticSpeakerShifts =
      activeVoiceLaws.meta?.source === "local_wav_adaptation" || !isExactAnchor;
    frames = applyCustomLawDeltasToFrames(frames, defaultLaws, resolvedLaws, lawPlanItems, {
      stripStaticSpeakerShifts,
    });
  }
  if (!isExactAnchor) {
    const basePitchSt = activeVoiceLaws.meta?.medianPitchSt ?? 7.376;
    frames = applyRelativeVesselToFrames(frames, relVessel, basePitchSt);
  }
  const activeFlow = flow ? resolveVesselFlow(flow) : null;
  let flowAudit = null;
  if (activeFlow && !activeFlow.isNeutral()) {
    flowAudit = auditVesselFlowPrivacy(activeFlow.toJSON());
    if (!flowAudit.ok) {
      throw new Error(`VesselFlow privacy audit failed: ${flowAudit.errors.join("; ")}`);
    }
    const basePitchSt = activeVoiceLaws.meta?.medianPitchSt ?? 7.376;
    frames = applyFlowToFrames(frames, activeFlow, basePitchSt);
  }

  if (shapeJapanese) shapeJapanese(frames, gen.events);
  return renderSpeech(frames, resolvedVessel, seed, {
    lang: "ja", text: String(text), reading,
    trainingSeconds: activeVoiceLaws.meta?.syntheticTrainingSeconds ?? 0,
    humanRecordingSeconds: activeVoiceLaws.meta?.humanRecordingSeconds ?? 0,
    events: gen.events, trace, lawBook: resolvedLaws, lawBookAudit, vesselAudit,
    flow: activeFlow, flowAudit,
  }, gen.revoicedCount ?? 0);
}

export function synthesizeEnglish(text, { vessel, seed = 108, ...options }) {
  const vesselAudit = auditVesselPrivacy(vessel.toJSON());
  if (!vesselAudit.ok) throw Error("Invalid voice " + vesselAudit.errors.join(", "));
  const { frames, rows, words, ...plan } = planEnglishSpeech(text, { ...options, vessel });
  return renderSpeech(frames, vessel, seed, {
    ...plan, lang: "en", text, words, rows, trace: rows, vesselAudit,
    reading: words.map(w => w.phones.join(" ")).join(" / "),
    trainingSeconds: 0, humanRecordingSeconds: 0,
  }, 0);
}

function renderSpeech(frames, resolvedVessel, seed, details, revoicedMoraCount) {
  const fs01Bytes = compileFramesToFs01_132(frames, resolvedVessel, { preShaped: true, seed });
  const wav = renderFs01Sparkless(fs01Bytes, resolvedVessel, { seed });
  if (!wav.length || !wav.every(Number.isFinite) || !wav.some(x => Math.abs(x) > 0.0001)) {
    throw new Error("No usable audio. Check the text or the voice.");
  }
  const mimi = evaluateMimi01(wav, SR);
  const link = measureCrossBandLink1D(wav, SR);
  return {
    ...details, renderer: "fs01", sampleRate: SR, durationSec: round5(wav.length / SR),
    wav, fs01Bytes, encodedBytes: fs01Bytes.byteLength, vessel: resolvedVessel,
    metrics: {
      mimiSolo: mimi.rules.SOLO.events.length,
      revoicedMoraCount,
      crossBandLink: { diffCosine: round5(link.diffCosine), status: link.status },
    },
  };
}
