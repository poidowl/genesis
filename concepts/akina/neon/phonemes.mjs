// MIT, poidowl/TTS-LABO Neon 32bb2e4. Shared phoneme coordinates and kana reader.
// Canonical minimal phoneme gestures (ONLY textbook IPA vocal-tract coordinates — zero EQ!)
// Unvoiced 4-bit manner nibbles (round(constr*15)): 14..15 plosive, 11..13 affricate, 8..10 fricative, 4..7 aspirate, 0..3 exhale
export const GESTURES = Object.freeze({
  a:  Object.freeze({ f1: 950, f2: 1710, f3: 3200, nasal: 0.00, constr: 0.00, place: 0.30 }),
  i:  Object.freeze({ f1: 475, f2: 3060, f3: 3680, nasal: 0.00, constr: 0.00, place: 0.90 }),
  u:  Object.freeze({ f1: 485, f2: 2050, f3: 3080, nasal: 0.00, constr: 0.00, place: 0.25 }),
  e:  Object.freeze({ f1: 720, f2: 2790, f3: 3420, nasal: 0.00, constr: 0.00, place: 0.78 }),
  o:  Object.freeze({ f1: 650, f2: 1180, f3: 2780, nasal: 0.00, constr: 0.00, place: 0.15 }),
  N:  Object.freeze({ f1: 350, f2: 1380, f3: 2850, nasal: 0.85, constr: 0.15, place: 0.35 }),
  m:  Object.freeze({ f1: 305, f2: 1180, f3: 2880, nasal: 0.96, constr: 0.25, place: 0.05 }),
  n:  Object.freeze({ f1: 455, f2: 1920, f3: 3150, nasal: 0.45, constr: 0.12, place: 0.70 }),
  g:  Object.freeze({ f1: 645, f2: 2280, f3: 3380, nasal: 0.00, constr: 0.34, place: 0.42 }),
  d:  Object.freeze({ f1: 390, f2: 2240, f3: 3260, nasal: 0.00, constr: 0.62, place: 0.70 }),
  b:  Object.freeze({ f1: 360, f2: 1180, f3: 2880, nasal: 0.00, constr: 0.78, place: 0.08 }),
  r:  Object.freeze({ f1: 430, f2: 2450, f3: 3420, nasal: 0.00, constr: 0.55, place: 0.70 }),
  k:  Object.freeze({ f1: 420, f2: 2050, f3: 3150, nasal: 0.00, constr: 1.00, place: 0.40 }),
  t:  Object.freeze({ f1: 380, f2: 2260, f3: 3280, nasal: 0.00, constr: 1.00, place: 0.73 }),
  p:  Object.freeze({ f1: 360, f2: 1250, f3: 2900, nasal: 0.00, constr: 1.00, place: 0.13 }),
  ch: Object.freeze({ f1: 340, f2: 2780, f3: 3480, nasal: 0.00, constr: 0.80, place: 0.80 }),
  ts: Object.freeze({ f1: 340, f2: 2300, f3: 3320, nasal: 0.00, constr: 0.80, place: 0.93 }),
  s:  Object.freeze({ f1: 340, f2: 2340, f3: 3320, nasal: 0.00, constr: 0.60, place: 0.93 }),
  sh: Object.freeze({ f1: 340, f2: 2780, f3: 3480, nasal: 0.00, constr: 0.60, place: 0.80 }),
  f:  Object.freeze({ f1: 400, f2: 1650, f3: 3050, nasal: 0.00, constr: 0.60, place: 0.13 }),
  h:  Object.freeze({ f1: 480, f2: 1960, f3: 3200, nasal: 0.00, constr: 0.33, place: 0.20 }),
  br: Object.freeze({ f1: 520, f2: 1750, f3: 2950, nasal: 0.00, constr: 0.13, place: 0.20 }),
  y:  Object.freeze({ f1: 410, f2: 2860, f3: 3560, nasal: 0.00, constr: 0.00, place: 0.88 }),
  w:  Object.freeze({ f1: 440, f2: 1120, f3: 2820, nasal: 0.00, constr: 0.00, place: 0.12 }),
  z:  Object.freeze({ f1: 380, f2: 2300, f3: 3320, nasal: 0.00, constr: 0.58, place: 0.94 }),
  j:  Object.freeze({ f1: 380, f2: 2760, f3: 3480, nasal: 0.00, constr: 0.58, place: 0.84 }),
  v:  Object.freeze({ f1: 380, f2: 1220, f3: 2900, nasal: 0.00, constr: 0.53, place: 0.13 }),
});

