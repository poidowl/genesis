/**
 * Compile shaped speech frames (Japanese and English) to FS01/132.
 * The public preShaped:false option also accepts raw textbook frames.
 * Neither mode modifies the input rows.
 */

import { fftRadix2 } from "../../../src/fft.mjs";
import {
  FS01_SR, FS01_HOP, FS01_HEADER_BYTES, FS01_ROW_BYTES, FS01_ATOMS, FS01_RES_BANDS,
  createPacket, linearAt,
} from "../operators/fs01.mjs";
import { BIN_HZ, N_ENV, sampleBinHz } from "../operators/algebra.mjs";
import sparkless132 from "../on_air/sparkless.cjs";

export { FS01_SR, FS01_HOP, FS01_HEADER_BYTES, FS01_ROW_BYTES, FS01_ATOMS, FS01_RES_BANDS };

const TAU = 2.0 * Math.PI;
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const ramp = (f, lo, hi) => {
  const t = clamp((f - lo) / (hi - lo), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
};

// Attenuation from each phrase edge, in dB per 10 ms hop.
const ATTACK_DB = [4.5, 1.5];
const RELEASE_DB = [10.5, 5.5, 2.5, 0.8];

const PAUSE_FLOOR = Uint8Array.from({ length: 18 }, (_, b) => 24 - Math.floor(b * 0.8));

function bell(centreHz, widthOctaves) {
  return Float64Array.from({ length: N_ENV }, (_, k) =>
    Math.exp(-0.5 * (Math.log2(sampleBinHz(k) / centreHz) / widthOctaves) ** 2));
}

const shapedEQ = [bell(335, 0.52), bell(1650, 0.56), bell(4800, 0.60)];
const rawEQ = [bell(300, 0.48), bell(980, 0.55), bell(3200, 0.68)];

function smoothTwice(values, side, centre, mask) {
  for (let pass = 0; pass < 2; pass++) {
    const prev = values.slice();
    for (let i = 1; i + 1 < values.length; i++) {
      if (mask && !(mask[i - 1] && mask[i] && mask[i + 1])) continue;
      values[i] = side * prev[i - 1] + centre * prev[i] + side * prev[i + 1];
    }
  }
}

const HARM_DISP_PHASE = new Float64Array(FS01_ATOMS + 1);
const DRIFT_RATE = new Float64Array(FS01_ATOMS + 1);
const DRIFT_PH = new Float64Array(FS01_ATOMS + 1);
for (let h = 1; h <= FS01_ATOMS; h++) {
  HARM_DISP_PHASE[h] = h <= 5
    ? 0.37 * (h - 1)
    : (h * 2.399963229728653 + h * h * 0.41887902) % TAU;
  DRIFT_RATE[h] = 42.0 * (0.7 + 0.6 * (((h * 7919) % 97) / 97));
  DRIFT_PH[h] = ((h * 1.61803398875) % 1.0) * TAU;
}

const interp129 = (row, hz) => linearAt(row, hz / BIN_HZ, N_ENV);

function warpSmileFreq(f, f1Scale, f2Scale) {
  const wMid = ramp(f, 750.0, 1450.0) * (1.0 - 0.35 * ramp(f, 4500.0, 8200.0));
  return f / (f1Scale + (f2Scale - f1Scale) * wMid);
}

function computeMinPhaseGrid(envRow) {
  const re = new Float64Array(256);
  const im = new Float64Array(256);
  const ln10Div20 = Math.LN10 / 20.0;
  for (let k = 0; k < N_ENV; k++) {
    const km = k > 0 ? k - 1 : 0;
    const kp = k + 1 < N_ENV ? k + 1 : N_ENV - 1;
    const db = 0.25 * envRow[km] + 0.5 * envRow[k] + 0.25 * envRow[kp];
    re[k] = db * ln10Div20;
    if (k > 0 && k < 128) re[256 - k] = re[k];
  }
  fftRadix2(re, im, true);
  im.fill(0.0);
  for (let n = 1; n < 128; n++) re[n] *= 2.0;
  for (let n = 20; n < 128; n++) {
    re[n] *= Math.exp(-0.5 * ((n - 20) / 8.0) ** 2);
  }
  re[128] = 0.0;
  for (let n = 129; n < 256; n++) re[n] = 0.0;
  fftRadix2(re, im, false);
  return im.slice(0, N_ENV);
}

export function compileFramesToFs01_132(frames, vessel = null, opts = {}) {
  const nFrames = frames.length;
  const preShaped = opts.preShaped !== false;
  const lambda = Number.isFinite(vessel?.lambda) ? vessel.lambda : 1.0;

  const envSm = new Array(nFrames);
  const lvlSm = new Float64Array(nFrames).fill(-85);
  const f0Sm = new Float64Array(nFrames);
  const voiced = new Uint8Array(nFrames);
  const isUnv = new Uint8Array(nFrames);
  const voicedLvls = [];
  let firstAct = -1, lastAct = -1, lastHz = 285;
  for (let i = 0; i < nFrames; i++) {
    const fr = frames[i];
    if (Number.isFinite(fr?.hz) && fr.hz >= 70 && fr.hz <= 850) lastHz = fr.hz;
    f0Sm[i] = lastHz;
    if (!fr) continue;
    if (firstAct < 0) firstAct = i;
    lastAct = i;
    const row = fr.row;
    envSm[i] = row;
    isUnv[i] = row[129] > 0.65 && row[130] > 0.65;
    voiced[i] = preShaped ? !isUnv[i] : 0.5 * (row[129] ** 2 + row[130] ** 2) < 0.35;
    if (voiced[i]) voicedLvls.push(row[140]);
    lvlSm[i] = row[140];
    if (preShaped && voiced[i] && nFrames >= 12) {
      const t = (i * FS01_HOP) / FS01_SR;
      f0Sm[i] *= 1 + 0.009 * (0.55 * Math.sin(TAU * 5.3 * t) +
        0.30 * Math.sin(TAU * 12.7 * t + 1.1) + 0.15 * Math.sin(TAU * 21.3 * t + 2.4));
    }
  }
  voicedLvls.sort((a, b) => a - b);
  const medVoicedLvl = voicedLvls[voicedLvls.length >> 1] ?? (preShaped ? -24 : -28);

  if (preShaped) {
    const rawLvl = lvlSm.slice();
    // Carry aspiration from a burst into a weak devoiced vowel.
    // Stop closures sit at <= -85 dB and remain untouched.
    for (let i = 1; i < nFrames; i++) {
      if (!isUnv[i - 1] || !isUnv[i]) continue;
      const pLvl = rawLvl[i - 1];
      const cLvl = rawLvl[i];
      if (cLvl > -82.0 && cLvl < -60.0 && pLvl > -72.0 && pLvl - cLvl > 2.4) {
        rawLvl[i] = Math.min(-57.5, pLvl - 2.4);
        const prevEnv = envSm[i - 1];
        const curEnv = envSm[i].slice();
        for (let k = 28; k < N_ENV; k++) {
          curEnv[k] = Math.max(curEnv[k], prevEnv[k] - 2.4);
        }
        envSm[i] = curEnv;
      }
    }

    const relVoiced = new Float64Array(nFrames);
    let start = 0, end = 0;
    for (let i = 0; i < nFrames; i++) {
      if (!frames[i]) continue;
      if (i >= end) {
        start = end = i;
        while (end < nFrames && frames[end]) end++;
      }
      let lvl = rawLvl[i] - (RELEASE_DB[end - 1 - i] ?? 0);
      // Keep unvoiced attacks crisp, even on a short phrase.
      if (voiced[i]) {
        lvl -= ATTACK_DB[i - start] ?? 0;
        // VOT anti-smear notch on the first voiced vowel frame following an unvoiced burst
        if (isUnv[i - 1] && lvl - rawLvl[i - 1] > 20) {
          lvl -= 2.0;
        }
        // Pitch-velocity subglottal effort hysteresis
        if (nFrames >= 12) {
          const i0 = Math.max(0, i - 2);
          const i1 = Math.min(nFrames - 1, i + 2);
          const dSt = 12.0 * Math.log2(Math.max(70.0, f0Sm[i1]) / Math.max(70.0, f0Sm[i0]));
          lvl += clamp(-0.26 * dSt, -1.0, 1.0);
        }
        relVoiced[i] = clamp((lvl - medVoicedLvl + 6.0) / 10.0, 0.0, 1.0);
      }
      lvlSm[i] = lvl;
    }

    if (nFrames >= 12) {
      smoothTwice(relVoiced, 0.25, 0.50, voiced);
      for (let i = 0; i < nFrames; i++) {
        if (!voiced[i]) continue;
        const waistTuck = 2.2 * (1.0 - relVoiced[i] ** 1.8);
        const shaped = envSm[i].slice();
        for (let k = 0; k < N_ENV; k++) {
          shaped[k] += shapedEQ[0][k];
          shaped[k] -= waistTuck * shapedEQ[1][k];
          shaped[k] += 1.8 * shapedEQ[2][k];
        }
        envSm[i] = shaped;
      }
    }
  } else {
    smoothTwice(f0Sm, 0.24, 0.52, voiced);
    const envDb = Array.from({ length: nFrames }, () => new Float64Array(N_ENV).fill(-95.0));
    const useSmileWarp = lambda > 1.0;
    const f1s = 1.0 + 0.15 * (lambda - 1.0);
    const f2s = 1.06 + 0.95 * (lambda - 1.0);
    const rowFill = new Float64Array(N_ENV);

    for (let i = 0; i < nFrames; i++) {
      const fr = frames[i];
      if (!fr) continue;
      const isV = voiced[i] === 1;
      if (!isV) lvlSm[i] -= 4.5;

      const relLvl = clamp(fr.row[140] - medVoicedLvl, -8.0, 6.0);
      const adduction = isV ? (relLvl / 6.0) * 1.6 : 0.0;

      for (let k = 0; k < N_ENV; k++) {
        const km = k > 0 ? k - 1 : 0;
        const kp = k + 1 < N_ENV ? k + 1 : N_ENV - 1;
        const blur = 0.25 * fr.row[km] + 0.5 * fr.row[k] + 0.25 * fr.row[kp];
        rowFill[k] = isV ? Math.max(fr.row[k], blur - 1.5) : fr.row[k];
      }

      for (let k = 0; k < N_ENV; k++) {
        const f = sampleBinHz(k);
        const srcF = isV && useSmileWarp ? warpSmileFreq(f * lambda, f1s, f2s) : f;
        let db = interp129(rowFill, srcF);
        if (isV) {
          db -= (1.65 - adduction) * Math.log2(Math.max(240.0, f) / 320.0);
          db += 4.0 * rawEQ[0][k];
          db -= 7.6 * rawEQ[1][k];
          db += 6.2 * rawEQ[2][k];
          if (f > 4800.0) db -= 7.5 * Math.log2(f / 4800.0);
        } else if (f > 5500.0) {
          db -= 4.0 * Math.log2(f / 5500.0);
        }
        envDb[i][k] = db;
      }
    }

    smoothTwice(lvlSm, 0.22, 0.56);
    for (let i = 0; i < nFrames; i++) envSm[i] = envDb[i].slice();
    for (let i = 1; i + 1 < nFrames; i++) {
      if (frames[i] && voiced[i - 1] === voiced[i] && voiced[i + 1] === voiced[i]) {
        for (let k = 0; k < N_ENV; k++) {
          envSm[i][k] = 0.18 * envDb[i - 1][k] + 0.64 * envDb[i][k] + 0.18 * envDb[i + 1][k];
        }
      }
    }
  }

  // Real-cepstrum vowel-tract minimum phase, smoothed across consecutive voiced frames
  const minPhSm = frames.map((fr, i) => fr ? computeMinPhaseGrid(envSm[i]) : null);
  for (let pass = 0; pass < 2; pass++) {
    const prev = minPhSm.map((p) => (p ? Float64Array.from(p) : null));
    for (let i = 1; i + 1 < nFrames; i++) {
      if (prev[i - 1] && prev[i] && prev[i + 1] && !isUnv[i - 1] && !isUnv[i] && !isUnv[i + 1]) {
        for (let k = 0; k < N_ENV; k++) {
          minPhSm[i][k] = 0.25 * prev[i - 1][k] + 0.5 * prev[i][k] + 0.25 * prev[i + 1][k];
        }
      }
    }
  }

  const { code, write } = createPacket(nFrames);
  let angle = 0.0;
  let prevHz = 0.0;

  for (let i = 0; i < nFrames; i++) {
    const fr = frames[i];
    if (!fr || lvlSm[i] < -85.0) {
      angle = 0.0;
      prevHz = 0.0;
      // Living interior respiratory pause floor (first 2 rest frames remain 0 for restartAfterRest)
      if (!fr && i > firstAct + 2 && i < lastAct - 1 && !frames[i - 1] && !frames[i - 2]) {
        code.set(PAUSE_FLOOR, FS01_HEADER_BYTES + i * FS01_ROW_BYTES + 4 * FS01_ATOMS);
      }
      continue;
    }
    const hz = clamp(f0Sm[i], 70.0, 850.0);
    const tSec = (i * FS01_HOP) / FS01_SR;
    if (prevHz > 0.0) angle = (angle + 0.005 * (prevHz + hz)) % 1.0;
    prevHz = hz;

    // 36-band voicing-aware silky breath curve: clean F1/F2/F3 (<4.5 kHz), gentle shimmer, full halo >4.5 kHz
    const aper = fr.row.slice(129, 134).map((q) => clamp(q, 0.0, 1.0));
    const voiceDeg = clamp(1.0 - aper[0] * 1.35, 0.0, 1.0);
    const share = (f) => {
      const raw = linearAt(aper, f / 3000) ** 2;
      if (voiceDeg <= 0.05) return raw;
      const hiS = ramp(f, 4500, 7400);
      const midU = clamp((f - 2200.0) / 2100.0, 0.0, 1.0);
      const midShimmer = 0.0035 * midU * midU * (3.0 - 2.0 * midU);
      const cleanShare = raw * (0.0004 + midShimmer + (1.0 - 0.0004 - midShimmer) * hiS);
      return voiceDeg * cleanShare + (1.0 - voiceDeg) * raw;
    };
    const mpGrid = minPhSm[i];
    const mpH1 = interp129(mpGrid, hz);
    write(i, hz, lvlSm[i], envSm[i], share, (h, freq) => {
      let vowelPh = 0.0;
      if (h <= 7) {
        const wLow = 1.0 - clamp((freq - 1500.0) / 1100.0, 0.0, 1.0);
        const relMp = interp129(mpGrid, freq) - h * mpH1;
        vowelPh = 0.20 * wLow * clamp(relMp, -1.0, 1.0);
      }
      let ph = TAU * angle * h + HARM_DISP_PHASE[h] + vowelPh;
      if (freq > 2300.0) {
        const depth = clamp((freq - 2300.0) / 2200.0, 0.0, 1.0) * 1.85;
        ph += depth * Math.sin(TAU * DRIFT_RATE[h] * tSec + DRIFT_PH[h]);
      }
      return ph / TAU;
    });
  }

  return code;
}

/**
 * Decode an FS01 (132 B/row) packet strictly through unmodified
 * `concepts/genesis/on_air/sparkless.cjs` with glottal cycle modulation enabled
 * and `plosiveGuard` defaulting to `false` so crisp stop bursts stay intact,
 * applying clean peak-safe output normalization.
 */
export function renderFs01Sparkless(fs01Bytes, vessel = null, opts = {}) {
  const depthScale = Number.isFinite(vessel?.depthScale) ? vessel.depthScale : 1.0;
  const seed = Number.isFinite(opts.seed) ? opts.seed : 108;
  const raw = sparkless132(fs01Bytes, {
    glottalDepth: clamp(0.42 * depthScale, 0.0, 0.85),
    plosiveGuard: opts.plosiveGuard ?? false,
    residualScale: 0.92,
    seed,
  });

  const out = raw instanceof Float32Array ? raw : Float32Array.from(raw);
  let sumSq = 0.0;
  let peak = 0.0;
  for (let i = 0; i < out.length; i++) {
    const v = out[i];
    sumSq += v * v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, out.length));
  if (rms > 1e-6) {
    let gain = 0.14 / rms;
    if (peak * gain > 0.88) gain = 0.88 / peak;
    for (let i = 0; i < out.length; i++) out[i] *= gain;
  }
  return out;
}
