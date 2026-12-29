// English words → phone events → acoustic frames on the AKINA clock.
// The caller compiles these shaped frames with the shared FS01 compiler.
import { FrameOp, REF_F0_HZ, toGenesisFrame } from "../operators/algebra.mjs";
import { VesselOp } from "../operators/vessel.mjs";
import { articulate } from "./instrument.mjs";
import { planEnglish } from "./prosody.mjs";
import { articulation as rule, sourcePitchHz, enStyle } from "./settings.mjs";

const clamp = (x,lo,hi) => Math.min(hi, Math.max(lo,x));
const role = e => e.stress != null ? "nucleus" :
  ["Y","R","L","W","N","M","NG"].includes(e.phone) ? "sonorant" : "obstruent";

// Condition acoustic targets on neighboring phones before retiming them.
function junction(events, i) {
  const e=events[i], before=events[i-1], after=events[i+1];
  // Distinguish FOOT from GOOSE before dark /l/ without inserting a vowel.
  const c=rule.footBeforeDarkL;
  if(e.phone==="UH" && after?.phone==="L" && after.isCoda && after.wordIndex===e.wordIndex)
    return {targetHz:c.vowelHz, cue:"UH before dark L"};
  if(e.phone==="L" && e.isCoda && before?.phone==="UH" && before.wordIndex===e.wordIndex)
    return {targetHz:c.lateralHz, extraHops:c.lateralExtraHops, cue:"dark L after UH"};
  // Allow a gradual weak-vowel attack after the nasal + stop sequence.
  // Preserve the nucleus and the one release of /k/. Do not cross rests.
  const nasal=events[i-2];
  if(e.stress===0 && before?.isCoda && before.phone==="K" && nasal?.phone==="NG" &&
     nasal.wordIndex===before.wordIndex && e.wordIndex!==before.wordIndex) {
    const {riseHops,onsetAttenuationDb}=rule.weakAfterNgK;
    return {extraHops:riseHops,riseHops,onsetAttenuationDb,cue:"NG K into weak vowel"};
  }
  return {};
}

function cueTrace(e) {
  const detail = e.riseHops ? "rise from −"+e.onsetAttenuationDb+" dB" : e.targetHz.join("/")+" Hz";
  return e.cue+" · "+detail+(e.extraHops?" · +"+10*e.extraHops+" ms":"");
}

// Stretch the phone spans before articulation, so releases and transitions are
// generated once at their new times. Silence stays silence, never a dummy vowel.
function timed(events, v) {
  let lo=0;
  const final=new Set();
  for(let i=events.length-1, seen=false; i>=0; --i) {
    if(events[i].phone==="SIL") seen=false;
    else if(!seen && events[i].stress!=null) { final.add(i); seen=true; }
  }
  return events.flatMap((e,i)=>{
    const pause=e.phone==="SIL", n=e.hi-e.lo;
    const scale=e.fixed ? 1 : v.durationScale({role:role(e),isFinalNucleus:final.has(i),
      isPause:pause,isEdgePad:i===0||i===events.length-1});
    const shape=junction(events,i);
    const len=(shape.extraHops??0)+Math.max(pause?1:e.stress!=null?rule.nucleusMinHops:rule.consonantMinHops,Math.round(n*scale));
    const hi=lo+len;
    if(!Number.isSafeInteger(hi) || hi>rule.maxSeconds*100)
      throw RangeError("Split text into phrases under " + rule.maxSeconds + " seconds");
    const hz=pause?undefined:Array.from({length:len},(_,j)=>{
      const t=clamp((j+.5)*n/len-.5,0,n-1), k=Math.floor(t);
      return e.hz[k]+(e.hz[Math.min(k+1,n-1)]-e.hz[k])*(t-k);
    });
    const part={...e,...shape,lo,hi,hz};lo=hi;
    if (!e.separate || !rule.stressedBoundaryHops) return [part];
    // Treat this edge as a short rest for articulation. The next word
    // keeps its existing intonation, but starts its own vessel envelope.
    lo+=rule.stressedBoundaryHops;
    return [part,{phone:"SIL",lo:hi,hi:lo,wordIndex:-1}];
  });
}

