// FS01/132 raw operator projection and common spectral power calculation.
import sparkless132 from "../on_air/sparkless.cjs";
import { BIN_HZ, HOP, N_ENV, SR } from "./algebra.mjs";

export const FS01_SR = SR;
export const FS01_HOP = HOP;
export const FS01_HEADER_BYTES = 16;
export const FS01_ROW_BYTES = 132;
export const FS01_ATOMS = 24;
export const FS01_RES_BANDS = 36;

const TAU = 2 * Math.PI;
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const even = (x) => (Math.abs(x % 1) === 0.5 ? 2 * Math.round(x / 2) : Math.round(x));
const qLevel = (x) => clamp(even(210 + 40 * Math.log10(Math.max(x, 1e-12))), 0, 255);

export function linearAt(arr, pos, length = arr.length) {
  const t = clamp(pos, 0.0, length - 1);
  const a = Math.min(length - 2, Math.floor(t));
  return arr[a] + (arr[a + 1] - arr[a]) * (t - a);
}

// Minimum-phase response from 129-point log magnitude
const COS256 = Float64Array.from({ length: 256 }, (_, k) => Math.cos((TAU * k) / 256));
const SIN256 = Float64Array.from({ length: 256 }, (_, k) => Math.sin((TAU * k) / 256));

export function minPhase129(env129) {
  const c = new Float64Array(128);
  for (let n = 1; n < 128; n++) {
    let a = env129[0] + (n & 1 ? -1 : 1) * env129[128];
    for (let k = 1; k < 128; k++) a += 2.0 * env129[k] * COS256[(k * n) & 255];
    c[n] = (a * Math.LN10) / (20.0 * 128.0);
  }
  const phi = new Float64Array(N_ENV);
  for (let k = 0; k < N_ENV; k++) {
    let x = 0.0;
    for (let n = 1; n < 128; n++) x -= c[n] * SIN256[(n * k) & 255];
    phi[k] = x;
  }
  return phi;
}

const EDGES_36 = Array.from({ length: FS01_RES_BANDS + 1 }, (_, i) => Math.ceil((400 * 30 ** (i / FS01_RES_BANDS) - 200) / 50));

// Sum in packet order for reproducible quantization. The audit checks the
// harmonic and noise subtotals separately, before quantization.
function bandPowers(hz, density, share, resEdges = EDGES_36) {
  const harmPowers = new Array(FS01_ATOMS);
  let rawSum = 0.0;
  for (let k = 0; k < FS01_ATOMS; k++) {
    const freq = (k + 1) * hz;
    const p = freq >= 12000 ? 0.0 : density(freq) * hz * (1.0 - share(freq));
    harmPowers[k] = p;
    rawSum += p;
  }

  const nBands = resEdges.length - 1;
  const noisePowers = new Array(nBands);
  for (let b = 0; b < nBands; b++) {
    let p = 0.0;
    for (let k = resEdges[b]; k < resEdges[b + 1]; k++) {
      const f = k * 50.0;
      p += 50.0 * density(f) * (f <= (FS01_ATOMS + 0.5) * hz ? share(f) : 1.0);
    }
    noisePowers[b] = p;
    rawSum += p;
  }
  return { harmPowers, noisePowers, rawSum };
}

/**
 * Compute pre-quantization harmonic vs stochastic power partition for one frame.
 * Identical formula to `projectFs01_132` (single RMS budget per 10 ms hop).
 */
export function partitionFramePower(frame, resEdges = EDGES_36) {
  const { row, hz } = frame;
  const envelope = row.slice(0, N_ENV);
  const density = (f) => 10.0 ** (0.1 * linearAt(envelope, f / BIN_HZ));
  const aper = row.slice(129, 134).map((q) => clamp(q, 0.0, 1.0));
  const share = (f) => linearAt(aper, f / 3000.0) ** 2;

  const { harmPowers, noisePowers } = bandPowers(hz, density, share, resEdges);
  const harmSum = harmPowers.reduce((a, b) => a + b, 0);
  const noiseSum = noisePowers.reduce((a, b) => a + b, 0);
  const targetBudget = 10.0 ** (0.1 * row[140]);
  const rawTotal = Math.max(1e-16, harmSum + noiseSum);
  const scale = targetBudget / rawTotal;
  return {
    targetBudget,
    harmPower: harmSum * scale,
    noisePower: noiseSum * scale,
    totalPower: (harmSum + noiseSum) * scale,
    harmonicShare: harmSum / rawTotal,
    noiseShare: noiseSum / rawTotal,
    scaledHarmPowers: harmPowers.map((p) => p * scale),
    scaledNoisePowers: noisePowers.map((p) => p * scale),
  };
}

