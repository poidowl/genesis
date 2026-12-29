import { synthesizeEnglish, synthesizeJapanese, ENGLISH_SENTENCE } from "../speech.mjs";
import { voiceMenu, mixVoices } from "../voices.mjs";
import { VesselOp } from "../../operators/vessel.mjs";
import { LawBook } from "../../discovery/core.mjs";
import { encodeWav } from "../../../../src/wav.mjs";

const $ = id => document.getElementById(id);
const copy = {
  en: {
    offline:"Offline", title:"Type a line. Hear how it’s built.",
    intro:"Genesis turns written rules into speech. Play a line, then tap any word to hear it again.",
    line:"Your sentence", play:"Play", stop:"Stop", save:"Save WAV", reset:"Reset", voice:"Voice",
    listen:"Tap a word to replay", style:"Delivery", tweak:"Change a rule", ending:"Ending",
    endingHelp:"Change the ending, or try “planet” and switch vowel reduction on and off. Press Play to compare.",
    blend:"Mix two voices", mixHelp:"Adjust the share of the second voice, then press Play. Save the blend as a reusable voice file.",
    voiceSave:"Save voice", inside:"See the reading and rules", reading:"Pronunciation", shape:"Voice settings",
    wait:"Building the voice…", replay:"Play from this point", custom:"Custom line", invalid:"Enter an English sentence.",
    inspect:"Numbers on vowels show stress. 1 marks primary stress, 2 secondary, and 0 unstressed. The trace includes each word’s source and the timing of its sounds.",
    hint:"The first “record” is a verb. Stress falls on the second syllable. In “a record”, it moves to the first.",
    ok:"Underlined vowels carry primary stress. Tap a word to hear that part of the sentence.",
    guess:"Estimated from spelling", tap:"Play", hold:"Press Play to update the sound and reading.",
    fail:"Please check the text or voice settings.", empty:"Enter a line to begin.",
  },
  ja: {
    offline:"オフライン", title:"ことばを入れて、声の仕組みを聴く。",
    intro:"Genesis は規則から声を作ります。文を再生したら、下のかなを押して一拍ずつ聴いてみよう。",
    line:"せりふ", play:"再生", stop:"停止", save:"WAV 保存", reset:"最初に戻す", voice:"声",
    listen:"かなを押して聴き直す", jaStyle:"話し方", tweak:"発声の規則を変える", blend:"声を混ぜる",
    mixHelp:"もう一つの声をどれだけ混ぜるか決めて、再生。混ぜた声の設定は保存できます。",
    voiceSave:"声の設定を保存", inside:"読みと規則の中身を見る", reading:"読みと時間", shape:"声の設定",
    wait:"声を作っています…", replay:"ここから再生", custom:"自由入力", invalid:"かなで入力してください。",
    inspect:"原稿を読みへ、読みを音へ。音ごとに開始と終了を 10 ミリ秒単位で示します。規則の計算結果も確認できます。",
    hint:"「こんにちは」の最後の「は」を「わ」と読んでいます。「わ」を押すと、その一拍だけを再生します。",
    ok:"かなは実際の読みです。押すと、その一拍だけを切り出して再生します。",
    tap:"再生", hold:"再生すると、新しい読みと音が表示されます。",
    fail:"かなで書き直すか、規則の式を確認してください。", empty:"せりふを入れてください。",
  }
};
const examples = {
  en: [["Two readings", "I record a record."], ["Greeting", ENGLISH_SENTENCE],
       ["Weak vowels","The planet moves."], ["Question","Do you like it?"]],
  ja: [["あいさつ","こんにちは、じぇねしすです！"], ["問いかけ","あきなのこえ、きこえる？"],
       ["短い物語","さくらがさく、かぜがふく。"], ["ゆっくりと","ほしのひかり、すこしずつ、ちかづいてきたよ。"]],
};
const ruleNames = ["声の山", "疑問文の語尾", "母音の強さ", "子音の強さ", "子音の長さ",
                   "文末の長さ", "文の間", "音のつながり", "語尾の息"];
function optionList(el, pairs) {
  el.replaceChildren(...pairs.map(([value, label]) => new Option(label, value)));
}
function download(name, data, type = "application/json") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], {type}));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function slices(res) {
  if (res.lang === "en") return res.words;
  // Each mora ends with its nucleus. Keep repeated kana separate.
  const list = [];
  let unit;
  for (const e of res.events) {
    if (e.group < 0) { unit = null; continue; }
    if (!unit || unit.word !== e.kana) {
      unit = {word:e.kana || e.symbol, lo:e.lo, phones:[]};
      list.push(unit);
    }
    unit.hi = e.hi;
    unit.phones.push(e.symbol);
    if (["a","i","u","e","o","I","U","N","cl"].includes(e.symbol)) unit = null;
  }
  return list;
}

