import { vocabulary } from "./lexicon.mjs";

const phone = /^(?:[BDFGKLMNPRSTVWYZ]|CH|DH|HH|JH|NG|SH|TH|ZH|(?:AA|AE|AH|AO|AW|AY|EH|ER|EY|IH|IY|OW|OY|UH|UW)[012])$/;
const vowel = (p) => /[012]$/.test(p);
const fold = (word) => word.toLowerCase().replaceAll("’", "'");

/** Parse CMUdict format, accepting either case and keeping the first reading. */
export function parseCMU(text) {
  const entries = new Map();
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    const row = line.replace(/\s*#.*$/, "").trim();
    if (!row || row.startsWith(";;;")) continue;
    const [spelling, ...phones] = row.split(/\s+/);
    const key = fold(spelling).replace(/\(\d+\)$/, "");
    if (!phones.length || !phones.every((p) => phone.test(p)))
      throw new Error(`Invalid CMU pronunciation on line ${i + 1}: ${row}`);
    if (!entries.has(key)) entries.set(key, phones);
  }
  return entries;
}

const lexicon = parseCMU(vocabulary);
const small = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const tens = "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const scales = ["", "thousand", "million", "billion"];

function cardinal(n) {
  if (n < 20) return [small[n]];
  if (n < 100) return [tens[Math.floor(n / 10)], ...(n % 10 ? [small[n % 10]] : [])];
  const scale = n < 1000 ? 0 : Math.floor(Math.log10(n) / 3);
  const divisor = scale ? 1000 ** scale : 100;
  return [...cardinal(Math.floor(n / divisor)), scales[scale] || "hundred", ...(n % divisor ? cardinal(n % divisor) : [])];
}

function numberPhones(key) {
  const [whole, fraction] = key.replace(/[-,]/g, "").split(".");
  const digits = (s) => [...s].map((d) => small[d]);
  const words = /^0\d/.test(whole) || whole.length > 12 ? digits(whole) : cardinal(Number(whole));
  if (key.startsWith("-")) words.unshift("minus");
  if (fraction) words.push("point", ...digits(fraction));
  return words.flatMap((w) => lexicon.get(w));
}

