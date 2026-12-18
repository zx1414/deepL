"use strict";

const $=(s,root=document)=>root.querySelector(s);
const $$=(s,root=document)=>Array.from(root.querySelectorAll(s));
const byId=id=>document.getElementById(id);
const pad=i=>String(i).padStart(2,"0");
const stageNames=["动手实验","写代码","独立复做"];
const flags=["seen","passed","reviewed"];
const done=i=>flags.every(flag=>entry(i)[flag]);
const entry=(i=state.current)=>state.items[i];
const pending=i=>entry(i).pending||[];
const chapterFor=i=>chapters.find(c=>i>=c.start&&i<=c.end);
const config=(i=state.current)=>Object.assign(defaults(i),entry(i).settings);
function runSettings(i){
  if(i===1){
    const {group,a}=config(1);return {group,a};
  }
  return [7,15].includes(i)?config(i):{};
}
const nextStep=i=>Math.max(0,flags.findIndex(k=>!entry(i)[k]));
const isNarrow=()=>window.innerWidth<1000;
const configKey=i=>JSON.stringify(entry(i).settings);
const results={}, reports={}, visibleHints={},oldDraft={};
const openGroups=new Set([1,4]);
let state,rev,tasks,data,hasTorch,serial=0,written=0,conflict=false,writing=null,timer,toastTimer,busy=-1,dragging=null;
let focusBefore=null;
const modal=byId("modal");
function toast(text,timeout=3200){
  clearTimeout(toastTimer);
  byId("notice").textContent=text;
  byId("notice").classList.add("show");
  if(timeout)toastTimer=setTimeout(()=>byId("notice").classList.remove("show"),timeout);
}
function saving(label,error=false){
  byId("saved").innerHTML=icon(error?"warning":"cloud",17)+`<span>${esc(label)}</span>`;
  byId("saved").classList.toggle("danger",error);
}
async function post(route,payload){
  const r=await fetch(route,{method:"POST",headers:{"Content-Type":"application/json","X-DeepL":"1"},body:JSON.stringify(payload)});
  const value=await r.json();
  if(!r.ok){
    if(route==="save"&&r.status===409)conflict=true;
    throw Error(value.error||"本地服务连接中断。");
  }
  return value;
}
function change(){
  serial++;
  if(!conflict)saving("正在保存");
  clearTimeout(timer);
  timer=setTimeout(()=>flush().catch(()=>{}),280);
}
async function flush(){
  if(conflict)throw Error("其他窗口已保存新版本。请先复制草稿，再刷新页面。");
  if(writing)return writing;
  if(written===serial)return;
  writing=(async()=>{
    try{
      while(written<serial){
        const mark=serial;
        const saved=await post("save",{state,rev});
        rev=saved.rev;written=mark;
      }
      saving("已保存在本机");
    }catch(err){
      saving("尚未保存",true);
      toast(err.message,0);
      throw err;
    }finally{writing=null}
  })();
  return writing;
}
function gotoLesson(i,step=nextStep(i)){
  if(i<1||i>=lessons.length)return;
  if(modal.open)modal.close();
  state.current=i;state.step=step;
  openGroups.add(chapterFor(i).start);
  document.body.classList.remove("menu-open");
  render();change();
  window.scrollTo({top:0,behavior:"instant"});
  if(!isNarrow())$(".lessonLink.active")?.scrollIntoView({block:"nearest"});
}
function lessonButtons(){
  return chapters.map((c,j)=>{
    const active=state.current>=c.start&&state.current<=c.end;
    return `<section class="group ${active?"focus":""}"><button class="groupTitle" data-group="${c.start}" aria-expanded="${openGroups.has(c.start)}">
      <span>第${"一二三四"[j]}章</span>${c.name}${icon("down",15)}</button>
      ${openGroups.has(c.start)?`<div class="links">${Array.from({length:c.end-c.start+1},(_,k)=>{
        const i=c.start+k,it=entry(i),act=state.current===i;
        return `<button data-lesson="${i}" class="lessonLink ${act?"active":""} ${done(i)?"complete":""}" ${act?'aria-current="page"':""}>
          <span class="number">${done(i)?icon("check",15):pad(i)}</span><span>${lessons[i].nav}</span>
          ${act?icon("right",15):it.seen||it.passed||it.reviewed?'<span class="part-mark"></span>':""}
        </button>`;
      }).join("")}</div>`:""}</section>`;
  }).join("");
}
function sidebar(){
  const count=lessons.slice(1).filter((l,j)=>done(j+1)).length;
  const steps=state.items.slice(1).reduce((total,e)=>total+flags.filter(k=>e[k]).length,0);
  byId("progress").innerHTML=`<div class="prog-head"><span>学习进度</span><span><b>${count}</b> / 15 课</span></div>
      <div class="progressbar" role="progressbar" aria-label="学习步骤完成比例" aria-valuenow="${Math.round(steps/45*100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${steps/45*100}%"></i></div>`;
  const y=byId("course").scrollTop;
  byId("course").innerHTML=lessonButtons();
  byId("course").scrollTop=y;
  const reviews=state.items.reduce((count,it)=>count+(it.pending?.length||0),0);
  byId("review-count").textContent=reviews||"";
}
function header(){
  const i=state.current,l=lessons[i],c=chapterFor(i);
  document.title=l.nav+" · deepL 学习实验室";
  byId("crumbs").innerHTML=`<span>学习路线</span>${icon("right",14)}<span>${c.name}</span>${icon("right",14)}<b>第 ${pad(i)} 课</b>`;
  byId("hero").innerHTML=`<div class="intro"><div class="title-row"><h1>${l.title}</h1><span class="time">${icon("time",15)}约 ${l.minutes} 分钟</span></div>
     <p>${l.lead}</p></div>
     <div class="pager"><button data-lesson="${i-1}" ${i===1?"disabled":""} title="上一课" aria-label="上一课">${icon("left",17)}</button>
     <button data-lesson="${i+1}" ${i===15?"disabled":""} title="下一课" aria-label="下一课">${icon("right",17)}</button></div>`;
}
function stages(){
  const e=entry();
  byId("steps").innerHTML=stageNames.map((s,j)=>`<button class="${state.step===j?"on":""} ${e[flags[j]]?"ready":""}" data-step="${j}" ${state.step===j?'aria-current="step"':""}>
    <b>${e[flags[j]]?icon("check",14):j+1}</b><span>${s}</span></button>`).join("");
}
function render(){
  sidebar();header();stages();
  if(state.step===0)observation();
  if(state.step===1)codeScreen();
  if(state.step===2)quizScreen();
}
function finishButton(i,step){
  let target=step+1;
  if(step===2){
    target=flags.findIndex(f=>!entry(i)[f]);
    if(target<0&&i===15)return `<button class="primary wide" data-action="summary">${icon("done")}查看学习记录</button>`;
    if(target<0)return `<button class="primary wide" data-lesson="${i+1}">下一课 · ${lessons[i+1].nav} ${icon("arrow")}</button>`;
  }
  const title=step===2?`回到「${stageNames[target]}」`:`下一步 · ${stageNames[target]}`;
  return `<button class="primary wide" data-step="${target}">${title} ${icon("arrow")}</button>`;
}
function bridge(i){
  const l=lessons[i];
  return `<button class="bridge" data-action="knowledge">
    <span class="icon-square">${icon("book",20)}</span><span><b>${l.bridge}</b><small>看概念和手算例子</small></span>${icon("right",18)}</button>`;
}
function hints(key,lines){
  const count=visibleHints[key]||0;
  return `<div class="hints">${count?`<div class="hint-body">${lines.slice(0,count).map((line,j)=>`<p><b>提示 ${j+1}</b>　${esc(line)}</p>`).join("")}</div>`:""}
     <button class="hintbtn" data-hint="${key}" data-max="${lines.length}">${icon("bulb",17)}
       ${!count?"给我一点提示":count<lines.length?"再看一条提示":"收起提示"} ${lines.length>1?`<small>${count}/${lines.length}</small>`:""}</button>
  </div>`;
}
function guide(i){
  const l=lessons[i],report=reports["lab"+i],ok=report?.ok||(!report&&entry(i).seen&&entry(i).seenConfig===configKey(i));
  return `<div class="guide card">
    <div class="guide-label">${icon("target",19)}实验目标</div>
    <h3>${l.target}</h3><p>${l.request}</p>
    <div class="guide-action">${icon("eye",17)}<span>${l.action}</span></div>
    ${!ok?hints("lab"+i,[l.hint]):""}
    <div role="status" class="response">${ok?`<div class="success">${icon("done",19)}<div><b>观察通过</b><p>${l.after}</p></div></div>`:report?.message?`<div class="retry">${esc(report.message)}</div>`:""}</div>
    ${ok&&i===1?`<button class="textbtn again" data-action="proof">为什么是均值？看三步推导</button>`:""}
    ${ok&&i!==1?`<button class="textbtn again" data-action="lab-check">再检查一次</button>`:""}
    ${ok?finishButton(i,0):`<button class="primary wide" data-action="lab-check">${i===15?"确认实验方案":"检查我的选择"}${icon("arrow",18)}</button>`}
  </div>${bridge(i)}`;
}
function observation(){
  const i=state.current,l=lessons[i],s=config(),parts=labContent(i,s,data);
  byId("lesson").innerHTML=`<div class="grid">
    <div class="card lab" id="lab">
      <div class="lab-head"><h2>${icon("chart",23)}${l.lab}</h2><div class="inline head-actions"><div id="lab-head-switch">${parts.head||""}</div><button class="iconbtn" title="重置实验" data-action="resetLab" aria-label="重置实验">${icon("reset",17)}</button></div></div>
      <div class="viz" id="viz">${parts.viz}</div>
      <div id="ctrl" class="controls">${parts.ctrl||""}</div>
    </div>
    <div class="right-stack" id="guide">${guide(i)}</div>
  </div>`;
}
function refreshLab(partial=false){
  const i=state.current,s=config(i);
  const parts=labContent(i,s,data);
  byId("viz").innerHTML=parts.viz;
  if(!partial){
    byId("lab-head-switch").innerHTML=parts.head||"";
    byId("ctrl").innerHTML=parts.ctrl||"";
  }else{
    $$("[data-range]").forEach(el=>{
      const name=el.dataset.range;
      el.value=s[name];
      el.style.setProperty("--percent",`${(s[name]-el.min)/(el.max-el.min)*100}%`);
      $(`[data-out="${name}"]`).textContent=fmt(s[name],4)+(name[0]==="p"?"%":"");
    });
  }
  const explain=byId("guide");
  if(reports["lab"+i]||explain.querySelector(".success")||entry(i).seenConfig===configKey(i)){
    delete reports["lab"+i];explain.innerHTML=guide(i);
  }
  change();
}
function mutate(f,partial=false){
  const s=config();
  f(s);
  entry().settings=s;
  refreshLab(partial);
}
function labCheck(){
  const i=state.current,m=inspectExperiment(i,config(),data);
  reports["lab"+i]={ok:!m,message:m};
  if(!m){
    entry().seen=true;entry().seenConfig=configKey(i);
    change();stages();sidebar();
  }
  byId("guide").innerHTML=guide(i);
  if(window.innerWidth<820)byId("guide").scrollIntoView({block:"nearest"});
}