/**
 * Audit exact pre-quantization frame power conservation across a trajectory:
 *   P_harm + P_noise === 10^(0.1 * LEVEL)
 */
export function auditEnergyConservation(frames) {
  let maxRelError = 0.0;
  const harmonicShareByFrame = [];
  let activeCount = 0;
  for (const frame of frames) {
    if (!frame) continue;
    activeCount++;
    const p = partitionFramePower(frame, EDGES_36);
    const relErr = Math.abs(p.totalPower - p.targetBudget) / Math.max(1e-18, p.targetBudget);
    if (relErr > maxRelError) maxRelError = relErr;
    harmonicShareByFrame.push(p.harmonicShare);
  }
  return {
    activeCount,
    maxRelError,
    conserved: maxRelError < 1e-12,
    harmonicShareByFrame,
  };
}

// The raw projection and spoken voice supply different noise and phase
// rules. Both use the same byte layout, power budget and rounding.
export function createPacket(nFrames) {
  const code = new Uint8Array(FS01_HEADER_BYTES + FS01_ROW_BYTES * nFrames);
  const view = new DataView(code.buffer);
  code.set([70, 83, 48, 49]); // FS01
  view.setUint32(4, SR, true);
  view.setUint32(8, HOP * nFrames, true);
  view.setUint32(12, nFrames, true);

  function write(i, hz, levelDb, env, share, phaseCycles) {
    const off = FS01_HEADER_BYTES + i * FS01_ROW_BYTES;
    const density = f => 10 ** (0.1 * linearAt(env, f / BIN_HZ, N_ENV));
    const { harmPowers, noisePowers, rawSum } = bandPowers(hz, density, share);
    const budget = 10 ** (0.1 * levelDb) / Math.max(1e-16, rawSum);
    for (let k = 0; k < FS01_ATOMS; k++) {
      const level = qLevel(Math.sqrt(2 * harmPowers[k] * budget));
      if (!level) continue;
      const freq = hz * (k + 1), idx = off + 4 * k;
      view.setUint16(idx, even(freq * 4), true);
      code[idx + 2] = level;
      code[idx + 3] = even(256 * phaseCycles(k + 1, freq)) & 255;
    }
    for (let b = 0; b < FS01_RES_BANDS; b++) {
      code[off + 4 * FS01_ATOMS + b] = qLevel(Math.sqrt(noisePowers[b] * budget));
    }
  }
  return { code, write };
}

export function projectFs01_132(frames) {
  const { code, write } = createPacket(frames.length);
  let angle = 0,
    prev = 0;
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    if (!frame) {
      angle = prev = 0;
      continue;
    }
    const { row, hz } = frame;
    if (row.length !== 141 || !row.every(Number.isFinite)) throw Error("Invalid acoustic state");
    if (!(hz >= 70 && hz <= 850)) throw Error("音高が範囲外です");
    if (prev) angle = (angle + 0.005 * (prev + hz)) % 1;
    prev = hz;
    const phi = minPhase129(row);
    const aper = row.slice(129, 134).map(q => clamp(q, 0, 1));
    write(i, hz, row[140], row, f => linearAt(aper, f / 3000) ** 2,
      (h, freq) => angle * h + linearAt(phi, freq / BIN_HZ) / TAU);
  }
  return code;
}

/**
 * Render a 132-byte FS01 packet via Sparkless v2 (`on_air/sparkless.cjs`).
 */
export function renderSparkless132(bytes, opts = {}) {
  return sparkless132(bytes, {
    glottalDepth: 0,
    plosiveGuard: false,
    residualScale: 1,
    seed: 108,
    ...opts,
  });
}