// Keep punctuation on the preceding token. A line wrap within a paragraph
// is whitespace and a blank line is a break.
function tokenize(text) {
  const tokens = [];
  const pattern = /[A-Za-z]+(?:['’][A-Za-z]+)*|(?:(?<!\w)-)?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\n[ \t]*\n|\S/gu;
  for (const [word] of text.replace(/\r\n?/g, "\n").matchAll(pattern)) {
    if (/^(?:[a-z]|-?\d)/i.test(word)) {
      tokens.push({ word, key: fold(word), after: "" });
    } else if (!/^[.,:;?!…—–\n'"“”‘’()[\]{}-]/u.test(word)) {
      throw new Error(`Unsupported English character: ${word}`);
    } else if (tokens.length) {
      const prev = tokens.at(-1);
      if (/[.?!]/.test(word)) prev.after = word;
      else if (word === "…") prev.after = ".";
      else if (!prev.after && /[,;:—–\n]/.test(word)) prev.after = word[0];
    }
  }
  return tokens;
}

// Local cues only. Ambiguous cases without a cue use the usual base form.
function context(tokens, i) {
  const { key, after } = tokens[i];
  const prev = tokens[i - 1]?.after ? "" : tokens[i - 1]?.key;
  const next = after ? "" : tokens[i + 1]?.key;
  if (key === "record" || key === "present") {
    const verb = /^(to|i|we|you|they|can|could|will|would|should|must|please|do|let's)$/.test(prev);
    if (key === "record") return verb ? "R IH0 K AO1 R D" : "R EH1 K ER0 D";
    return verb ? "P R IH0 Z EH1 N T" : "P R EH1 Z AH0 N T";
  }
  if (key === "live") {
    const adj = /^(a|the|are|is|was|were|go|going|it's|we're)$/.test(prev)
      || /^(show|concert|music|broadcast|stream|radio)$/.test(next);
    return adj ? "L AY1 V" : "L IH1 V";
  }
  if (key === "read") {
    if (/^(have|has|had|already|yesterday|i've|we've|they've|you've)$/.test(prev)) return "R EH1 D";
    for (let j = i; j < Math.min(tokens.length, i + 6) && !tokens[j].after; j++)
      if (tokens[j + 1]?.key === "yesterday") return "R EH1 D";
    return "R IY1 D";
  }
}

function sEnding(last) {
  if (["S", "Z", "SH", "ZH", "CH", "JH"].includes(last)) return ["IH0", "Z"];
  return ["P", "T", "K", "F", "TH"].includes(last) ? ["S"] : ["Z"];
}

function pastEnding(last) {
  if (last === "T" || last === "D") return ["IH0", "D"];
  return ["P", "K", "F", "TH", "S", "SH", "CH"].includes(last) ? ["T"] : ["D"];
}

function derive(key, lookup) {
  const match = /^(.+?)(n't|'s|'m|'ve|'ll|'re|'d|s|ed|ing)$/.exec(key);
  if (!match) return;
  const [, base, suffix] = match;
  const stems = [base];
  if (suffix === "s" && base.endsWith("e")) stems.push(base.slice(0, -1));
  if (key.endsWith("ies") || key.endsWith("ied")) stems.push(key.slice(0, -3) + "y");
  if (suffix === "ed" || suffix === "ing") {
    stems.push(base + "e");
    if (/(.)\1$/.test(base)) stems.push(base.slice(0, -1));
  }
  const root = stems.map(lookup).find(Boolean);
  if (!root) return;
  const last = root.at(-1);
  const ending = {
    s: sEnding(last), "'s": sEnding(last), ed: pastEnding(last), ing: ["IH0", "NG"],
    "'m": ["M"], "'ve": ["V"], "'ll": ["L"], "'re": ["R"], "'d": ["D"], "n't": ["AH0", "N", "T"],
  };
  return [...root, ...ending[suffix]];
}

const letters = [
  "EY1", "B IY1", "S IY1", "D IY1", "IY1", "EH1 F", "JH IY1", "EY1 CH", "AY1",
  "JH EY1", "K EY1", "EH1 L", "EH1 M", "EH1 N", "OW1", "P IY1", "K Y UW1",
  "AA1 R", "EH1 S", "T IY1", "Y UW1", "V IY1", "D AH1 B AH0 L Y UW0", "EH1 K S", "W AY1", "Z IY1",
];
const spell = (key) => [...key].flatMap((c) => letters[c.charCodeAt(0) - 97].split(" "));

// Approximate grapheme-to-phone fallback. Scan longest groups first,
// assign stress to the first nucleus, and preserve consonant clusters.
// Hand-authored English grapheme rules. No external pronunciation dictionary.
// The scanner emits ARPAbet with stress. Rules are ordered; the first match wins.
// Unknown spellings remain "guess" in the caller's visible trace.
const ownVowels = {a:"AE",e:"EH",i:"IH",o:"AA",u:"AH",y:"IH"};
const ownLong = {a:"EY",e:"IY",i:"AY",o:"OW",u:"UW",y:"AY"};
const ownConsonants = {b:"B",c:"K",d:"D",f:"F",g:"G",h:"HH",j:"JH",k:"K",l:"L",m:"M",n:"N",p:"P",q:"K",r:"R",s:"S",t:"T",v:"V",w:"W",x:"K S",z:"Z"};
// Explicit spelling patterns; not a lookup over a list of words.
const ownPatterns = [
 ["ture$","CH ER0"], ["sure$","ZH ER0"], ["tion$","SH AH0 N"], ["sion$","ZH AH0 N"],
 ["cian$","SH AH0 N"], ["tial$","SH AH0 L"], ["cial$","SH AH0 L"],
 ["cious$","SH AH0 S"], ["tious$","SH AH0 S"], ["ious$","IY AH0 S"], ["ous$","AH0 S"],
 ["less$","L AH0 S"], ["ness$","N AH0 S"], ["ment$","M AH0 N T"], ["ful$","F AH0 L"],
 ["able$","AH0 B AH0 L"], ["ible$","AH0 B AH0 L"],
 ["^kn","N"], ["^wr","R"], ["^gn","N"], ["^ps","S"], ["mb$","M"],
 ["eigh","EY"], ["igh","AY"], ["tch","CH"], ["dge","JH"], ["sch","S K"],
 ["sh","SH"], ["ch","CH"], ["th","TH"], ["ph","F"], ["wh","W"], ["ck","K"], ["qu","K W"],
 ["nk","NG K"], ["ng(?=e$|er$|es$)","N JH"], ["ng","NG"], ["gh$",""], ["gh(?=[^aeiouy])",""],
 ["air","EH R"], ["ear","IY R"], ["eer","IY R"], ["are$","EH R"], ["ore$","AO R"],
 ["war","W AO R"], ["ar","AA R"], ["or","AO R"], ["er","ER"], ["ir","ER"], ["ur","ER"],
 ["ee","IY"], ["ea","IY"], ["ai","EY"], ["ay","EY"], ["oa","OW"], ["oe$","OW"], ["oi","OY"], ["oy","OY"],
 ["au","AO"], ["aw","AO"], ["oo","UW"], ["ew","UW"], ["ue$","UW"],
 ["ou","AW"], ["ow$","OW"], ["ow","AW"], ["ei","EY"], ["ie$","AY"],
].map(([pattern,sounds])=>({pattern:new RegExp(pattern.startsWith("^")?pattern:"^(?:"+pattern+")"),sounds}));
const ownNucleus=/^(AA|AE|AH|AO|AW|AY|EH|ER|EY|IH|IY|OW|OY|UH|UW)$/;
function ownRaw(key){
  const result=[];
  let i=0;
  const hasVowel=()=>result.some(p=>ownNucleus.test(p)||/[012]$/.test(p));
  while(i<key.length){
    const c=key[i], next=key[i+1]||"", rest=key.slice(i);
    let width=1,sounds;
    // The initial-silent patterns are only valid at the word boundary.
    for(const r of ownPatterns){
      if(i!==0 && ["^kn","^wr","^gn","^ps"].includes(r.pattern.source)) continue;
      const m=r.pattern.exec(rest);
      if(m){
        if(/^(able|ible|ous|ious|ness|less|ment|ful)$/.test(m[0]) && !hasVowel())continue;
        width=m[0].length;sounds=r.sounds;break
      }
    }
    if(sounds===undefined){
      if(c==="e" && !next && hasVowel()) {sounds="";}
      else if(c==="o" && !next && hasVowel()) sounds="OW0";
      else if(c==="y" && !next) sounds=hasVowel()?"IY0":"AY";
      else if(c==="y" && /^[aeiou]/.test(next) && !hasVowel()) sounds="Y";
      else if(c==="c" && /^[eiy]$/.test(next)) sounds="S";
      else if(c==="g" && /^[eiy]$/.test(next)) sounds="JH";
      else if(c==="s" && i>0 && /^[aeiouy]$/.test(key[i-1]) && /^[aeiouy]$/.test(next)) sounds="Z";
      else if(c==="l" && rest==="le" && hasVowel()) {sounds="AH0 L";width=2;}
      else if(ownVowels[c]){
        const magic=/^[aeiouy][^aeiouy]e$/.test(rest)||/^[aeiouy][^aeiouy]le$/.test(rest);
        const open=/^[aeiouy][^aeiouy][aeiouy]/.test(rest) && !(i>0 && hasVowel()) && !/ic$/.test(key);
        const suffix=c==="a"&&/^(ation|ange|amous)$/.test(rest);
        sounds=magic||open||suffix?ownLong[c]:ownVowels[c];
        if(sounds==="UW" && /[bmpfvkhg]/.test(key[i-1]||""))sounds="Y UW";
      }else {
        sounds=ownConsonants[c]??"";
        if(next===c)width=2;
      }
    }
    if(sounds)result.push(...sounds.split(" "));
    i+=width;
  }
  return result;
}
function ownStress(phones,key){
  let nuclei=phones.map((p,i)=>ownNucleus.test(p)?i:-1).filter(i=>i>=0);
  if(!nuclei.length)return phones;
  const endStress=/(ate|ize|ise|ify)$/.test(key) && nuclei.length>2;
  const penult=/(ity|ic|ical|graphy|logy)$/.test(key);
  const suffix=/(tion|sion|cian|tial|cial|cious|tious|ious)$/.test(key);
  let primary=endStress||penult?Math.max(0,nuclei.length-2):suffix?Math.max(0,nuclei.length-1):0;
  // A reduced suffix with stress 0 does not participate in the stress count.
  return phones.map((p,i)=>ownNucleus.test(p)?p+(i===nuclei[primary]?"1":"0"):p);
}
function ownGuess(key){
  key=key.replace(/[^a-z]/g,"");
  // Productive -ing and -ed: spelling changes at the morpheme boundary.
  const m=/^([a-z]{3,}?)(ing|ed)$/.exec(key);
  if(m && /[aeiouy]/.test(m[1])){
    let stem=m[1]; const doubled=/([^aeiouy])\1$/.test(stem);
    if(doubled)stem=stem.slice(0,-1);
    else if(/^[^aeiouy]*[aeiou][^aeiouy]$/.test(stem)||/^a[^aeiouy][aeiou][^aeiouy]$/.test(stem))stem+="e";
    let base=ownStress(ownRaw(stem),stem);
    if(/^a[^aeiouy][aeiou][^aeiouy]e$/.test(stem)) {
      const at=base.findIndex(p=>/[012]$/.test(p)); const next=base.findIndex((p,i)=>i>at&&/[012]$/.test(p));
      if(at>=0&&next>=0){base[at]="AH0";base[next]=base[next].replace(/[012]$/,"1");}
    }
    if(base.some(p=>/[012]$/.test(p))){
      const tail=m[2]==="ing"?["IH0","NG"]:pastEnding(base.at(-1));
      return [...base,...tail];
    }
  }
  const plural=/^(.+?)(es|s)$/.exec(key);
  if(plural && /[aeiouy]/.test(plural[1]) && plural[1].length>=3 && !/(ss|us|is)$/.test(key)){
    let stem=plural[1], suffix=plural[2];
    if(suffix==="es" && !/(s|x|ch|sh|z)$/.test(stem))stem+="e";
    if(suffix==="s" || /(s|x|ch|sh|z|e)$/.test(stem)){
      const base=ownStress(ownRaw(stem),stem);
      if(base.some(vowel))return [...base,...sEnding(base.at(-1))];
    }
  }
  const out=ownStress(ownRaw(key),key);
  return out.some(vowel)?out:spell(key);
}
const guess = ownGuess;

/** Return one inspectable pronunciation per spoken token. Strict mode
 * rejects unknown spellings instead of applying the approximate rules.
 * Pass an edited Set of normalized dictionary keys to pin those readings
 * even where local context would normally override a dictionary entry. */
export function readEnglish(text, { dictionary, edited, strict = false } = {}) {
  const tokens = tokenize(text);
  const lookup = (key) => dictionary?.get(key) ?? lexicon.get(key);
  const pinned = (key) => edited?.has(key) && dictionary?.has(key);
  const words = tokens.map(({ word, key, after }, i) => {
    const result = (source, phones) => {
      if (!phones.length || !phones.every((p) => phone.test(p)))
        throw new Error(`Invalid English pronunciation: ${word}`);
      return { word, phones, source, after };
    };
    if (pinned(key)) return result("cmu", [...dictionary.get(key)]);
    if (/^-?\d/.test(key)) return result("number", numberPhones(key));
    const special = context(tokens, i);
    if (special) return result("context", special.split(" "));
    const exact = lookup(key);
    if (exact) return result(dictionary?.has(key) ? "cmu" : "lexicon", [...exact]);
    if (/^[A-Z]{1,5}$/.test(word)) return result("letters", spell(key));
    const derived = derive(key, lookup);
    if (derived) return result("morphology", derived);
    if (strict) throw new Error(`Unknown English word: ${word}`);
    return result("guess", guess(key.replaceAll("'", "")));
  });
  for (const [i, { key, after }] of tokens.entries()) {
    if (key === "the" && !pinned(key) && !after && vowel(words[i + 1]?.phones[0])) {
      words[i].phones = ["DH", "IY0"];
      words[i].source = "context";
    }
  }
  return words;
}