function paintCode(source){
  const token=/(#[^\n]*|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\b(?:def|return|import|from|as|if|else|elif|for|in|is|not|while|and|or|lambda|pass|with|break|continue|class|True|False|None)\b|\b(?:sum|print|range|int|float|len|zip|enumerate|list|abs|round|bool|tuple|dict|set|min|max|isinstance)\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*(?=\s*\())/g;
  let buf="",last=0;
  for(const m of source.matchAll(token)){
    const v=m[0];
    let type="keyword";
    if(v[0]==="#")type="comment";
    else if(/['"]/.test(v[0]))type="string";
    else if(/^\d|^(True|None|False)$/.test(v))type="num";
    else if(/^\s*\(/.test(source.substring(m.index+v.length))&&!["return","for","if"].includes(v))type="func";
    buf+=esc(source.slice(last,m.index))+`<span class="tok-${type}">${esc(v)}</span>`;
    last=m.index+v.length;
  }
  return buf+esc(source.slice(last))+"\n";
}
function editor(i){
  return `<div class="editor" id="edit${i}">
    <div class="editor-top"><span class="pylogo">Py</span><b>${tasks[i].file}</b>
      <button data-restore="${i}" title="可以撤销一次恢复操作" class="restore">${icon("reset",15)}<span>${oldDraft[i]?"撤销恢复":"恢复初始代码"}</span></button></div>
    <div class="input-area"><div class="gutter" aria-hidden="true"></div><div class="type-area">
      <pre class="highlight" aria-hidden="true"></pre>
      <textarea class="source" aria-label="Python 作答区" data-source="${i}" spellcheck="false" autocapitalize="off" autocomplete="off" maxlength="24000" wrap="off"></textarea>
    </div></div>
    <div class="editor-foot"><span><i></i>Python ${i>=11?"· PyTorch":"· 本机"}</span>
      <button class="run" data-run="${i}" ${busy!==-1?"disabled":""}>${busy===i?'<span class="spinner"></span>运行中…':icon("play",15)+"运行检查"}<kbd>Ctrl ↵</kbd></button></div>
  </div>`;
}
function syncEditor(i){
  const el=byId("edit"+i);
  if(!el)return;
  const input=$(".source",el);
  $(".highlight",el).innerHTML=paintCode(input.value);
  $(".gutter",el).innerHTML=input.value.split("\n").map((v,j)=>`<div class="${results[i]?.line===j+1?"err-line":""}">${j+1}</div>`).join("");
  $(".restore span",el).textContent=oldDraft[i]?"撤销恢复":"恢复初始代码";
  syncScroll(el);
}
function syncScroll(box){
  const input=$(".source",box);
  $(".highlight",box).style.transform=`translate(${-input.scrollLeft}px,${-input.scrollTop}px)`;
  $(".gutter",box).style.transform=`translateY(${-input.scrollTop}px)`;
}
function initEditor(i){
  const el=byId("edit"+i),input=$(".source",el);
  input.value=entry(i).code;
  input.addEventListener("scroll",()=>syncScroll(el));
  syncEditor(i);
}
function updateDraft(i,text){
  const e=entry(i);
  if(e.code===text)return;
  e.code=text;e.passed=false;delete results[i];delete e.run;delete e.lastMessage;
  if(i===13||i===14){entry(15).passed=false;delete results[15];delete entry(15).run;delete entry(15).lastMessage}
  if(i===13){delete results[14];delete entry(14).run;delete entry(14).lastMessage}
  if(oldDraft[i]&&e.code!==tasks[i].starter)delete oldDraft[i];
  change();syncEditor(i);
  if(byId("out"+i))byId("out"+i).innerHTML=output(i);
  if(i>0){stages();sidebar();updateCodeButton()}
}
function editKeys(ev,el){
  const i=+el.dataset.source;
  if((ev.ctrlKey||ev.metaKey)&&ev.key==="Enter"){
    ev.preventDefault();runCode(i);return;
  }
  if(!["Tab","Enter","Backspace"].includes(ev.key)||ev.ctrlKey||ev.metaKey||ev.altKey)return;
  const src=el.value,start=el.selectionStart,end=el.selectionEnd;
  const before=src.slice(src.lastIndexOf("\n",start-1)+1,start);
  const indent=before.match(/^ */)[0];
  let insert,from=start;
  if(ev.key==="Tab"){
    if(start!==end||ev.shiftKey){
      from=start-before.length;
      const selected=src.substring(from,end);
      insert=selected.replace(/(^|\n)(?!$)/g,"$1    ");
      if(ev.shiftKey)insert=selected.replace(/(^|\n) {1,4}/g,"$1");
    }else insert=" ".repeat(4-before.length%4);
  }else if(ev.key==="Enter")insert="\n"+indent+(/:\s*(#.*)?$/.test(before)?"    ":"");
  else if(start===end&&indent.length>0&&before===indent){
    from=start-(indent.length%4||4);
    insert="";
  }else return;
  ev.preventDefault();
  el.setSelectionRange(from,end);
  if(insert===""||!document.execCommand("insertText",false,insert)){
    el.setRangeText(insert,from,end,"end");
    updateDraft(i,el.value);
  }
  if(ev.key==="Tab"&&start!==end)el.setSelectionRange(from,from+insert.length);
}
function chartResult(i,r){
  if(!r)return "";
  let html=`<div class="run-figure"><div class="between"><h3>${esc(r.name)}</h3>
     <div class="keys">${key("训练",violet)}${r.valid?key("验证",coral):""}</div></div>
     ${r.params?`<p class="caption">本次运行 · ${r.params.width?"宽度 "+esc(r.params.width)+" · ":""}学习率 ${esc(r.params.lr)} · ${esc(r.params.epochs??r.params.steps)} 轮</p>`:""}
     ${trend(r.line,r.valid,"实际运行的误差记录")}`;
  if(r.switches)html+=`<div class="switch-out">${r.switches.map((v,j)=>`<span>${["00","01","10","11"][j]} <b>${pct(v)}</b></span>`).join("")}</div>`;
  if(r.valid){
    html+=metrics(["固定基线",r.baseline.toFixed(4)],["训练误差",r.line.at(-1).toFixed(4),"purple"],["验证误差",r.valid.at(-1).toFixed(4),"orange"]);
    html+=`<p class="caption">${r.worlds.map(([w,n,v])=>`世界 ${w} · ${n} 条 · 误差 ${v.toFixed(4)}`).join("　　 ")}</p>`;
  }
  html+=`<button class="textbtn" data-export="${i}">${icon("download",16)}保存曲线数据 CSV</button></div>`;
  return html;
}
function output(i){
  const r=results[i],e=entry(i);
  if(busy===i)return `<div class="output-msg"><span class="spinner"></span>正在本机运行${i>=11?"，首次加载 PyTorch 需要几秒":"小样本检查"}…</div>`;
  if(!r&&e.passed)return `<div class="output-msg ok">${icon("done")}<div>这份代码上次已通过检查。${e.lastMessage?`<p>${esc(e.lastMessage)}</p>`:""}</div></div>`+chartResult(i,e.run);
  if(!r)return `<div class="output-msg">${icon("code")}把计算写到函数里，再点「运行检查」。</div>`;
  return `<div class="output-msg ${r.ok?"ok":"bad"}">${icon(r.ok?"done":"bulb",19)}
    <div><b>${r.ok?i===0?"热身通过":"代码检查通过":r.checks?.length?`前 ${r.checks.length} 组已通过，再看下一组`:"再试一次"}</b>
    <p>${esc(r.message)}</p></div></div>${r.log?`<pre class="console">${esc(r.log)}</pre>`:""}${chartResult(i,r.run)}`;
}
function updateCodeButton(){
  const i=state.current;
  if(byId("continueCode"))byId("continueCode").innerHTML=entry(i).passed?finishButton(i,1):"";
}
function codeScreen(){
  const i=state.current,t=tasks[i],s=config();
  const prereqs=[13,14].filter(n=>!entry(n).passed);
  const params=i===1?`第 ${s.group+1} 组读数　a = ${fmt(s.a)}`:i===7?`学习率 ${s.lr}　${s.steps} 轮`:i===15?`宽度 ${s.width}　学习率 ${s.lr}　${s.epochs} 轮`:"";
  let extra=params?`<div class="config-tag">${params} <button class="textbtn" data-step="0">调整</button></div>`:"";
  if(i===15&&s.feature!==0)extra+='<div class="retry">先选好预测时能用的线索。<button class="textbtn" data-step="0">回到实验配置</button></div>';
  if(i===15&&prereqs.length)extra+=`<div class="retry">还需要你的代码 ${prereqs.map(j=>`<button class="textbtn" data-lesson="${j}" data-page="1">第 ${j} 课</button>`).join("")}</div>`;
  byId("lesson").innerHTML=`<div class="grid coding">
    <div class="left-stack">${extra}${editor(i)}
    <div class="card result-card"><div class="between"><h3>运行结果</h3><span class="meta">已运行 <b id="attempts">${entry(i).attempts}</b> 次</span></div>
       <div id="out${i}" role="status">${output(i)}</div><div id="trials">${i===15?trialTable():""}</div>
    </div></div>
    <div class="right-stack"><div class="card guide code-guide">
      <div class="guide-label">${icon("code",19)}本次练习</div>
      <h3>补全 <code>${esc(t.name)}</code> 函数</h3>
      <p>${esc(t.objective)}</p><div class="example"><span>输入与输出示例</span><code>${esc(t.example)}</code></div>
      ${!hasTorch&&i>=11?'<p class="retry">需要本机 PyTorch 环境。准备步骤见《开始学习.md》。</p>':""}
      <div id="codeHints">${hints("code"+i,t.hints)}</div>
      <div id="continueCode"></div>
      <div class="reading-tools">
        <button class="textbtn" data-action="reading">${icon("code",16)}读一段 · ${readings[i][0]}</button>
        <button class="textbtn" data-action="warmup">${icon("book",16)}Python 语法速查</button>
      </div>
    </div>${bridge(i)}<p class="caption safety">检查会在本机运行 Python，请只运行自己信任的代码。</p></div></div>`;
  initEditor(i);updateCodeButton();
}
function trialTable(){
  const trials=entry(15).trials;
  if(!trials.length)return "";
  const [a,b]=trials;
  let guide="试着只改一项设置，再运行一次。每列误差都越小越好。";
  if(b){
    const delta=a.score-b.score;
    const changes=[["width","宽度"],["lr","学习率"],["epochs","轮数"]].filter(([k])=>a[k]!==b[k]);
    const diff=Math.abs(delta)<.00005?"几乎不变":(delta>0?"上升":"下降")+Math.abs(delta).toFixed(4);
    const kept=changes.length===1?"本次只改了"+changes[0][1]:changes.length?"本次改了多项设置":"本次三项设置相同";
    guide=`${kept}，总验证误差${diff}。两个世界的变化方向相同吗？`;
  }
  return `<h3 class="trial-title">最近的实验</h3><p class="caption">最新一次排在第一行。世界 73 和 101 分别列出验证误差。</p>
    <div class="table-scroll"><table aria-label="最近六次实验"><thead><tr><th>宽度</th><th>学习率</th><th>轮数</th><th>训练</th><th>验证</th><th>世界 73</th><th>世界 101</th></tr></thead>
    <tbody>${trials.map(r=>`<tr><td>${esc(r.width)}</td><td>${esc(r.lr)}</td><td>${esc(r.epochs)}</td><td>${fmt(r.last,4)}</td><td>${fmt(r.score,4)}</td>
      <td>${r.perWorld?fmt(r.perWorld[0],4):"—"}</td><td>${r.perWorld?fmt(r.perWorld[1],4):"—"}</td></tr>`).join("")}</tbody></table></div>
    <p class="trial-note">${guide}</p><button class="textbtn" data-step="0">调整实验 ${icon("arrow",15)}</button>`;
}
async function runCode(i){
  if(busy!==-1)return;
  const e=entry(i),original=e.code;
  const settings=runSettings(i);
  if(i===15&&settings.feature!==0){toast("先在动手实验里选好预测时能用的线索。");return}
  const prereq=entry(13).code+entry(14).code;
  busy=i;
  $$("[data-run]").forEach(b=>b.disabled=true);
  if(byId("out"+i))byId("out"+i).innerHTML=output(i);
  try{
    await flush();
    const r=await post("run",{index:i,rev,settings});
    if(original!==e.code||(i>=14&&prereq!==entry(13).code+entry(14).code)){
      toast("代码已改动，刚才的旧结果没有写入。再运行一次即可。");return;
    }
    if(JSON.stringify(settings)!==JSON.stringify(runSettings(i))){
      toast("配置已改变，请再运行一次。");return;
    }
    e.attempts++;e.passed=!!r.ok;
    if([1,2,3,7,14,15].includes(i)&&r.ok)e.lastMessage=r.message;
    if(!r.run)delete e.run;
    results[i]=r;
    if(r.run){
      e.run=r.run;
      if(i===15){
        e.trials.unshift({...settings,last:r.run.line.at(-1),score:r.run.valid.at(-1),perWorld:r.run.worlds.map(w=>w[2])});
        e.trials=e.trials.slice(0,6);
      }
    }
    change();
  }catch(err){results[i]={ok:false,message:err.message}}
  finally{
    busy=-1;
    $$("[data-run]").forEach(b=>{b.disabled=false;b.innerHTML=icon("play",15)+"运行检查<kbd>Ctrl ↵</kbd>"});
    if(byId("out"+i)){
      byId("out"+i).innerHTML=output(i);
      syncEditor(i);
    }
    if(byId("attempts")&&i===state.current)byId("attempts").textContent=e.attempts;
    if(i===15&&byId("trials"))byId("trials").innerHTML=trialTable();
    stages();sidebar();updateCodeButton();
    if(i===0&&e.passed&&modal.open&&byId("out0"))byId("out0").insertAdjacentHTML("beforeend",'<button class="secondary" data-action="close">返回当前练习</button>');
  }
}
function download(i){
  const r=results[i]?.run||entry(i).run;if(!r)return;
  const records=r.line.map((v,j)=>[j,v,...(r.valid?[r.valid[j]]:[])].join(","));
  const blob=new Blob([["step,train"+(r.valid?",validation":""),...records].join("\n")],{type:"text/csv"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=`deepL-${pad(i)}-loss.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}


function quizScreen(){
  const i=state.current,e=entry(i),l=lessons[i],quiz=l.quiz[e.variant%l.quiz.length];
  const report=reports["quiz"+i],ok=report?report.ok:e.reviewed&&e.solvedVariant===e.variant;
  const field=quiz.choices?options("quiz",quiz.choices,report?.answer??-1):
    `<div class="answerline"><label for="numeric">我的答案</label><input id="numeric" inputmode="decimal" placeholder="输入数值或分数" value="${esc(report?.answer??"")}" autocomplete="off"></div>`;
  const status=ok?`<div class="success">${icon("done",19)}<div><b>复做通过</b><p>${quiz.reason}</p></div></div>`:
    report?.message?`<div class="retry">${esc(report.message)}</div>`:"";
  byId("lesson").innerHTML=`<div class="grid review">
    <div class="card question">
      <div class="between"><div class="guide-label">${icon("pencil",19)}换题复做</div>
      <button class="textbtn" data-action="other">${icon("swap",16)}换一道</button></div>
      <h2>${quiz.text}</h2>
      ${ok?"":field}
      <div class="response" id="quiz-response" role="status">${status}</div>
      ${ok?finishButton(i,2):'<button class="primary" data-action="grade">提交判断 '+icon("arrow",18)+'</button>'}
    </div>
    <div class="right-stack"><div class="card guide"><div class="guide-label">${icon("book",19)}本课回顾</div>
      <h3>${done(i)?"这一课已完成":"先独立试一次"}</h3>
      <p>${done(i)?"你可以再做一题，或者把最容易混淆的一点写进笔记。":"先合上例子和提示，试试换一组条件能否独立判断。没做对的题会放回复习本。"}</p>
      <div class="checklist">${stageNames.map((name,j)=>`<button data-step="${j}" class="${e[flags[j]]?"pass":""}">${icon(e[flags[j]]?"done":"time",17)}${name}${icon("right",15)}</button>`).join("")}</div>
      <button class="textbtn" data-action="notebook">${icon("note",16)}写下我的理解</button>
    </div>${bridge(i)}</div></div>`;
}
function grade(){
  const e=entry(),i=state.current,qs=lessons[i].quiz;
  const quiz=qs[e.variant%qs.length];
  let v,correct;
  const prev=reports["quiz"+i];
  if(quiz.choices){
    v=prev?.answer;
    if(!Number.isInteger(v)){toast("先选择一项，再提交。");return}
    correct=v===quiz.correct;
  }else{
    const raw=byId("numeric").value.trim().replaceAll("−","-").replaceAll(" ","");
    const numbers=raw.split("/");
    const x=Number(numbers[0])/(numbers.length===2?Number(numbers[1]):1);
    if(!numbers.every(s=>s!==""&&Number.isFinite(Number(s)))||numbers.length>2||!Number.isFinite(x)){
      toast("请填写一个有效数字或分数，例如 1.5 或 3/2。");return;
    }
    v=raw;correct=Math.abs(x-quiz.answer)<=quiz.tol+1e-10;
  }
  const variant=e.variant%qs.length;
  if(correct){
    e.solvedVariant=e.variant;e.reviewed=true;
    e.pending=pending(i).filter(v=>v!==variant);
  }else{
    e.wrong++;
    e.pending=[...new Set([...pending(i),variant])];
  }
  reports["quiz"+i]={ok:correct,answer:v,message:correct?"":"这次没有答对，已加入复习本。再核对每个量的含义，或先回实验台换一组数。"};
  change();stages();sidebar();quizScreen();
}
function otherQuiz(){
  const e=entry();
  e.variant++;
  delete reports["quiz"+state.current];
  reports["quiz"+state.current]={ok:false};
  change();quizScreen();
}
function dialog(title,html,wide=false){
  focusBefore=document.activeElement;
  modal.className=wide?"wide-modal":"";
  modal.innerHTML=`<div class="modal-head"><h2 id="modal-title">${title}</h2><button data-action="close" class="iconbtn" aria-label="关闭">${icon("close",20)}</button></div>
    <div class="modal-body">${html}</div>`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function showProof(){
  const nums=data.samples[config(1).group],m=mean(nums);
  dialog("为什么均值让损失最小？",`<p>这组读数是 ${nums.join("、")}。用 ȳ 表示它们的平均值 ${fmt(m)}。</p>
    <h3>1　每次误差都绕过均值</h3><p>在差里加上再减去 ȳ，得到 yᵢ − a = (yᵢ − ȳ) + (ȳ − a)。</p>
    <h3>2　平方展开，找会抵消的部分</h3><p>中间一项是 2(yᵢ − ȳ)(ȳ − a)。后一个括号对所有读数都一样，前一个括号加起来恰好为零。</p>
    <div class="formula-panel">${nums.map(y=>`(${fmt(y-m)})`).join(" + ")} = 0</div>
    <h3>3　留下两项，对所有读数求平均</h3>
    <div class="formula-panel">L(a) = ${fmt(sumSq(nums,m)*nums.length,4)} / ${nums.length} + (a − ${fmt(m)})²</div>
    <p>固定这批读数后，第一项不会随 a 改变。第二项最小是 0，且 a 等于均值时才取到。试着让 a 再偏离 1，预测损失会多多少？</p>
    <button class="primary" data-action="close">回到实验台 ${icon("arrow",17)}</button>`);
}
function showKnowledge(){
  const l=lessons[state.current];
  dialog(l.bridge,`<div class="formula-panel">${l.formula}</div><p>${l.intro}</p>
     <h3>先在纸上试试</h3><p>${l.example}</p><div class="soft-note">${icon("bulb",19)}<p>${l.detail}</p></div>
     <button class="primary" data-action="close">回到练习 ${icon("arrow",17)}</button>`);
}
function notebook(){
  dialog("本课笔记",`<p class="meta">${pad(state.current)}　${lessons[state.current].title}</p>
    <textarea id="notes" maxlength="12000" aria-label="本课笔记" placeholder="记录一个观察，或者写下这次容易混淆的地方。"></textarea>
    <div class="between"><span id="noteStatus" class="meta">保存在本机 · 我的练习</span><button class="primary" data-action="save-note">保存并返回</button></div>`);
  byId("notes").value=entry().note;
  byId("notes").focus();
}
function reviewBook(summary=false){
  const list=lessons.slice(1).map((l,j)=>({l,i:j+1,e:entry(j+1)}));
  const rows=which=>which.map(({l,i,e,variant})=>`<button class="record" data-lesson="${i}" data-page="${variant!==undefined?2:nextStep(i)}" ${variant!==undefined?`data-variant="${variant}"`:""}>
    <span>${pad(i)}</span><div><b>${l.nav}</b><small>${variant!==undefined?"待复做":done(i)?"已完成":`${flags.filter(k=>e[k]).length} / 3 步`}　·　运行 ${e.attempts} 次</small>${variant!==undefined?`<p>${esc(l.quiz[variant].text)}</p>`:e.note?`<p>${esc(e.note)}</p>`:""}</div>${icon("right",16)}</button>`).join("");
  const queue=list.flatMap(row=>pending(row.i).map(variant=>({...row,variant})));
  const recent=list.filter(({i,e})=>e.note||(e.wrong&&!pending(i).length));
  dialog(summary?"学习记录":"复习本",`<p class="meta">已完成 ${list.filter(({i})=>done(i)).length} / 15 课　·　总计运行 ${list.reduce((s,{e})=>s+e.attempts,0)} 次</p>`+
    (summary?rows(list):`<h3>待复做 · ${queue.length}</h3>${rows(queue)||'<p class="muted">目前没有待复做的题。独立复做答错后，会自动加入这里。</p>'}
     <h3>笔记与订正</h3>${rows(recent)||'<p class="muted">你写过的笔记和已经订正的题会出现在这里。</p>'}
     <button class="textbtn" data-action="summary">${icon("layers")}全部课程记录</button>`));
}
function readExample(){
  const [title,question,source,stdout,note]=readings[state.current];
  dialog(title,`<p>${esc(question)}</p>
    <pre class="snippet">${paintCode(source).trimEnd()}</pre>
    <details class="peek"><summary>先猜输出，再点这里核对</summary>
      <pre class="console">${esc(stdout)}</pre>
      <p>${esc(note)}</p>
    </details>
    <button class="primary" data-action="close">回到我的代码 ${icon("arrow",17)}</button>`);
}
function warmup(){
  dialog("Python 热身",`<p>只想先试一下语法？下面的小题可以随时做，不计入课程进度。</p>
   <div class="syntax"><div><code>def f(x):</code>定义函数，x 是传入的值。</div>
   <div><code>return x * 2</code>交回两倍的 x，函数内缩进四个空格。</div>
   <div><code>len(xs)　sum(xs)</code>列表的长度与总和。下标从 0 开始。</div>
   <div><code>for x in xs:</code>依次取出列表里的每一项，下一行再缩进。</div>
   <div><code>/　**　@</code>分别表示除法、乘方和矩阵乘法。</div>
   <div><code>print(x)</code>查看中间值。输出会出现在检查结果下方。</div></div>
   <h3>小练习 · 把 90 秒换成分钟</h3><p>${tasks[0].objective}</p>
   ${editor(0)}<div id="out0" role="status">${output(0)}</div><div id="warmHints">${hints("code0",tasks[0].hints)}</div>`,true);
  initEditor(0);
}
function help(){
  dialog("在这里怎么学",`<p>先用你熟悉的样本均值和离差平方和，走完一次「提出猜想 → 写成程序 → 换题验证」。</p>
    <h3>每课只做三件事</h3>
    <ol><li>按实验目标操作图表，点检查。忘记概念时打开下方的手算例子。</li><li>自己补一个 Python 函数。看不懂语法就点「读一段」，先猜小程序的输出。按需展开提示，按 Ctrl + Enter 运行检查。</li><li>独立做一题。三步都通过才记为完成，答错的复做题会进入复习本。</li></ol>
    <h3>从哪开始</h3><p>可以跳到任何一课。还没写过 Python，就先试热身。最后的觅食实验会用到第 13 和 14 课中你写的代码。</p>
    <h3>我的文件</h3><p>代码在项目的「我的练习」文件夹里，笔记和进度在其中的「进度.json」。使用外部编辑器后请刷新窗口。代码在本机运行，只运行自己信任的内容。</p>
    <div class="soft-note">${icon("code")}<span>Python 在本机运行　·　${hasTorch?"PyTorch 已就绪":"第 11 课起需安装 PyTorch，见《开始学习.md》"}</span></div>
    <button class="secondary" data-action="warmup">打开 Python 热身 ${icon("arrow",16)}</button>`);
}


function toggleMenu(){
  document.body.classList.toggle(isNarrow()?"menu-open":"collapsed");
}
function clicked(button){
  const d=button.dataset,i=state.current;
  if(d.variant!==undefined){
    const j=+d.lesson,e=entry(j),n=lessons[j].quiz.length;
    e.variant=(Math.floor(e.variant/n)+1)*n+Number(d.variant);
    delete reports["quiz"+j];return gotoLesson(j,2);
  }
  if(d.lesson)return gotoLesson(+d.lesson,d.page===undefined?undefined:+d.page);
  if(d.step!==undefined)return gotoLesson(i,+d.step);
  if(d.group){
    const n=+d.group;if(openGroups.has(n))openGroups.delete(n);else openGroups.add(n);
    sidebar();return;
  }
  if(d.run!==undefined)return runCode(+d.run);
  if(d.export)return download(+d.export);
  if(d.restore!==undefined){
    const j=+d.restore,t=entry(j),el=$("#edit"+j+" .source");
    if(oldDraft[j]){
      el.value=oldDraft[j];delete oldDraft[j];
    }else if(t.code!==tasks[j].starter){
      oldDraft[j]=t.code;el.value=tasks[j].starter;
    }else{toast("当前就是初始代码。");return}
    updateDraft(j,el.value);el.focus();return;
  }
  if(d.hint){
    const key=d.hint;
    visibleHints[key]=((visibleHints[key]||0)+1)%(+d.max+1);
    if(key.startsWith("lab"))byId("guide").innerHTML=guide(i);
    else if(key==="code0")byId("warmHints").innerHTML=hints(key,tasks[0].hints);
    else byId("codeHints").innerHTML=hints(key,tasks[i].hints);
    const btn=$(`[data-hint="${key}"]`);
    btn?.scrollIntoView({block:"nearest"});return;
  }
  if(d.set==="quiz"){
    reports["quiz"+i]={answer:+d.value,ok:false};
    $$('[data-set="quiz"]').forEach(b=>b.setAttribute("aria-pressed",b===button));
    byId("quiz-response").innerHTML="";return;
  }
  if(d.set)return mutate(s=>s[d.set]=+d.value);
  if(d.world)return mutate(s=>{const value=+d.world;s.held=s.held.includes(value)?s.held.filter(v=>v!==value):s.held.concat(value)});
  if(d.remove!==undefined)return mutate(s=>s.order.splice(+d.remove,1));
  if(d.add!==undefined)return mutate(s=>s.order.push(+d.add));
  if(d.op)return mutate(s=>{
    if(d.op==="sample"){s.group=(s.group+1)%data.samples.length;s.a=7.5}
    if(d.op==="zero"){s.cache=0;s.back=0;s.cleared=true}
    if(d.op==="backprop"){s.cache-=4;s.back++}
  });
  switch(d.action){
    case "lab-check":labCheck();break;
    case "toggle":toggleMenu();break;
    case "resetLab":
      entry().settings={};delete reports["lab"+i];observation();change();toast("已重置本次实验，保留作答和进度。");break;
    case "grade":grade();break;
    case "other":otherQuiz();break;
    case "notebook":notebook();break;
    case "review":reviewBook();break;
    case "summary":reviewBook(true);break;
    case "warmup":warmup();break;
    case "reading":readExample();break;
    case "knowledge":showKnowledge();break;
    case "proof":showProof();break;
    case "help":help();break;
    case "save-note":flush().then(()=>modal.close()).catch(()=>{});break;
    case "close":modal.close();break;
  }
}
function moveDot(e){
  const g=dragging;
  if(!g||e.pointerId!==g.pointer)return;
  const norm=clamp(((e.clientX-g.left)/g.width*640-48)/(617-48),0,1);
  const el=$(`[data-range="${g.name}"]`);if(!el)return;
  const x=clamp(g.min+(g.max-g.min)*norm,+el.min,+el.max);
  const value=Number((Math.round(x/(+el.step))*(+el.step)).toFixed(4));
  if(config()[g.name]!==value)mutate(s=>s[g.name]=value,true);
}
function setup(){
  document.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(button&&!button.disabled&&state)clicked(button);
    if(event.target===modal){
      const r=modal.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)modal.close();
    }
  });
  modal.addEventListener("close",()=>{modal.innerHTML="";if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true})});
  document.addEventListener("input",e=>{
    const el=e.target;
    if(el.dataset.range)mutate(s=>s[el.dataset.range]=Number(el.value),true);
    else if(el.dataset.source!==undefined)updateDraft(+el.dataset.source,el.value);
    else if(el.id==="notes"){entry().note=el.value;change()}
  });
  document.addEventListener("keydown",e=>{
    if(e.isComposing)return;
    if(e.target?.classList.contains("source"))editKeys(e,e.target);
    if(e.key==="Enter"&&e.target.id==="numeric")grade();
    if(e.key==="Escape"&&!modal.open)document.body.classList.remove("menu-open");
    if((e.metaKey||e.ctrlKey)&&e.key==="s"){
      e.preventDefault();flush().then(()=>toast("练习已保存")).catch(()=>{});
    }
  });
  document.addEventListener("pointerdown",e=>{
    const svg=e.target.closest("[data-drag]");
    if(!svg||e.button!==0)return;
    const matrix=svg.getScreenCTM(),left=matrix.e,width=640*matrix.a;
    const d=svg.dataset;
    dragging={left,width,name:d.drag,min:+d.min,max:+d.max,pointer:e.pointerId};
    byId("viz").setPointerCapture(e.pointerId);moveDot(e);
  });
  document.addEventListener("pointermove",moveDot);
  for(const event of ["pointerup","pointercancel","lostpointercapture"])document.addEventListener(event,()=>dragging=null);
  window.addEventListener("beforeunload",e=>{
    if(serial>written){flush().catch(()=>{});e.preventDefault();e.returnValue=""}
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&written!==serial)flush().catch(()=>{})});
  window.addEventListener("blur",()=>{if(written!==serial)flush().catch(()=>{})});
}
async function boot(){
  $$("[data-icon]").forEach(el=>el.innerHTML=icon(el.dataset.icon,el.classList.contains("iconbtn")?20:18));
  try{
    const resp=await fetch("init");
    const body=await resp.json();
    if(!resp.ok)throw Error(body.error);
    ({state,rev,tasks,data,torch:hasTorch}=body);
    if(innerHeight>860)openGroups.add(8);
    if(innerHeight>1070)openGroups.add(12);
    openGroups.add(chapterFor(state.current).start);
    setup();render();saving("已保存在本机");
    if(state.notice)toast(state.notice,6500);
    $(".lessonLink.active")?.scrollIntoView({block:"nearest"});
    setInterval(()=>fetch("ping").catch(()=>saving("本机服务已断开",true)),30000);
  }catch(e){
    byId("lesson").innerHTML=`<div class="card question"><h2>无法打开练习</h2><p>${esc(e.message)}。请关闭窗口，重新双击「开始学习」。</p></div>`;
    console.error(e);
  }
}
boot();