const KANA_MAP = Object.freeze({
  あ:["a"],い:["i"],う:["u"],え:["e"],お:["o"],か:["k","a"],き:["k","i"],く:["k","u"],け:["k","e"],こ:["k","o"],
  さ:["s","a"],し:["sh","i"],す:["s","u"],せ:["s","e"],そ:["s","o"],た:["t","a"],ち:["ch","i"],つ:["ts","u"],て:["t","e"],と:["t","o"],
  な:["n","a"],に:["n","i"],ぬ:["n","u"],ね:["n","e"],の:["n","o"],は:["h","a"],ひ:["h","i"],ふ:["h","u"],へ:["h","e"],ほ:["h","o"],
  ま:["m","a"],み:["m","i"],む:["m","u"],め:["m","e"],も:["m","o"],や:["y","a"],ゆ:["y","u"],よ:["y","o"],
  ら:["r","a"],り:["r","i"],る:["r","u"],れ:["r","e"],ろ:["r","o"],わ:["w","a"],を:["o"],ん:["N"],
  が:["g","a"],ぎ:["g","i"],ぐ:["g","u"],げ:["g","e"],ご:["g","o"],ざ:["z","a"],じ:["j","i"],ず:["z","u"],ぜ:["z","e"],ぞ:["z","o"],
  だ:["d","a"],ぢ:["j","i"],づ:["z","u"],で:["d","e"],ど:["d","o"],ば:["b","a"],び:["b","i"],ぶ:["b","u"],べ:["b","e"],ぼ:["b","o"],
  ぱ:["p","a"],ぴ:["p","i"],ぷ:["p","u"],ぺ:["p","e"],ぽ:["p","o"],
  きゃ:["k","y","a"],きゅ:["k","y","u"],きょ:["k","y","o"],しゃ:["sh","a"],しゅ:["sh","u"],しょ:["sh","o"],
  ちゃ:["ch","a"],ちゅ:["ch","u"],ちょ:["ch","o"],にゃ:["n","y","a"],にゅ:["n","y","u"],にょ:["n","y","o"],
  ひゃ:["h","y","a"],ひゅ:["h","y","u"],ひょ:["h","y","o"],みゃ:["m","y","a"],みゅ:["m","y","u"],みょ:["m","y","o"],
  りゃ:["r","y","a"],りゅ:["r","y","u"],りょ:["r","y","o"],ぎゃ:["g","y","a"],ぎゅ:["g","y","u"],ぎょ:["g","y","o"],
  じゃ:["j","a"],じゅ:["j","u"],じょ:["j","o"],びゃ:["b","y","a"],びゅ:["b","y","u"],びょ:["b","y","o"],
  ぴゃ:["p","y","a"],ぴゅ:["p","y","u"],ぴょ:["p","y","o"],
  きぇ:["k","y","e"],ぎぇ:["g","y","e"],にぇ:["n","y","e"],ひぇ:["h","y","e"],
  みぇ:["m","y","e"],りぇ:["r","y","e"],びぇ:["b","y","e"],ぴぇ:["p","y","e"],
  ぢゃ:["j","a"],ぢゅ:["j","u"],ぢぇ:["j","e"],ぢょ:["j","o"],
  くぁ:["k","w","a"],くぃ:["k","w","i"],くぇ:["k","w","e"],くぉ:["k","w","o"],
  ぐぁ:["g","w","a"],ぐぃ:["g","w","i"],ぐぇ:["g","w","e"],ぐぉ:["g","w","o"],
  ふぁ:["f","a"],ふぃ:["f","i"],ふぇ:["f","e"],ふぉ:["f","o"],てぃ:["t","i"],でぃ:["d","i"],とぅ:["t","u"],どぅ:["d","u"],
  すぃ:["s","i"],ずぃ:["z","i"],
  しぇ:["sh","e"],じぇ:["j","e"],ちぇ:["ch","e"],つぁ:["ts","a"],つぃ:["ts","i"],つぇ:["ts","e"],つぉ:["ts","o"],
  ゔぁ:["v","a"],ゔぃ:["v","i"],ゔ:["v","u"],ゔぇ:["v","e"],ゔぉ:["v","o"],うぃ:["w","i"],うぇ:["w","e"],うぉ:["w","o"],
});

