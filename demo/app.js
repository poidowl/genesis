"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const examples = [
    {ja:"このこえ、きこえる？", en:"Can you hear this voice?"},
    {ja:"こんにちは、じぇねしすです！", en:"Hello, this is Genesis!"},
    {ja:"さくらがさく、かぜがふく。", en:"Cherry blossoms bloom, and the wind blows."},
    {ja:"あした、いっしょにうみへいこう。", en:"Let's go to the sea together tomorrow."}
  ];
  const voiceLabels = {
    orphan:"orphan — default",
    hidamari_quickstart:"hidamari_quickstart — warm and clear",
    neutral:"neutral — reference voice",
    akina_mc:"akina_mc — crisp announcer",
    hidamari:"hidamari — warm and breathy",
    yorukaze:"yorukaze — airy and unhurried",
    haku_baritone:"haku_baritone — deep baritone",
    suzume_bright:"suzume_bright — bright and brisk"
  };
  let worker, seq=0, ready=false, busy=false, defaults=null, fitted=null;
  let current=null, baseline=null, audioCtx=null, playing=null, downloadUrl=null, sample=null;
  const pending=new Map();

  function syncPlay(){
    const ja=$("all-rules").lang==="ja";
    $("book-speak").textContent=playing ? (ja?"■ 停止":"■ Stop") : (ja?"▶ 再生":"▶ Speak");
  }
  $("book-speak").addEventListener("click",()=>$(playing?"stop":"speak").click());
  $("book-language").addEventListener("click",syncPlay);

  function status(id,message,error=false){
    if(id==="status"){
      $("book-error").hidden=!error;
      $("book-error").textContent=error ? message : "";
    }
    $(id).textContent=message;
    $(id).classList.toggle("error",error);
  }
  function english(message){
    const m=String(message||"Something went wrong.");
    if(m.startsWith("Unread character(s):"))return m.replace("Please pass kana.","Please enter the pronunciation in hiragana or katakana.");
    if(/[\u3040-\u30ff\u3400-\u9fff]/.test(m)){
      const parts=m.split(" / ");
      const last=parts[parts.length-1];
      if(parts.length>1&&!/[\u3040-\u30ff\u3400-\u9fff]/.test(last))return last;
      return "Genesis could not process this input. Check the kana transcript and try a clear speech clip.";
    }
    return m;
  }
  function request(type,payload={},transfer=[]){
    return new Promise((resolve,reject)=>{
      const id=++seq;
      pending.set(id,{resolve,reject});
      worker.postMessage({id,type,payload},transfer);
    });
  }
  function setBusy(value){
    busy=value;
    for(const id of ["speak","book-speak","compare","sample","fit","download-rules","speak-custom","download-voice"])
      $(id).disabled=!ready||busy;
    for(const el of document.querySelectorAll("#text,#voice,#expr,#rise,#reset,#wav-file,#fit-kana,#fitted-laws,[data-expr],#examples button"))
      el.disabled=!ready||busy;
  }
  async function run(statusId,fn){
    if(busy||!ready)return;
    setBusy(true);
    try{await fn();}
    catch(e){status(statusId,english(e.message||e),true);}
    finally{setBusy(false);}
  }
  function unlockAudio(){
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)throw new Error("This browser does not support Web Audio.");
    if(!audioCtx)audioCtx=new AC();
    if(audioCtx.state==="suspended")audioCtx.resume().catch(()=>{});
    return audioCtx;
  }
  function stop(){
    if(playing){
      try{playing.onended=null;playing.stop();playing.disconnect();}catch(_){}
      playing=null;
    }
    $("stop").disabled=true;syncPlay();
  }
  function play(samples,sampleRate=48000){
    stop();
    const ctx=unlockAudio();
    const buffer=ctx.createBuffer(1,samples.length,sampleRate);
    buffer.copyToChannel(samples,0);
    const source=ctx.createBufferSource();
    source.buffer=buffer;
    source.connect(ctx.destination);
    playing=source;syncPlay();
    $("stop").disabled=false;
    source.onended=()=>{
      if(playing===source){playing=null;$("stop").disabled=true;syncPlay();}
      source.disconnect();
    };
    source.start();
  }
  function params(){
    return {text:$("text").value,voice:$("voice").value,expr:$("expr").value.trim(),useFittedLaws:$("fitted-laws").checked};
  }
  function saveFile(data,name,type){
    const url=URL.createObjectURL(new Blob([data],{type}));
    const a=document.createElement("a");
    a.href=url;a.download=name;
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function voiceName(id){return id==="custom"?"your fitted voice":id;}

  async function synthesize(p=params()){
    stop();
    status("status","Synthesizing…");
    const result=await request("speak",p);
    const base=p.expr==="4.8"?result:await request("speak",{...p,expr:"4.8"});
    current=result;baseline=base;
    if(downloadUrl)URL.revokeObjectURL(downloadUrl);
    downloadUrl=URL.createObjectURL(new Blob([result.wav],{type:"audio/wav"}));
    const dl=$("download");
    dl.href=downloadUrl;
    dl.download="genesis-"+result.voice+".wav";
    dl.setAttribute("aria-disabled","false");
    dl.tabIndex=0;
    $("audio-info").textContent=(result.samples.length/result.sampleRate).toFixed(2)+" s · 48 kHz · mono · 16-bit PCM WAV";
    $("reading").textContent="";
    $("reading").append("Reading: ");
    const reading=document.createElement("span");reading.lang="ja";reading.textContent=result.reading;
    $("reading").append(reading);
    renderRules(result.lawbook,result.ruleMatches);
    draw();
    play(result.samples,result.sampleRate);
    let msg="Generated with "+voiceName(result.voice)+" in "+Math.round(result.elapsed)+" ms.";
    if(!result.questionFired)msg+=" The question rule did not apply; end the sentence with a question mark to hear it.";
    status("status",msg);
    return result;
  }

  function draw(){
    const c=$("chart"),rect=c.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
    c.width=Math.max(1,Math.round(rect.width*dpr));c.height=Math.max(1,Math.round(rect.height*dpr));
    const g=c.getContext("2d");g.setTransform(dpr,0,0,dpr,0,0);
    const w=rect.width,h=rect.height;
    g.clearRect(0,0,w,h);
    $("chart-empty").hidden=!!current;
    if(!current)return;
    const left=43,right=12,top=12,bottom=25,cw=w-left-right,ch=h-top-bottom;
    const duration=Math.max(current.samples.length,baseline.samples.length)/current.sampleRate;
    const pitches=[...current.pitch,...baseline.pitch].filter(v=>v>0);
    const maxHz=Math.max(400,Math.ceil(Math.max(0,...pitches)/100)*100);
    g.font="11px system-ui, sans-serif";g.fillStyle="#58675e";g.lineWidth=1;
    for(let i=0;i<=4;i++){
      const y=top+ch*i/4;
      g.strokeStyle="#dfe3d6";g.beginPath();g.moveTo(left,y);g.lineTo(w-right,y);g.stroke();
      g.textAlign="right";g.fillText(String(Math.round(maxHz*(1-i/4))),left-7,y+4);
    }
    g.textAlign="center";
    for(let i=0;i<=4;i++){
      const x=left+cw*i/4;
      g.fillText((duration*i/4).toFixed(1)+" s",Math.min(w-20,Math.max(left+12,x)),h-7);
    }
    const s=current.samples,mid=top+ch/2;
    const peak=Math.max(.001,current.peak);
    g.strokeStyle="#a9bba9";g.lineWidth=1;g.beginPath();
    const cols=Math.floor(cw);
    for(let x=0;x<cols;x++){
      const a=Math.floor((x/cols)*duration*current.sampleRate);
      const b=Math.min(s.length,Math.floor(((x+1)/cols)*duration*current.sampleRate));
      let lo=0,hi=0;
      for(let j=a;j<b;j++){if(s[j]<lo)lo=s[j];if(s[j]>hi)hi=s[j];}
      g.moveTo(left+x,mid-hi/peak*ch*.43);g.lineTo(left+x,mid-lo/peak*ch*.43);
    }
    g.stroke();
    function contour(values,color,dash){
      g.strokeStyle=color;g.lineWidth=2;g.setLineDash(dash);g.beginPath();
      let active=false;
      values.forEach((v,i)=>{
        if(!v){active=false;return;}
        const x=left+(i*.01/duration)*cw,y=top+ch*(1-v/maxHz);
        if(active)g.lineTo(x,y);else g.moveTo(x,y);
        active=true;
      });
      g.stroke();g.setLineDash([]);
    }
    contour(current.pitch,"#d06436",[]);
    if(current.expr!=="4.8")contour(baseline.pitch,"#386b9b",[5,4]);
  }

  function localRules(){
    const useFit=$("voice").value==="custom"&&fitted&&$("fitted-laws").checked;
    const book=JSON.parse(JSON.stringify(useFit?fitted.lawbook:defaults));
    let r=book.rules.find(r=>r.id==="law_02_question_rise");
    if(!r){r={...defaults.rules.find(r=>r.id==="law_02_question_rise")};book.rules.push(r);}
    r.expr=$("expr").value.trim();
    return book;
  }
  function renderRules(book=localRules(), matches=null){
    const custom=$("voice").value==="custom" && fitted;
    const useFit=custom && ($("fitted-laws").checked || fitted.lawSource==="default_preset");
    const source=useFit ? fitted.lawSource : "default";
    $("rule-source").textContent=useFit && source!=="default_preset" ? "custom.lawbook.json" : "default.lawbook.json";
    ruleView.render(book,source,matches);
    syncPlay();
  }
  function changed(){
    if(!ready)return;
    renderRules();
    if(current)status("status","Settings changed. Press Speak to generate new audio. The download still contains the previous audio.");
  }
  function syncRule(fromSlider=false){
    if(fromSlider)$("expr").value=String(Number($("rise").value));
    const e=$("expr").value.trim();
    const n=Number(e);
    if(e!==""&&Number.isFinite(n)){
      $("rise").value=String(n);
      $("rise-output").textContent=(n>0?"+":"")+n+" st";
    }else $("rise-output").textContent="custom";
    changed();
  }
  function markExample(){
    for(const b of $("examples").children)b.setAttribute("aria-pressed",String(b.dataset.text===$("text").value));
  }
  for(const ex of examples){
    const b=document.createElement("button");b.type="button";b.dataset.text=ex.ja;
    const ja=document.createElement("span");ja.className="ja";ja.lang="ja";ja.textContent=ex.ja;
    const en=document.createElement("span");en.className="en";en.textContent=ex.en;
    b.append(ja,en);
    b.addEventListener("click",()=>{$("text").value=ex.ja;markExample();changed();});
    $("examples").appendChild(b);
  }
  markExample();

  function startAudioAction(id,fn){
    $(id).addEventListener("click",()=>{
      try{unlockAudio();}catch(e){status(id==="speak-custom"?"fit-status":"status",english(e.message),true);return;}
      fn();
    });
  }
  startAudioAction("speak",()=>run("status",()=>synthesize()));
  startAudioAction("compare",()=>run("status",async()=>{
    stop();
    status("status","Synthesizing with the default question rule…");
    const p={...params(),expr:"4.8"};
    const r=await request("speak",p);
    play(r.samples,r.sampleRate);
    status("status","Playing the default rule (4.8). Press Speak to hear your current rule. The displayed output and download are unchanged.");
  }));
  $("stop").addEventListener("click",()=>{stop();status("status","Playback stopped.");});
  $("text").addEventListener("input",()=>{markExample();changed();});
  $("text").addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();$("speak").click();}
  });
  $("voice").addEventListener("change",changed);
  $("fitted-laws").addEventListener("change",changed);
  $("expr").addEventListener("input",()=>syncRule());
  $("rise").addEventListener("input",()=>syncRule(true));
  for(const b of document.querySelectorAll("[data-expr]"))b.addEventListener("click",()=>{$("expr").value=b.dataset.expr;syncRule();});
  $("reset").addEventListener("click",()=>{$("expr").value="4.8";syncRule();});
  $("download").addEventListener("click",e=>{if(!current)e.preventDefault();});
  $("download").addEventListener("keydown",e=>{if(e.key==="Enter"&&current)$("download").click();});
  $("download-rules").addEventListener("click",()=>run("status",async()=>{
    const p=params();
    // Validate the expression through the same synthesis engine before exporting.
    const r=await request("speak",p);
    saveFile(JSON.stringify(r.lawbook,null,2)+"\n","genesis.lawbook.json","application/json");
    status("status","Rules JSON downloaded.");
  }));

  $("wav-file").addEventListener("change",()=>{
    sample=null;$("sample-preview").hidden=true;
    if($("wav-file").files.length){
      $("fit-kana").value="";
      status("fit-status","Enter the kana spoken in "+$("wav-file").files[0].name+".");
    }else status("fit-status","");
  });
  $("sample").addEventListener("click",()=>run("fit-status",async()=>{
    status("fit-status","Generating a synthetic sample…");
    const kana="さくらがさく、かぜがふく。";
    const r=await request("speak",{text:kana,voice:"haku_baritone",expr:"4.8",useFittedLaws:false});
    sample=new File([r.wav],"genesis-synthetic-sample.wav",{type:"audio/wav"});
    $("wav-file").value="";
    $("fit-kana").value=kana;
    $("sample-name").textContent=sample.name;
    $("sample-preview").hidden=false;
    status("fit-status","Synthetic sample loaded. Press Create voice to fit it.");
  }));

  async function decode(file){
    if(file.size>20*1024*1024)throw new Error("Choose a WAV file smaller than 20 MB.");
    const data=await file.arrayBuffer();
    const bytes=new Uint8Array(data);
    const tag=(a,b)=>String.fromCharCode(...bytes.subarray(a,b));
    if(bytes.length<12||tag(0,4)!=="RIFF"||tag(8,12)!=="WAVE")throw new Error("This file is not a WAV file. Choose a RIFF/WAVE audio file.");
    const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    if(!Offline)throw new Error("This browser does not support offline audio decoding.");
    const decoder=new Offline(1,1,48000);
    let decoded;
    try{decoded=await decoder.decodeAudioData(data);}
    catch(_){throw new Error("Could not decode this WAV file. Try a 16-bit PCM WAV file.");}
    if(decoded.duration<.1)throw new Error("This WAV file is too short. Use at least 0.1 seconds of speech.");
    if(decoded.duration>20)throw new Error("This WAV file is too long. Use a clip of 20 seconds or less.");
    const mono=new Float32Array(decoded.length);
    for(let c=0;c<decoded.numberOfChannels;c++){
      const ch=decoded.getChannelData(c);
      for(let i=0;i<mono.length;i++)mono[i]+=ch[i]/decoded.numberOfChannels;
    }
    return mono;
  }
  $("play-sample").addEventListener("click",async()=>{
    try{unlockAudio();if(sample)play(await decode(sample));}
    catch(e){status("fit-status",english(e.message),true);}
  });
  $("fit").addEventListener("click",()=>run("fit-status",async()=>{
    const file=$("wav-file").files[0]||sample;
    if(!file)throw new Error("Choose a local WAV file or try the synthetic sample.");
    const kana=$("fit-kana").value.trim();
    if(!kana)throw new Error("Enter the Japanese kana spoken in the WAV file.");
    status("fit-status","Reading the WAV file locally…");
    const samples=await decode(file);
    status("fit-status","Fitting a voice… This may take several seconds.");
    const result=await request("fit",{samples,kana},[samples.buffer]);
    fitted=result;
    if(![...$("voice").options].some(o=>o.value==="custom")){
      const option=document.createElement("option");option.value="custom";option.textContent="My voice — fitted locally";
      $("voice").appendChild(option);
    }
    $("voice").value="custom";
    $("fitted-laws").checked=false;
    $("fit-result").hidden=false;
    renderRules();
    const fallback=result.lawSource==="default_preset";
    $("fit-note").hidden=fallback;
    $("fitted-laws").hidden=fallback;
    $("fitted-label").hidden=fallback;
    const found=fallback ? "No new rules found. Using the default rulebook." :
      "Discovered "+result.lawbook.rules.length+" rules. Select the checkbox below to use them.";
    status("fit-status","Voice created from "+result.duration.toFixed(2)+" s of audio. Aligned "+result.alignment.alignedPhones+" sounds. "+found);
    if(current)status("status","Fitted voice selected. Press Speak to generate new audio.");
  }));
  startAudioAction("speak-custom",()=>run("fit-status",async()=>{
    $("voice").value="custom";
    await synthesize();
    status("fit-status","Playing the text above with your fitted voice.");
  }));
  $("download-voice").addEventListener("click",()=>run("fit-status",async()=>{
    const data=await request("fitted");
    saveFile(JSON.stringify(data),"genesis-custom-voice.json","application/json");
  }));

  window.addEventListener("resize",draw);
  window.genesisDemo={get current(){return current;},get baseline(){return baseline;}};

  try{
    worker=new Worker("./worker.js?v=rulebook1");
    worker.onmessage=({data})=>{
      const p=pending.get(data.id);if(!p)return;
      pending.delete(data.id);
      if(data.error)p.reject(new Error(data.error));else p.resolve(data.result);
    };
    const fail=()=>{
      ready=false;setBusy(false);
      for(const p of pending.values())p.reject(new Error("The synthesizer stopped unexpectedly. Reload the page to try again."));
      pending.clear();
      status("status","Could not run the synthesizer. Reload the page to try again.",true);
    };
    worker.onerror=fail;
    setBusy(false);
    request("init").then(data=>{
      defaults=data.lawbook;
      $("voice").replaceChildren();
      for(const id of data.voices){
        const o=document.createElement("option");o.value=id;o.textContent=voiceLabels[id]||id;$("voice").appendChild(o);
      }
      $("voice").value="orphan";
      ready=true;setBusy(false);renderRules();draw();
      status("status","Ready. Press Speak to hear the default voice, orphan.");
    }).catch(e=>status("status",english(e.message),true));
  }catch(e){status("status",english(e.message),true);}
})();