// Map the 141 lanes to the existing FrameOp state. The aperiodicity lanes
// are amplitudes, whereas the operator's sigma coordinates are power shares.
function pour(fr,e,v,t) {
  const {row,hz}=fr;
  const state=FrameOp.setEnv129(row.slice(0,129)).apply();
  const unvoiced=row[129]===1 && row[130]===1;
  const shaped=v.frameOpAt(t,role(e)).apply({...state,
    st:12*Math.log2(hz/REF_F0_HZ),levelDb:row[140],
    body:row.slice(134,140),sigma:row.slice(129,134).map(a=>a*a)});
  const out=toGenesisFrame(shaped);
  out.hz=clamp(out.hz,rule.minHz,rule.maxHz);
  if(unvoiced) out.row.fill(1,129,134);
  if(["S","SH","Z","ZH","CH","JH"].includes(e.phone)) {
    for(let k=0;k<129;k++) out.row[k]+=rule.sibilantShelfDb*
      clamp((k*93.75-rule.sibilantShelfHz)/rule.sibilantTransitionHz,0,1);
  }
  return out;
}

function realizeEnglish(events,plan,v) {
  const frames=articulate(events,{coupling:1+0.25*Math.tanh(v.coarticulationLogit)});
  let end=0;
  for (let i=0;i<events.length;i=end) {
    if(events[i].phone==="SIL"){end=i+1;continue}
    end=i+1;
    while(end<events.length && events[end].phone!=="SIL")end++;
    const lo=events[i].lo, span=events[end-1].hi-lo;
    for(let j=i;j<end;j++){
      const e=events[j],w=plan.words[e.wordIndex];
      e.word=w.word;
      e.source=w.source;
      for(let k=e.lo;k<e.hi;k++) frames[k]=pour(frames[k],e,v,(k-lo+.5)/span);
    }
  }
  return frames;
}

// The initial plan lives on the neutral clock. Publish only the times that
// reach the compiler, including the vessel's tempo and any inserted rests.
function describe(events, frames, words, v) {
  const rows = [];
  for (const e of events) {
    if (e.phone === "SIL") continue;
    const w = words[e.wordIndex];
    if (rows.at(-1)?.wordIndex !== e.wordIndex) w.lo = e.lo;
    w.hi = e.hi;
    let sum = 0, count = 0;
    for (let i = e.lo; i < e.hi; i++) {
      const fr = frames[i];
      if (!Number.isFinite(fr.hz) || !fr.row.every(Number.isFinite))
        throw RangeError("Invalid acoustic frame at hop " + i);
      if (fr.row[129] < 0.65) { sum += fr.hz; count++; }
    }
    const hz = count ? Math.round(sum / count) : 0;
    const rules = [
      e.emphasis ? "focus" : e.reduced ? "weak" : e.isCoda ? "coda" : role(e),
      "formants ×" + Number(v.lambda.toFixed(3)),
      hz ? "shift " + Number(v.pitchMeanSt.toFixed(3)) + " st" : "air",
    ];
    if (e.cue) rules.push(cueTrace(e));
    if (e.separate) rules.push("gap " + rule.stressedBoundaryHops * 10 + " ms");
    rows.push({
      word: e.word, wordIndex: e.wordIndex, source: e.source,
      phone: e.phone, stress: e.stress, startMs: e.lo * 10,
      durationMs: (e.hi - e.lo) * 10, rule: rules.join(" · "), hz,
    });
  }
  return rows;
}

/**
 * Prepare an English utterance without rendering or I/O. Supply a VesselOp
 * to use the caller's voice. Word indices, including focus, start at zero.
 * The optional pronunciation map and trace options go directly to readEnglish.
 */
export function planEnglishSpeech(text, {
  vessel = new VesselOp(), pitch = sourcePitchHz, style = enStyle, ...options
} = {}) {
  if (typeof text !== "string" || !text.trim() || text.length > 500)
    throw RangeError("Enter 1–500 English characters.");
  if (!(vessel instanceof VesselOp)) throw TypeError("Expected a VesselOp voice.");
  const plan = planEnglish(text, { ...options, pitch, style });
  const events = timed(plan.events, vessel);
  const frames = realizeEnglish(events, plan, vessel);
  const { words, phrases } = plan;
  const rows = describe(events, frames, words, vessel);
  if (!rows.length) throw Error("No English phones");
  for (const p of phrases) {
    const next = words[p.last + 1];
    p.pauseMs = next ? (next.lo - words[p.last].hi) * 10 : 0;
  }
  const estimated = [...new Set(words.filter(w => w.source === "guess")
    .map(w => w.word.toLowerCase()))];
  return { frames, events, words, phrases, style: plan.style, rows, estimated };
}