const KANJI_RULES = (
  "今日:きょう|明日:あした|昨日:きのう|一緒:いっしょ|天気:てんき|元気:げんき|綺麗:きれい|" +
  "静か:しずか|温か:あたたか|暖か:あたたか|夜空:よぞら|夕方:ゆうがた|湖:みずうみ|木の葉:きのは|" +
  "分身局:ぶんしんきょく|寿司:すし|刺身:さしみ|餡パン:あんぱん|蜜柑:みかん|本当:ほんとう|" +
  "時間:じかん|言葉:ことば|音楽:おんがく|世界:せかい|先生:せんせい|学校:がっこう|電車:でんしゃ|" +
  "電話:でんわ|部屋:へや|散歩:さんぽ|お茶:おちゃ|空:そら|海:うみ|山:やま|川:かわ|雨:あめ|雪:ゆき|" +
  "花:はな|星:ほし|月:つき|風:かぜ|水:みず|木:き|葉:は|目:め|耳:みみ|口:くち|手:て|足:あし|" +
  "声:こえ|音:おと|心:こころ|人:ひと|子:こ|私:わたし|僕:ぼく|君:きみ|皆:みんな|今:いま|朝:あさ|" +
  "昼:ひる|夜:よる|春:はる|夏:なつ|秋:あき|冬:ふゆ|本:ほん|歌:うた|話:はなし|喋:しゃべ|遊:あそ|" +
  "眠:ねむ|読:よ|食べ:たべ|食:た|飲み:のみ|飲:の|見:み|聞:き|行:い|来:く|帰:かえ|言:い|思:おも|" +
  "知:し|出:で|入:はい|待:ま|持:も|買:か|書:か|作:つく|走:はし|歩:ある|笑:わら|光:ひか|降:ふ|" +
  "吹:ふ|揺:ゆ|晴:は|良:い|好:す|大:おお|小:ちい|新:あたら|高:たか|長:なが|早:はや|速:はや|" +
  "多:おお|少:すく|白:しろ|黒:くろ|赤:あか|青:あお|楽:たの|嬉:うれ|優:やさ|可愛:かわい|日:ひ"
).split("|").map((p) => p.split(":")).sort((a, b) => b[0].length - a[0].length);

function normalizeJa(text) {
  let s = String(text ?? "").trim();
  if (!s) return "";
  for (const [k, v] of KANJI_RULES) if (s.includes(k)) s = s.replaceAll(k, v);
  return s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

export function kanaToMoras(text) {
  const s = normalizeJa(text);
  if (!s) return [];
  const moras = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "、" || ch === "," || /\s/.test(ch)) moras.push({ type: "pause", kind: "comma" });
    else if (ch === "。" || ch === "." || ch === "！" || ch === "!" || ch === "？" || ch === "?")
      moras.push({ type: "pause", kind: "sent", question: ch === "？" || ch === "?" });
    else if (ch === "ー") { if (moras.at(-1)?.type === "mora") moras.at(-1).long = true; }
    else if (ch === "'" || ch === "’") { if (moras.at(-1)?.type === "mora") moras.at(-1).acc = true; }
    else if (ch === "っ") moras.push({ type: "sokuon" });
    else if (ch === "・") moras.push({ type: "bound" });
    else {
      const pair = s.slice(i, i + 2);
      if (KANA_MAP[pair]) { moras.push({ type: "mora", k: pair, syms: [...KANA_MAP[pair]] }); i++; }
      else if (KANA_MAP[ch]) moras.push({ type: "mora", k: ch, syms: [...KANA_MAP[ch]] });
    }
  }
  return moras;
}
