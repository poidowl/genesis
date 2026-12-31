// The AKINA compiler owns planning and DM02. Keep the historical desk API.
import { generate } from "../../akina/neon/algebra.mjs";
import { encode8, instrument } from "../../akina/neon/score.mjs";
import sparkless from "../on_air/sparkless.cjs";
import { projectFs01_132 as encode132 } from "../operators/fs01.mjs";

export { generate, encode8, instrument, encode132 };

export function synthesize(text, model, params = {}) {
  const { frames, events } = generate(text, model, params);
  const code = encode132(frames),
    dm = encode8(frames);
  const audio = sparkless(code, { glottalDepth: 0, plosiveGuard: false, residualScale: 1 });
  return { frames, events, code, dm, audio };
}
