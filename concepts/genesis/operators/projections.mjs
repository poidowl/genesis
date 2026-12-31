/**
 * Quotient Homomorphisms & Falsifiable Acoustic Auditors for the Vocal Operator Algebra.
 *
 * Projects any operator orbit simultaneously onto:
 *   1. Genesis FS01/132 + Sparkless v2 (`on_air/sparkless.cjs`)
 *   2. Astra/Neon FS01/52 + Sparkless (`neon/fs01/sparkless.mjs`)
 *   3. AKINA DM02/8 + Neon S14 (`concepts/akina/neon/score.mjs`)
 *
 * Also provides exact pre-quantization power-conservation auditing, Sparkless
 * cycle-modulator L^2 norm verification, pure-JS Welch PSD slope regression
 * (for verifying White 0 / Pink -3.01 / Brown -6.02 dB/oct), and projection
 * kernel comparison.
 */

import { fftRadix2 } from "../../../src/fft.mjs";
import { linearAt, minPhase129, partitionFramePower, projectFs01_132 } from "./fs01.mjs";
export { partitionFramePower, auditEnergyConservation, projectFs01_132, renderSparkless132 } from "./fs01.mjs";
import { encode8, instrument } from "../../akina/neon/score.mjs";
import {
  FS01_ATOMS,
  FS01_RES_BANDS,
  FS01_RES_EDGES,
  buildFs01Bytes,
  packFs01Freq,
  packFs01Level,
  packFs01Phase,
} from "../../../neon/fs01/fs01_codec.mjs";
import { decodeFs01Sparkless } from "../../../neon/fs01/sparkless.mjs";
import { BIN_HZ, N_ENV, SR, HOP } from "./algebra.mjs";

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const TAU = 2.0 * Math.PI;

const EDGES_12 = Array.from({ length: FS01_RES_BANDS + 1 }, (_, i) =>
  Math.ceil(FS01_RES_EDGES[i] / 50),
);

/**
 * Quotient projection pi_{FS01/52}: frames -> Astra/Neon 52-byte FS01 packet
 * (10 strongest harmonic atoms + 12 geometric residual bands sharing one budget).
 */
export function projectFs01_52(frames) {
  let angle = 0.0;
  let prevHz = 0.0;
  const rows = [];
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    if (!frame) {
      angle = 0.0;
      prevHz = 0.0;
      rows.push({
        atoms: Array.from({ length: FS01_ATOMS }, () => ({
          freqHz: 0,
          mag: 0,
          phaseRad: 0,
        })),
        resLevels: new Float64Array(FS01_RES_BANDS),
      });
      continue;
    }
    const { row, hz } = frame;
    if (!(hz >= 70 && hz <= 850)) throw new RangeError(`Pitch out of FS01 range: ${hz}`);
    if (prevHz > 0) angle = (angle + 0.005 * (prevHz + hz)) % 1.0;
    prevHz = hz;

    const phi = minPhase129(row.slice(0, N_ENV));
    const part = partitionFramePower(frame, EDGES_12);
    // Select top-10 harmonic atoms by power
    const cands = part.scaledHarmPowers
      .map((p, k) => ({ k, p, freq: (k + 1) * hz }))
      .filter((c) => c.p > 0 && c.freq < 12000)
      .sort((a, b) => b.p - a.p)
      .slice(0, FS01_ATOMS);

    const atoms = Array.from({ length: FS01_ATOMS }, (_, idx) => {
      const c = cands[idx];
      if (!c) return { freqHz: 0, mag: 0, phaseRad: 0 };
      const mag = Math.sqrt(2.0 * c.p);
      if (!packFs01Level(mag)) return { freqHz: 0, mag: 0, phaseRad: 0 };
      const phRad = TAU * angle * (c.k + 1) + linearAt(phi, c.freq / BIN_HZ);
      return { freqHz: c.freq, mag, phaseRad: phRad };
    });

    const resLevels = new Float64Array(FS01_RES_BANDS);
    for (let b = 0; b < FS01_RES_BANDS; b++) {
      resLevels[b] = Math.sqrt(part.scaledNoisePowers[b]);
    }
    rows.push({ atoms, resLevels });
  }
  return buildFs01Bytes(rows, frames.length * HOP);
}

/**
 * Render a 52-byte FS01 packet via shared Astra/Neon Sparkless (`neon/fs01/sparkless.mjs`).
 */
export function renderSparkless52(bytes, opts = {}) {
  return decodeFs01Sparkless(bytes, {
    glottalDepth: 0,
    plosiveGuard: false,
    residualScale: 1,
    seed: 108,
    version: 2,
    ...opts,
  });
}

/**
 * Quotient projection pi_{DM02}: frames -> AKINA 8-byte DM02 gesture stream.
 */
export function projectAkinaDm02(frames) {
  return encode8(frames);
}

/**
 * Render an AKINA DM02 object via Neon S14 (`concepts/akina/neon/score.mjs`).
 */
export function renderAkinaNeon(dm, opts = { announcer: true }) {
  return instrument(dm, opts);
}

