// Coordinates are relative to the actual consonant and vowel boundaries.
// Missing F0 observations remain null, never zero Hz.
const median = xs => {
  const a = xs.filter(Number.isFinite).sort((x,y) => x-y);
  const i = a.length >> 1;
  return a.length ? (a[i] + a[a.length-1-i]) / 2 : null;
};
const limit = (x, max) => Math.min(max, Math.max(-max, x));
const round = x => Math.round(x * 1000) / 1000;

function* morae(events) {
  const groups = new Map();
  let onset;
  for (const e of events) {
    if (e.group < 0) { onset = null; continue; }
    if (!/^[aiueoIUN]$/.test(e.symbol)) {
      onset = e.symbol === "cl" ? null : e;
      continue;
    }
    if (!groups.has(e.group)) groups.set(e.group, []);
    const c = onset?.group === e.group && onset.hi === e.lo ? onset : null;
    groups.get(e.group).push({ ...e, begin: c?.lo ?? e.lo });
    onset = null;
  }
  for (const run of groups.values()) {
    const fall = run.findIndex(e => e.acc);
    for (const [i,m] of run.entries()) {
      const zone = run.length === 1 ? "solo" : !i ? "start" : i === run.length-1 ? "end" : "middle";
      const tone = fall < 0 ? "unmarked" : i === fall ? "fall" : i > 0 && i < fall ? "high" : "low";
      const key = [m.mode, zone, tone].join("/");
      const context = [run[i-1]?.symbol ?? "#", m.symbol, run[i+1]?.symbol ?? "#"].join("-");
      const keys = [key + "/" + context, key, m.mode + "/" + zone, zone];
      yield { ...m, keys, points: [m.begin, (m.begin + m.lo)/2,
        ...[0,.25,.5,.75,1].map(t => m.lo + t*(m.hi-m.lo))] };
    }
  }
}

export function learn(clips) {
  const bins = new Map();
  for (const {events, pitchSt, db} of clips) {
    const active = i => db[i] > -55 && Number.isFinite(pitchSt[i]);
    const center = median(Array.from(pitchSt).filter((_,i) => active(i)));
    if (center === null) continue;
    for (const m of morae(events)) {
      const sample = (i, pitch) => {
        const start = i < 2 ? m.begin : m.lo, end = i < 2 ? m.lo : m.hi;
        if (end <= start) return null;
        const j = Math.min(end-1, Math.floor(m.points[i]));
        if (pitch) return active(j) ? limit(pitchSt[j]-center, 12) : null;
        return db[j] > -55 ? db[j] : null;
      };
      const st = m.points.map((_,i) => sample(i,true));
      if (!st.slice(2).some(Number.isFinite)) continue;
      const levels = m.points.map((_,i) => sample(i,false));
      // Centre the two parts separately to preserve consonant/vowel contrast.
      const gain = levels.map((x,i) => x === null ? null :
        limit(x - median(i < 2 ? levels.slice(0,2) : levels.slice(2)), 4));
      for (const key of m.keys) {
        if (!bins.has(key)) bins.set(key, []);
        bins.get(key).push({st,gain});
      }
    }
  }
  const rules = {};
  for (const [key, rows] of bins) {
    if (rows.length < 2) continue;
    const aggregate = field => rows[0][field].map((_,i) => {
      const values = rows.map(r => r[field][i]).filter(Number.isFinite);
      return values.length < 2 ? null : round(median(values));
    });
    const st = aggregate("st");
    if (st.slice(2).some(Number.isFinite)) rules[key] = { count: rows.length, st, gainDb: aggregate("gain") };
  }
  if (!Object.keys(rules).length) throw Error("Need repeated voiced contexts");
  return { schema: "genesis.mora.v1", rules };
}

export function shape(table, strength = 1) {
  if (table.schema !== "genesis.mora.v1" || !table.rules ||
      !Number.isFinite(strength) || strength < 0 || strength > 1) throw Error("Invalid contour settings");
  for (const row of Object.values(table.rules)) {
    for (const a of [row.st, row.gainDb]) {
      if (!Array.isArray(a) || a.length !== 7 || !a.every(x => x === null || Number.isFinite(x)))
        throw Error("Expected seven finite values or nulls");
    }
  }
  return (frames, events) => {
    if (!strength) return;
    const center = median(frames.filter(Boolean).map(f => f.hz));
    const targets = [];
    for (const m of morae(events)) {
      const rule = m.keys.map(k => table.rules[k]).find(Boolean);
      if (!rule || /[IU]/.test(m.symbol)) continue;
      for (let j = m.begin; j < m.hi; j++) {
        const t = j+.5;
        const i = m.points.findIndex(x => x > t);
        const fraction = (t-m.points[i-1]) / (m.points[i]-m.points[i-1]);
        const at = a => a[i-1] == null || a[i] == null ? null :
          a[i-1]*(1-fraction) + a[i]*fraction;
        const st = at(rule.st);
        const f = frames[j];
        if (st !== null) targets.push({ f, delta: limit(st,12) - 12*Math.log2(f.hz/center) });
        f.row[140] += strength * limit(at(rule.gainDb) ?? 0, 4);
      }
    }
    // Preserve mean log pitch and the exact original phone clock.
    const bias = targets.reduce((s,x) => s+x.delta, 0) / Math.max(1,targets.length);
    for (const { f, delta } of targets) f.hz *= 2 ** (strength * limit(delta-bias, 12) / 12);
  };
}
