// Hand-authored voice shapes shared by both languages, from the MIT Genesis
// English prototype. No recordings, learned English table or pronunciation data.
import { BUILT_IN_VESSELS, VesselOp } from "../operators/vessel.mjs";

const shapes = {
  "kawaii": {
    "schema": "genesis.vessel.v1",
    "name": "kawaii",
    "description": "A hand-shaped, bright, short-tract instrument. No recording or fitted voice table.",
    "S": {
      "lambda": 1.113,
      "dAlpha": -0.12,
      "c0": 0,
      "cavityCos": [
        0.16,
        -0.28,
        0.52,
        -0.1
      ],
      "cavitySin": [
        -0.18,
        0.32,
        0.08,
        -0.14
      ],
      "sigmaScale": [
        1,
        1,
        1.06,
        1.07,
        1.13
      ],
      "depthScale": 0.94
    },
    "P": {
      "pitchRangeScale": 1.08,
      "pitchMeanSt": 3.35,
      "slopeSt": -0.24,
      "bowSt": 0.76,
      "endingSt": 0.64,
      "levelShiftDb": 0,
      "endingFeatherDb": -1.3
    },
    "U": {
      "logSpeed": 0.045,
      "vowelTilt": 0.02,
      "pauseScale": -0.16,
      "finalLengthening": 0.04
    },
    "A": {
      "coarticulationLogit": 0.16,
      "releaseGainDb": -0.38,
      "endingBreathLogit": 0.32
    }
  },
  "mellow": {
    "schema": "genesis.vessel.v1",
    "name": "mellow",
    "description": "Warm and airy, with gentle pitch changes, longer vowels and a soft fade at phrase endings.",
    "S": {
      "lambda": 1.047,
      "dAlpha": 0.155,
      "c0": 0,
      "cavityCos": [
        0.41,
        -0.14,
        0.21,
        0.09
      ],
      "cavitySin": [
        -0.31,
        0.11,
        -0.16,
        0.05
      ],
      "sigmaScale": [
        1.07,
        1.14,
        1.28,
        1.36,
        1.24
      ],
      "depthScale": 0.76
    },
    "P": {
      "pitchRangeScale": 0.92,
      "pitchMeanSt": 1.26,
      "slopeSt": -0.51,
      "bowSt": 0.42,
      "endingSt": 0.35,
      "levelShiftDb": 0,
      "endingFeatherDb": -2.35
    },
    "U": {
      "logSpeed": -0.024,
      "vowelTilt": 0.04,
      "pauseScale": 0.055,
      "finalLengthening": 0.105
    },
    "A": {
      "coarticulationLogit": 0.36,
      "releaseGainDb": -0.4,
      "endingBreathLogit": 0.61
    }
  },
  "bounce": {
    "schema": "genesis.vessel.v1",
    "name": "bounce",
    "description": "Quick and playful, with a wide pitch arc, crisp consonants and a lift at phrase endings.",
    "S": {
      "lambda": 1.139,
      "dAlpha": -0.145,
      "c0": 0,
      "cavityCos": [
        -0.28,
        0.32,
        0.21,
        -0.19
      ],
      "cavitySin": [
        0.18,
        -0.22,
        0.34,
        0.16
      ],
      "sigmaScale": [
        0.9,
        0.9,
        0.99,
        1.02,
        1.04
      ],
      "depthScale": 1.1
    },
    "P": {
      "pitchRangeScale": 1.29,
      "pitchMeanSt": 4.36,
      "slopeSt": 0.43,
      "bowSt": 1.43,
      "endingSt": 1.65,
      "levelShiftDb": 0,
      "endingFeatherDb": -0.62
    },
    "U": {
      "logSpeed": 0.092,
      "vowelTilt": -0.055,
      "pauseScale": -0.23,
      "finalLengthening": 0.124
    },
    "A": {
      "coarticulationLogit": -0.15,
      "releaseGainDb": 0.56,
      "endingBreathLogit": 0.06
    }
  }
};

export const voices = Object.freeze(Object.fromEntries(
  Object.entries(shapes).map(([name, doc]) => [name, VesselOp.fromJSON(doc)]),
));

// The shipped hidamari preset shares an ID with an operator example.
// Always use the shipped version in menus, single voices and blends.
export function voiceMenu(orphan, hidamari) {
  return { orphan, ...BUILT_IN_VESSELS, ...voices, hidamari };
}

// Quantize at the same boundary as the saved preset. A blend replayed from
// the downloaded JSON must retain the exact parameters used at playback.
export function mixVoices(a, b, t) {
  if (t === 0) return a;
  if (t === 1) return b;
  return VesselOp.fromJSON(VesselOp.morph(a, b, t).toJSON());
}