/**
 * Verify exact L^2(T) isometry of Sparkless's cycle modulator:
 *   env(theta) = (1 - d) + d * (0.5 + 0.5 * cos(theta))^2
 *   M_d(theta) = env(theta) / sqrt((1-d)^2 + 0.75*(1-d)*d + (35/128)*d^2)
 */
export function sparklessCycleModulatorRms(depth, nGrid = 4096) {
  const d = clamp(depth, 0.0, 1.0);
  const analyticMeanSq = (1 - d) * (1 - d) + 0.75 * (1 - d) * d + (35 / 128) * d * d;
  const rmsInv = 1.0 / Math.sqrt(analyticMeanSq);
  let sumSq = 0.0;
  for (let i = 0; i < nGrid; i++) {
    const theta = (TAU * i) / nGrid;
    const u = 0.5 + 0.5 * Math.cos(theta);
    const val = (1.0 - d + d * u * u) * rmsInv;
    sumSq += val * val;
  }
  return Math.sqrt(sumSq / nGrid);
}

/**
 * Pure-JS Welch averaged periodogram log-log slope regression (dB / octave).
 *   White noise ->  0.00 dB/oct
 *   Pink noise  -> -3.01 dB/oct
 *   Brown noise -> -6.02 dB/oct
 */
export function estimateLogPsdSlopeDbPerOct(
  samples,
  sr = SR,
  fLo = 250.0,
  fHi = 10000.0,
  nfft = 2048,
) {
  const win = new Float64Array(nfft);
  let winPow = 0.0;
  for (let n = 0; n < nfft; n++) {
    const w = 0.5 - 0.5 * Math.cos((TAU * n) / (nfft - 1));
    win[n] = w;
    winPow += w * w;
  }
  const half = nfft >> 1;
  const psd = new Float64Array(half + 1);
  const re = new Float64Array(nfft);
  const im = new Float64Array(nfft);
  let segs = 0;
  for (let off = 0; off + nfft <= samples.length; off += half) {
    for (let n = 0; n < nfft; n++) {
      re[n] = samples[off + n] * win[n];
      im[n] = 0.0;
    }
    fftRadix2(re, im);
    for (let k = 0; k <= half; k++) {
      psd[k] += re[k] * re[k] + im[k] * im[k];
    }
    segs++;
  }
  if (segs === 0) throw new Error("Signal shorter than Welch FFT window");
  const norm = 1.0 / (segs * sr * winPow);
  const xs = [];
  const ys = [];
  for (let k = 1; k <= half; k++) {
    const hz = (k * sr) / nfft;
    if (hz >= fLo && hz <= fHi) {
      xs.push(Math.log2(hz));
      ys.push(10.0 * Math.log10(Math.max(1e-24, psd[k] * norm)));
    }
  }
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0.0;
  let den = 0.0;
  let ssTot = 0.0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    den += dx * dx;
    ssTot += dy * dy;
  }
  const slopeDbPerOct = num / Math.max(1e-18, den);
  const intercept = my - slopeDbPerOct * mx;
  let ssRes = 0.0;
  for (let i = 0; i < n; i++) {
    const err = ys[i] - (slopeDbPerOct * xs[i] + intercept);
    ssRes += err * err;
  }
  const r2 = 1.0 - ssRes / Math.max(1e-18, ssTot);
  return { slopeDbPerOct, intercept, r2, segments: segs, bins: n };
}

function countDiffBytes(a, b) {
  const n = Math.max(a.length, b.length);
  let d = 0;
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) d++;
  return d;
}

/**
 * Compare quotient projection byte diffs across DM02 (8 B), FS01/132 (132 B),
 * and FS01/52 (52 B) to expose their exact distinct kernels.
 */
export function compareProjectionKernels(framesA, framesB) {
  const dm02Diff = countDiffBytes(projectAkinaDm02(framesA).bytes, projectAkinaDm02(framesB).bytes);
  const fs01_132Diff = countDiffBytes(projectFs01_132(framesA), projectFs01_132(framesB));
  const fs01_52Diff = countDiffBytes(projectFs01_52(framesA), projectFs01_52(framesB));
  return {
    dm02Diff,
    fs01_132Diff,
    fs01_52Diff,
    inBothKernels: dm02Diff === 0 && fs01_132Diff === 0 && fs01_52Diff === 0,
    dm02BlindOnly: dm02Diff === 0 && (fs01_132Diff > 0 || fs01_52Diff > 0),
    fs01BlindOnly: fs01_132Diff === 0 && fs01_52Diff === 0 && dm02Diff > 0,
  };
}

/**
 * Compute spectral centroid (Hz) of a 141-lane frame's positive linear power density.
 */
export function spectralCentroidHz(frame) {
  let num = 0.0;
  let den = 0.0;
  for (let k = 0; k < N_ENV; k++) {
    const f = k * BIN_HZ;
    const p = 10.0 ** (0.1 * frame.row[k]);
    num += f * p;
    den += p;
  }
  return num / Math.max(1e-18, den);
}