export function start(docs) {
  const anchor = VesselOp.fromJSON(docs["orphan.vessel"]);
  const builtins = voiceMenu(anchor, VesselOp.fromJSON(docs["hidamari.vessel"]));
  const defaultLaws = LawBook.fromJSON(docs["default.lawbook"]);
  const items = Object.keys(builtins).map(id => [id, id[0].toUpperCase()+id.slice(1).replaceAll("_"," ")]);
  for (const id of ["voice","to"]) optionList($(id), items);
  optionList($("style"), [["conversational","Conversational"],["lively","Lively"],
    ["reflective","Reflective"],["plain","Plain"]]);
  const drafts = {en:examples.en[0][1],ja:examples.ja[0][1]};
  let lang, dict, result, units = [], context, current, animation, ticket = 0, view = "trace";
  let timer, shown = -1;
  const canvas = $("wave");
  const pad = 0.01;
  const ctx = canvas.getContext("2d");
  let peaks;
  function draw(at = -1) {
    const width = Math.round(canvas.clientWidth * devicePixelRatio);
    const height = Math.round(canvas.clientHeight * devicePixelRatio);
    if (!width || !height) return;
    if (!peaks || canvas.width !== width || canvas.height !== height) {
      canvas.width = width; canvas.height = height;
      peaks = document.createElement("canvas");
      peaks.width = width; peaks.height = height;
      const c = peaks.getContext("2d");
      c.fillStyle = "#50736a";
      c.fillRect(0, height/2, width, 1);
      const pcm = result?.wav;
      if (pcm) {
        const stride = Math.max(2, Math.round(3*devicePixelRatio));
        c.fillStyle = "#9fecc9";
        for (let x = 0; x < width; x += stride) {
          let amp = 0;
          const end = Math.min(pcm.length, Math.floor((x+stride)*pcm.length/width));
          for (let i = Math.floor(x*pcm.length/width); i < end; i++) amp = Math.max(amp, Math.abs(pcm[i]));
          const size = Math.max(1, height * Math.sqrt(amp));
          c.fillRect(x, (height-size)/2, stride*.62, size);
        }
        c.fillStyle = "#b1e0cd44";
        for (const u of units) c.fillRect(width*u.lo*pad/result.durationSec, 0, 1, height);
      }
    }
    ctx.clearRect(0,0,width,height);
    ctx.drawImage(peaks,0,0);
    if (at >= 0 && result) {
      const x = width*at/result.durationSec;
      ctx.fillStyle = "#c0ffe728"; ctx.fillRect(0,0,x,height);
      ctx.fillStyle = "#ffca74"; ctx.fillRect(x,0,2*devicePixelRatio,height);
    }
    $("time").textContent = result ?
      (at >= 0 ? at.toFixed(2)+" / " : "") + result.durationSec.toFixed(2)+" s" : "—";
  }
  function status(text, error=false) {
    $("note").dataset.state = error ? "error" : "ok";
    $("status").textContent = text;
  }
  function message() {
    if (!result) return;
    const hint = result.text === examples[lang][0][1] ? dict.hint : dict.ok;
    const guessed = result.estimated;
    status(guessed?.length ? dict.guess+" · "+guessed.join(", ") : hint);
  }
  function highlight(index) {
    if (index === shown) return;
    const list = $("units");
    list.children[shown]?.setAttribute("aria-pressed","false");
    shown = index;
    const active = list.children[shown];
    if (!active) return;
    active.setAttribute("aria-pressed","true");
    const dy = active.getBoundingClientRect().top-list.getBoundingClientRect().top;
    if (dy<0 || dy+active.offsetHeight>list.clientHeight) list.scrollTop += dy-4;
  }
  function playing(on) {
    $("play").querySelector("span").textContent = on ? dict.stop : dict.play;
    $("playicon").setAttribute("d", on ? "M4 4H16V16H4Z" : "M5 3L17 10L5 17Z");
    $("play").classList.toggle("playing",on);
    document.body.classList.toggle("singing",on);
  }
  function stop() {
    ticket++;
    if (current) { current.onended=null; current.stop(); current=null; }
    cancelAnimationFrame(animation);
    highlight(-1); playing(false); draw();
  }
  function voice() {
    const t = Number($("mix").value)/100;
    const a = builtins[$("voice").value], b = builtins[$("to").value];
    return mixVoices(a,b,t);
  }
  function laws() {
    if ($("jaStyle").value==="empty") return LawBook.empty("vocal_operators");
    const rules = docs["default.lawbook"].rules.flatMap((r,i) =>
      $("enable"+i).checked ? [{...r,expr:$("expr"+i).value}] : []);
    return LawBook.fromJSON({...docs["default.lawbook"],rules});
  }
  function inspect() {
    if (!$("inspect").open) return;
    const data = view === "vessel" ? voice().toJSON() : view === "book" ? laws().toJSON() :
      !result ? null : lang === "en" ?
        {words:result.words, phones:result.rows, phrases:result.phrases} :
        {reading:result.reading, events:result.events.map(({symbol,kana,lo,hi})=>({symbol,kana,lo,hi})), rules:result.trace};
    $("json").textContent = data ? JSON.stringify(data,null,2) : dict.hold;
  }
  function showUnits() {
    $("units").replaceChildren(...units.map((u,i)=>{
      const b=document.createElement("button"), line=document.createElement("span");
      line.textContent=u.word;
      if (u.source==="guess") line.className="guess";
      const sounds=document.createElement("span");
      sounds.className="phones";
      for (const p of u.phones) {
        const letter=document.createElement(p.endsWith("1") ? "b" : "span");
        letter.textContent=p;
        if (sounds.childNodes.length) sounds.append(" ");
        sounds.append(letter);
      }
      b.append(line,sounds); b.type="button";
      b.title=dict.tap+" · "+u.word+" · "+u.lo*10+"–"+u.hi*10+" ms";
      b.setAttribute("aria-pressed","false");
      b.onclick=()=>play(i);
      return b;
    }));
  }
  function prepare() {
    clearTimeout(timer);
    if (result) return result;
    const text=$("line").value;
    try {
      if (!text.trim()) throw Error(dict.empty);
      const v=voice();
      result=lang==="en" ? synthesizeEnglish(text, {
        vessel:v, style:$("style").value, ending:$("ending").value, trace:true,
        reduceUnstressed:$("reduce").checked,
      }) : synthesizeJapanese(text, {
        resolvedLaws:laws(), defaultLaws, activeVoiceLaws:docs["orphan.voicelaws"],
        anchorVessel:anchor, resolvedVessel:v,
      });
      units=slices(result); peaks=null;
      showUnits(); draw(); message(); inspect();
      return result;
    } catch (e) {
      result=null; units=[]; peaks=null; $("units").replaceChildren(); draw();
      status(dict.fail+" "+e.message,true);
    }
  }
  function invalidate(delay=240) {
    stop(); result=null; units=[]; peaks=null;
    $("units").replaceChildren(); $("json").textContent="";
    draw(); status(dict.hold); clearTimeout(timer);
    if (delay != null) timer=setTimeout(prepare,delay);
  }
  async function play(index=-1, fraction=0) {
    if (current && index===-1 && !fraction) { stop(); return; }
    stop();
    const id=ticket;
    try {
      context??=new AudioContext();
      const ready=context.resume();
      status(dict.wait);
      await ready;
      if (id!==ticket) return;
      const r=prepare();
      if (!r) return;
      message();
      const u=units[index];
      const start=u ? u.lo*pad : fraction*r.durationSec;
      const end=u ? u.hi*pad : r.durationSec;
      const buf=context.createBuffer(1,r.wav.length,r.sampleRate);
      buf.copyToChannel(r.wav instanceof Float32Array ? r.wav : Float32Array.from(r.wav),0);
      const source=context.createBufferSource();
      source.buffer=buf; source.connect(context.destination);
      const t0=context.currentTime;
      current=source;
      source.onended=()=>{if (current===source) stop();};
      source.start(0,start,end-start); playing(true);
      function tick() {
        if (current!==source) return;
        const now=Math.min(end, start+context.currentTime-t0);
        highlight(u ? index : units.findIndex(x=>x.lo*pad<=now && x.hi*pad>now));
        draw(now);
        animation=requestAnimationFrame(tick);
      }
      tick();
    } catch (e) { stop(); status(e.message,true); }
  }
  function setExample(i) {
    if (i<0) return;
    $("line").value=examples[lang][i][1]; $("example").value=String(i);
    invalidate(1);
  }
  function refreshVoice() {
    const name=$("voice").value;
    $("from").textContent=$("voice").selectedOptions[0].text;
    $("amt").textContent=$("mix").value+"%";
    for (const b of $("quick").children) b.setAttribute("aria-pressed",String(name===b.dataset.voice));
  }
  function resetRules() {
    $("jaStyle").value="default";
    $("rules").replaceChildren(...docs["default.lawbook"].rules.map((r,i)=>{
      const row=document.createElement("div"), label=document.createElement("label");
      row.className="rowrule"; label.className="flex";
      const on=document.createElement("input"), expr=document.createElement("input");
      on.type="checkbox"; on.checked=true; on.id="enable"+i;
      expr.type="text"; expr.value=r.expr; expr.id="expr"+i;
      expr.setAttribute("aria-label",ruleNames[i]+" の式"); expr.maxLength=120;
      label.append(on,ruleNames[i]);
      if (["log_dur","coartic_logit"].includes(r.generator)) {
        const tag=document.createElement("small");
        tag.textContent="計算のみ"; label.append(tag);
      }
      row.append(label,expr);
      on.onchange=()=>{$("jaStyle").value="default";expr.disabled=!on.checked;invalidate();};
      expr.oninput=()=>{$("jaStyle").value="default";invalidate(null);};
      return row;
    }));
  }
  function language(code, reset=false) {
    if (lang) drafts[lang]=$("line").value;
    lang=code; dict=copy[lang];
    const ja=lang==="ja";
    document.documentElement.lang=lang;
    document.body.classList.toggle("ja",ja);
    document.querySelectorAll("[data-t]").forEach(e=>{if (dict[e.dataset.t]) e.textContent=dict[e.dataset.t];});
    $("reset").setAttribute("aria-label",dict.reset);
    $("screen").setAttribute("aria-label",dict.replay);
    for (const code of ["en","ja"]) $(code).setAttribute("aria-pressed",String(code===lang));
    for (const id of ["jaRules","jaLabel","book"]) $(id).hidden=!ja;
    for (const id of ["enRules","styleLabel"]) $(id).hidden=ja;
    $("explain").textContent=dict.inspect;
    $("line").maxLength=ja?180:500;
    $("line").lang=lang;
    optionList($("example"),[["-1",dict.custom], ...examples[lang].map(([name],i)=>[String(i),name])]);
    $("line").value=reset ? examples[lang][0][1] : drafts[lang];
    $("example").value=String(examples[lang].findIndex(([,s])=>s===$("line").value));
    if (reset || !document.body.dataset.voiceChosen) $("voice").value=ja?"orphan":"kawaii";
    if (reset) {
      delete document.body.dataset.voiceChosen;
      $("mix").value=0; $("to").value="mellow";
      $("style").value="conversational"; $("ending").value="auto"; $("reduce").checked=true;
      resetRules();
    }
    view="trace"; refreshVoice(); invalidate(1);
  }
  $("play").onclick=()=>play();
  $("screen").onclick=e=>play(-1,e.detail ? Math.min(.999,Math.max(0,e.offsetX/canvas.clientWidth)) : 0);
  $("line").oninput=e=>{$("example").value="-1";invalidate(e.isComposing ? null : 450);};
  $("line").onkeydown=e=>{if ((e.ctrlKey||e.metaKey)&&e.key==="Enter") play();};
  $("example").onchange=e=>setExample(Number(e.target.value));
  $("planet").onclick=()=>setExample(2);
  $("save").onclick=()=>{
    if (prepare()) download("genesis-"+lang+".wav",encodeWav(result.wav,result.sampleRate),"audio/wav");
  };
  $("voiceSave").onclick=()=>download("genesis.vessel.json",JSON.stringify(voice().toJSON(),null,2));
  $("laws").onclick=()=>{
    try { download("genesis.lawbook.json",JSON.stringify(laws().toJSON(),null,2)); }
    catch (e) { status(e.message,true); }
  };
  $("reset").onclick=()=>language(lang,true);
  $("base").onclick=()=>{resetRules();invalidate(1);};
  for (const id of ["en","ja"]) $(id).onclick=()=>{if(id!==lang) language(id);};
  for (const id of ["style","jaStyle","ending","reduce"]) $(id).onchange=()=>invalidate(1);
  for (const id of ["trace","vessel","book"]) $(id).onclick=()=>{
    view=id; try {inspect();} catch (e) {status(e.message,true);}
  };
  $("inspect").ontoggle=()=>{try {inspect();} catch(e){status(e.message,true);}};
  $("voice").onchange=()=>{
    document.body.dataset.voiceChosen="yes";
    if ($("to").value===$("voice").value) $("to").value=$("voice").value==="mellow"?"kawaii":"mellow";
    refreshVoice(); invalidate(1);
  };
  for (const b of $("quick").children) b.onclick=()=>{$("voice").value=b.dataset.voice;$("voice").onchange();};
  for (const id of ["to","mix"]) $(id).oninput=()=>{
    document.body.dataset.voiceChosen="yes"; refreshVoice(); invalidate();
  };
  window.addEventListener("resize",()=>{peaks=null;draw();});
  language(/^ja(?:-|$)/i.test(navigator.language)?"ja":"en",true);
}
