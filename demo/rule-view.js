"use strict";

// Inspect the current LawBook. No expression evaluation or synthesis here.
const ruleView = (() => {
  const $ = id => document.getElementById(id);
  const list = $("rules-body"), pane = $("rule-inspector");
  let japanese = navigator.language.startsWith("ja");
  const t = (en, ja) => japanese ? ja : en;
  const compact = matchMedia("(max-width: 760px)");
  const effects = {
    pitch_st: ["Pitch", "音の高さ", "semitones", "半音"],
    level_db: ["Level", "音量", "dB", "dB"],
    log_dur: ["Duration", "長さ", "log duration", "長さの対数変化"],
    coartic_logit: ["Overlap", "前の音の残り方", "log-odds shift", "対数オッズの変化"],
    breath_mix: ["Breath", "息の混ざり方", "mix fraction", "混合率"],
    tilt_alpha: ["Spectral tilt", "音色の傾き", "tilt shift", "傾きの変化"],
    vtl_log_scale: ["Resonance", "声道の響き", "log length scale", "声道長の対数倍率"]
  };
  const descriptions = {
    law_01_phrase_arch: ["Phrase melody","句の抑揚",
      "Pitch rises toward the middle of the phrase and falls toward the end.",
      "句の中ほどで音を高くし、終わりに向かって低くする。"],
    law_02_question_rise: ["Question ending","疑問文の語尾",
      "Changes the last vowel or ん in a question. Positive values raise the pitch. Negative values lower it.",
      "疑問文の最後の母音か「ん」の高さを変える。正の値で上がり、負の値で下がる。"],
    law_03_subglottal_effort: ["Vocal effort","声の強弱",
      "Gives the middle of a phrase more weight and softens the ending.",
      "句の中ほどを強くし、語尾で力を抜く。"],
    law_04_obstruent_tame: ["Consonant level","子音の強さ",
      "Sets the level adjustment for sounds such as k, s and ch.",
      "カ行の k、サ行の s、チの ch などの強さを調整する。"],
    law_05_obstruent_pace: ["Consonant length","子音の長さ",
      "Plans a shorter interval for sounds such as k, s and ch.",
      "k、s、ch などの子音に割り当てる時間を短くする。"],
    law_06_final_lengthen: ["Phrase ending","句末の長さ",
      "Gives the last vowel or ん of each phrase more time.",
      "句の最後に来る母音か「ん」を長めに取る。"],
    law_07_sentence_pause: ["Sentence pause","文と文の間",
      "Extends the pause between sentences. Try two sentences separated by 。",
      "文と文の間の休みを長めに取る。「。」の後にもう一文続けると条件に当たる。"],
    law_08_coartic_flow: ["Sound overlap","響きのつながり",
      "Increases how much of the preceding sound carries into a vowel or ん.",
      "母音か「ん」に移るとき、直前の音の響きを多めに残す。"],
    law_09_exhale_tail: ["Breathy ending","語尾の息",
      "Mixes in more breath as the last vowel or ん approaches the end of the phrase.",
      "句の最後の母音か「ん」が句末に近いほど、息を多く混ぜる。"]
  };
  const terms = {
    arch: ["arch peaks mid-phrase, sin(π × tau)", "arch は句の中央で最大になる山形。sin(π × tau)"],
    tau: ["tau is the sound’s position in the phrase, from 0 to 1", "tau は句内での音の位置。先頭が 0、末尾が 1"],
    tail: ["tail rises from 0 to 1 over the last 32% of the phrase", "tail は句の最後の 32% で 0 から 1 に近づく値"],
    head: ["head falls from 1 to 0 over the first quarter", "head は句の最初の 25% で 1 から 0 に下がる値"],
    isNucleus: ["vowel or ん","母音か「ん」"],
    isPhraseFinal: ["last vowel or ん of a phrase","句の最後の母音か「ん」"],
    isObstruent: ["stop, fricative, affricate or っ","破裂音、摩擦音、破擦音、または「っ」"],
    isLongPause: ["pause between sentences","文と文の間の休み"],
    isQuestion: ["question","疑問文"],
    isPause: ["pause","休み"],
    isStop: ["stop or closure","破裂音などの閉鎖"],
    isFricative: ["friction sound","摩擦音"],
    isNasal: ["nasal sound","鼻音"],
    highVowel: ["i or u","イかウ"],
    devoiceCtx: ["context for vowel devoicing","母音が無声化しやすい並び"]
  };
  let book, source, trace, selected = "law_02_question_rise";
  let rows = [], hits = new Map(), expanded = !compact.matches;
  function node(tag, value, cls){
    const el=document.createElement(tag);
    el.textContent=value;
    if(cls)el.className=cls;
    return el;
  }
  function raw(label, data){
    const details=node("details","");
    details.append(node("summary",label),node("pre",JSON.stringify(data,null,2)));
    return details;
  }
  function describe(r){
    const desc=descriptions[r.id], effect=effects[r.generator];
    return {
      title:desc ? t(...desc) : effect ? t(...effect) : r.id,
      note:desc ? t(desc[2],desc[3]) : r.hypothesis,
      unit:effect ? t(effect[2],effect[3]) : r.generator
    };
  }
  function collapse(){
    expanded=false;
    pane.hidden=true;
    rows.forEach(row=>row.setAttribute("aria-pressed","false"));
  }
  function inspect(index){
    const r=book.rules[index];
    if(!r)return;
    expanded=true;
    pane.hidden=false;
    selected=r.id;
    rows.forEach((row,i)=>row.setAttribute("aria-pressed",String(index===i)));
    const {title,note,unit}=describe(r);
    const heading=node("h3",title);
    heading.id="rule-title";
    const label=node("div",r.id,"rule-id");
    pane.replaceChildren(label,heading,node("p",note,"rule-note"));
    if(!descriptions[r.id])pane.lastElementChild.lang="en";
    const dl=node("dl","");
    const field=(key,value)=>dl.append(node("dt",key),node("dd",value));
    field(t("When","条件"),r.when);
    field(t("Formula","式"),r.expr);
    field(t("Output","出力"),r.generator+" · "+unit);
    field(t("Source","出典"),r.source);
    pane.append(dl);
    const tokens=new Set((r.when+" "+r.expr).match(/[A-Za-z_]\w*/g));
    if(tokens.has("arch")||tokens.has("tail"))tokens.add("tau");
    const definitions=node("ul","","rule-terms");
    for(const term of tokens){
      if(!Object.hasOwn(terms,term))continue;
      const li=node("li","");
      if(!["tau","head","arch","tail"].includes(term))li.append(node("b",term)," · ");
      li.append(t(...terms[term]));
      definitions.append(li);
    }
    if(definitions.childElementCount)pane.append(definitions);
    if(["coartic_logit","log_dur"].includes(r.generator)){
      pane.append(node("p",t("This value appears in the plan. The browser renderer does not apply this adjustment to the waveform.",
        "この値は発声計画に残る。ブラウザ版ではこの補正を波形に適用しない。"),"plan-only"));
    }
    if(r.generator==="breath_mix"){
      pane.append(node("p",t("Only increases above the reference mix reach the waveform in this browser version.",
        "ブラウザ版では基準より息を増やす方向の差だけが波形に反映される。"),"plan-only"));
    }
    if(trace){
      const matched=hits.get(r.id)||[];
      const line=node("p",matched.length ? t("Matched sounds","条件に当たった音")+" · "+matched.map(x=>x.symbol==="_"?t("pause","休み"):x.symbol).join("  ")
        :t("No matches in this line.","この台詞では該当なし。"),"hit-line");
      pane.append(line);
      if(matched.length){
        const values=node("details","");
        values.append(node("summary",t("Values for each sound","音ごとの計算値")),
          node("pre",matched.map(x=>(x.symbol==="_"?t("pause","休み"):x.symbol)+"    "+x.value+"  "+unit).join("\n")));
        pane.append(values);
      }
    }
    if(r.id==="law_02_question_rise"){
      const link=node("a",t("Edit this formula ↑","この式を編集 ↑"));
      link.href="#expr";
      pane.append(link);
    }
    const evidence=Object.keys(r.evidence||{}).length>0;
    pane.append(raw(evidence?t("Rule & evidence · JSON","規則と検証値 · JSON"):t("Full rule · JSON","規則の全文 · JSON"),r));
    if(compact.matches)rows[index].after(pane);
    else if(pane.parentNode===list)$("rule-browser").append(pane);
  }
  function render(next,from,matches){
    book=next;source=from;trace=matches;
    hits=new Map();
    for(const step of trace||[]){
      for(const entry of step.fired){
        if(!hits.has(entry.id))hits.set(entry.id,[]);
        hits.get(entry.id).push({symbol:step.symbol,value:entry.value});
      }
    }
    const isFit=source==="observation_discovery"||source==="observation_discovery_multi";
    $("all-rules").lang=japanese?"ja":"en";
    $("book-heading").textContent=t("Voice rules","発声規則");
    $("book-count").textContent=book.rules.length;
    $("book-source").textContent=isFit ? t("From your WAV + the question rule","WAV からの規則 ＋ 疑問文の規則") :
      source==="default_preset" ? t("No new rules found · Default rulebook","新規則なし · 標準の規則表") : t("Default rulebook","標準の規則表");
    $("book-language").lang=japanese?"en":"ja";
    $("book-language").textContent=t("日本語","English");
    $("book-line").textContent=$("text").value;
    $("edit-line").textContent=t("Edit","台詞を編集");
    $("edit-line").lang=$("all-rules").lang;
    $("download-rules").textContent=t("Download rules JSON","規則表を保存 · JSON");
    $("book-help").textContent=t("Hover, focus or tap a rule to see how it works. ","カーソルを合わせるか、タップまたは Tab キーで詳細を表示。")+
      (trace?t("Counts show condition matches in this line. A match can leave the sound unchanged.",
              "数字はこの台詞で条件に当たった回数。音が変わった回数とは限りません。"):
             t("Press Speak to count matches in your line.","再生すると台詞ごとの該当回数を表示。"));
    const {rules,...metadata}=book;
    $("book-data").querySelector("summary").textContent=t("Rulebook metadata","規則表の基本情報");
    $("book-data").querySelector("pre").textContent=JSON.stringify(metadata,null,2);
    list.replaceChildren();
    rows=rules.map((r,i)=>{
      const b=node("button","","rule-item");
      b.type="button";
      b.setAttribute("aria-controls","rule-inspector");
      b.setAttribute("aria-describedby","book-help");
      const no=node("span",String(i+1).padStart(2,"0"),"rule-no");
      const {title}=describe(r);
      const expr=node("code",r.expr,"rule-expr");
      b.append(no,node("span",title,"rule-name"),expr);
      if(trace){
        const count=hits.get(r.id)?.length||0;
        const badge=node("span",String(count),"rule-hits");
        badge.setAttribute("aria-label",count+t(" matches","回該当"));
        b.append(badge);
      }
      const choose=()=>{if(b.getAttribute("aria-pressed")!=="true")inspect(i);};
      b.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse"&&!compact.matches)choose();});
      b.addEventListener("focus",()=>{if(!compact.matches||b.matches(":focus-visible"))choose();});
      b.addEventListener("click",e=>{
        if(compact.matches && expanded && r.id===selected && e.detail>0){collapse();return;}
        choose();
        if(e.detail===0)pane.focus();
        else if(compact.matches)b.scrollIntoView({block:"start"});
      });
      b.addEventListener("keydown",e=>{
        const step={ArrowDown:1,ArrowUp:-1}[e.key];
        if(step){e.preventDefault();rows[(i+step+rows.length)%rows.length].focus();}
      });
      list.append(b);
      return b;
    });
    if(compact.matches && !expanded)collapse();
    else inspect(Math.max(0,rules.findIndex(r=>r.id===selected)));
  }
  $("book-language").addEventListener("click",()=>{
    japanese=!japanese;
    if(book)render(book,source,trace);
  });
  pane.addEventListener("keydown",e=>{
    if(e.key==="Escape")rows.find(row=>row.getAttribute("aria-pressed")==="true")?.focus();
  });
  compact.addEventListener("change",()=>{
    if(!book)return;
    if(compact.matches)collapse();
    else inspect(Math.max(0,book.rules.findIndex(r=>r.id===selected)));
  });
  return {render};
})();
