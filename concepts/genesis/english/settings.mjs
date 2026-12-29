// Hand-authored defaults from the Genesis English instrument. These are
// acoustic targets and timing limits. No recording or voice table is loaded.
export const sourcePitchHz = 220;
export const enStyle = "conversational";
export const articulation = Object.freeze({
  maxSeconds: 60,
  consonantMinHops: 3,
  nucleusMinHops: 5,
  stressedBoundaryHops: 4,
  footBeforeDarkL: Object.freeze({
    vowelHz: Object.freeze([555, 1480, 2510]),
    lateralHz: Object.freeze([360, 1000, 2740]),
    lateralExtraHops: 2,
  }),
  weakAfterNgK: Object.freeze({ riseHops: 5, onsetAttenuationDb: 28 }),
  minHz: 70,
  maxHz: 850,
  sibilantShelfDb: -1.3,
  sibilantShelfHz: 6500,
  sibilantTransitionHz: 2300,
});
