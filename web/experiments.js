"use strict";
const sequence=["清空旧梯度","前向预测","计算损失","反向传播","更新参数"];
const batchX=[[1,0],[0,1],[1,1]],batchW=[2,-2];
const initial=[null,
  {a:7.5,group:0,tab:0},{p0:35,p1:40},{held:[]},{w:.8,b:2.5},{x:6.5,h:.7},
  {lr:.13},{lr:.07,steps:12},{z:-1},{label:0},{shape:0,row:0},
  {row:0,kind:0},{cache:7,cleared:false,back:0},
  {order:[]},{mode:0,cut:.5},{lr:.03,epochs:80,width:8,feature:-1}
];
const defaults=i=>structuredClone(initial[i]);
function controls(name,label,value,min,max,step,suffix="",amber=false){
  return `<div class="adjust ${amber?"amber":""}">
    <div><label for="r-${name}">${label}</label><output for="r-${name}" data-out="${name}">${fmt(value,4)}${suffix}</output></div>
    <div class="range-line"><small>${min}</small><input type="range" data-range="${name}" id="r-${name}" min="${min}" max="${max}" value="${value}" step="${step}" style="--percent:${(value-min)/(max-min)*100}%"><small>${max}</small></div>
  </div>`;
}
function tabs(name,labels,chosen){
  return `<div class="seg">${labels.map((s,j)=>`<button data-set="${name}" data-value="${j}" aria-pressed="${j===chosen}">${s}</button>`).join("")}</div>`;
}
function options(name,labels,chosen){
  return `<div class="choices">${labels.map((s,j)=>`<button data-set="${name}" data-value="${j}" aria-pressed="${j===chosen}"><span>${String.fromCharCode(65+j)}</span>${s}</button>`).join("")}</div>`;
}
function metrics(...values){
  return `<div class="metrics">${values.map(([name,value,tone=""])=>`<div><small>${name}</small><b class="${tone}">${value}</b></div>`).join("")}</div>`;
}
const key=(text,color)=>`<span class="key" style="--tone:${color}">${text}</span>`;
function expOne(s,data){
  const nums=data.samples[s.group],v=sumSq(nums,s.a);
  const change=s.tab===1, top=Math.max(sumSq(nums,0),sumSq(nums,10));
  let figure;
  if(!change){
    const cap=Math.ceil(top/10)*10;
    figure=graph({ys:[0,cap],drag:"a",ylabel:"损失  L(a)",xlabel:"预测值  a",aria:`a 为 ${s.a} 时，平均平方误差为 ${fmt(v)}`,
      draw:({x,y,curve,marker,L})=>curve(a=>sumSq(nums,a),violet,true)+line(L,y(v),x(s.a),y(v),coral,1.4,'stroke-dasharray="4 5" opacity=".68"')+marker(s.a,v,`a = ${fmt(s.a)}`)});
  }else{
    figure=graph({xs:[.4,6.6],ys:[0,10],xt:[1,2,3,4,5,6],yt:[0,2,4,6,8,10],ylabel:"测量读数",xlabel:"样本序号",
      aria:`六个读数分别是 ${nums.join("、")}，橙线为统一预测值 ${s.a}`,
      draw:({x,y,L,R})=>line(L,y(s.a),R,y(s.a),coral,2.6)+
        nums.map((v,i)=>line(x(i+1),y(v),x(i+1),y(s.a),violet,2.4,'stroke-dasharray="4 4"')+
        dot(x(i+1),y(v),violet,7)+svgText(x(i+1),y(v)+(v>=s.a?-13:23),v,ink,14)).join("")});
  }
  return {head:tabs("tab",["损失曲线","逐项误差"],s.tab),
    viz:`<div class="samples"><span>样本</span>${nums.map(n=>`<b>${n}</b>`).join("")}<button class="textbtn ml" data-op="sample">${icon("swap",16)}换一组</button></div>
    ${figure}<div class="meter"><div><span class="tiny-dot orange"></span><span>预测值 <i>a</i></span><strong>${s.a.toFixed(1)}</strong></div>
    <div><span class="tiny-dot purple"></span><span>平均平方误差</span><strong>${v.toFixed(2)}</strong></div></div>`,
    ctrl:controls("a","调整预测值 a",s.a,0,10,.1,"",true)};
}
function groupViz(s,data){
  let loss=0,total=0;
  const groups=data.groups.map((g,i)=>{
    const p=s["p"+i]/100;
    loss+=g.hits*(1-p)**2+(g.n-g.hits)*p**2; total+=g.n;
    return `<div class="group-row"><div><strong>${i?"有近食":"无近食"}</strong><span>${g.hits} 次成功 / 共 ${g.n} 次</span></div>
      <div class="bar"><i style="width:${100*g.hits/g.n}%"></i><b style="left:${p*100}%"></b></div>
      <div class="bar-scale"><small>0</small><small>50%</small><small>100%</small></div></div>`;
  });
  return {viz:`<div class="keys">${key("样本频率",violet)}${key("你的预测",coral)}</div>${groups}
    ${metrics(["训练样本",total],["平均平方误差",(loss/total).toFixed(4),"purple"])}`,
    ctrl:controls("p0","无近食",s.p0,0,100,1,"%",true)+controls("p1","有近食",s.p1,0,100,1,"%",true)};
}
function worldViz(s,data){
  const valid=data.worlds.filter(w=>s.held.includes(w.seed)).reduce((sum,w)=>sum+w.n,0);
  return {viz:`<div class="keys">${key("训练集",violet)}${key("验证集",green)}</div><div class="worlds">
    ${data.worlds.map(w=>`<button class="world" data-world="${w.seed}" aria-pressed="${s.held.includes(w.seed)}"><span>世界 <b>${w.seed}</b></span>
      <span>${w.n} 条</span><b>${s.held.includes(w.seed)?"验证":"训练"} ${icon("swap",16)}</b></button>`).join("")}</div>
    ${metrics(["训练记录",644-valid],["验证记录",valid,"green"])}`};
}
function lineViz(s){
  const xs=[0,1,2,3,4], values=xs.map(v=>s.w*v+s.b), mse=mean(values.map((v,j)=>(v-(2*j+1))**2));
  const fig=graph({xs:[0,4],ys:[0,16],xt:xs,xlabel:"传感器读数 x",ylabel:"目标 y",aria:"五个观测点和当前预测直线",
    draw:({x,y,curve})=>curve(v=>s.w*v+s.b,coral)+xs.map(i=>line(x(i),y(values[i]),x(i),y(i*2+1),violet,2,'stroke-dasharray="4 4"')+dot(x(i),y(2*i+1),violet,6.5)).join("")});
  return {viz:`<div class="keys">${key("观测值",violet)}${key("预测直线",coral)}</div>${fig}
      ${metrics(["预测式",`${fmt(s.w)}x + ${fmt(s.b)}`],["平均平方误差",mse.toFixed(3),"purple"])}`,
    ctrl:controls("w","斜率 w",s.w,0,3,.1)+controls("b","截距 b",s.b,0,4,.1)};
}
function slopeViz(s){
  const f=x=>(x-5)**2+1;
  const a=s.x-s.h,b=s.x+s.h,g=(f(b)-f(a))/(2*s.h);
  const fig=graph({ys:[0,30],drag:"x",xlabel:"位置 x",ylabel:"损失 L(x)",aria:"抛物线和左右两个采样点的割线",
    draw:({x,y,curve})=>curve(f,violet,true)+line(x(a),y(f(a)),x(b),y(f(b)),coral,3)+dot(x(a),y(f(a)),coral,6)+dot(x(b),y(f(b)),coral,6)+dot(x(s.x),y(f(s.x)),ink,6,true)});
  return {viz:fig+metrics(["左点高度",fmt(f(a))],["右点高度",fmt(f(b))],["估计坡度",(g>0?"+":"")+fmt(g),"orange"]),
    ctrl:controls("x","位置 x",s.x,1.5,8.5,.1)+controls("h","间隔 h",s.h,.1,1.5,.1)};
}
function stepViz(s){
  const f=v=>(v-3)**2,after=7-s.lr*8;
  return {viz:`<div class="keys">${key("起点 7",coral)}${key("更新后",green)}</div>`+
    graph({xs:[-2,8],ys:[0,25],xt:[-2,0,2,4,6,8],xlabel:"参数 a",ylabel:"损失 L(a)",aria:"比较梯度更新前后的损失",
      draw:({x,y,curve,marker})=>curve(f,violet,true)+line(x(7),y(16),x(after),y(f(after)),green,1.7,'stroke-dasharray="5 5"')+dot(x(7),y(16),coral,7,true)+marker(after,f(after),`a = ${fmt(after)}`,green)})+
      metrics(["更新前损失","16"],["新参数",fmt(after)],["更新后损失",fmt(f(after),4),"green"]),
    ctrl:controls("lr","学习率 η",s.lr,.01,1.1,.01)};
}
function fitViz(s){
  let w=-.5,b=-1;
  const loss=[];
  for(let k=0;k<=s.steps;k++){
    loss.push(.5*(w-2)**2+(b-1)**2);
    if(k<s.steps){w-=s.lr*(w-2);b-=s.lr*2*(b-1)}
  }
  return {viz:trend(loss)+metrics(["w",fmt(w,3)],["b",fmt(b,3)],["当前损失",loss.at(-1).toFixed(5),"purple"]),
    ctrl:controls("lr","学习率 η",s.lr,.01,1.1,.01)+controls("steps","训练轮数",s.steps,1,35,1),
    finalLoss:loss.at(-1)};
}


function sigmoidViz(s){
  return {viz:graph({xs:[-6,6],ys:[0,1],xt:[-6,-4,-2,0,2,4,6],drag:"z",xlabel:"分数 z",ylabel:"概率 σ(z)",aria:"分数与概率之间的 S 形曲线",
    draw:({x,y,curve,marker,L,R})=>`<rect x="${L}" y="${y(.82)}" width="${R-L}" height="${y(.78)-y(.82)}" fill="${green}" opacity=".15"/>`+
    curve(sigmoid,violet,true)+marker(s.z,sigmoid(s.z),pct(sigmoid(s.z)))})+metrics(["原始分数",s.z.toFixed(1)],["转换后概率",pct(sigmoid(s.z)),"purple"]),
    ctrl:controls("z","分数 z",s.z,-6,6,.1,"",true)};
}
function chainViz(s){
  const p=sigmoid(1),g=2*(p-s.label),dz=p*(1-p);
  const nodes=[["w","0.5"],["z = wx","1"],["p = σ(z)",fmt(p,3)],["L = (p−y)²",fmt((p-s.label)**2,3)]];
  return {head:tabs("label",["y = 0","y = 1"],s.label),
    viz:`<div class="flow-title">前向计算 ${icon("arrow",16)}</div><div class="nodes">${nodes.map(([a,b])=>`<div><span>${a}</span><b>${b}</b></div>`).join("")}</div>
      <div class="flow-title reverse">${icon("back",16)} 反向传播</div>
      <div class="nodes reverse">${[["∂z / ∂w","2"],["∂p / ∂z",fmt(dz,3)],["∂L / ∂p",fmt(g,3)]].map(([a,b])=>`<div><span>${a}</span><b>${b}</b></div>`).join("")}</div>
      <div class="formula-panel">∂L / ∂w = ${fmt(g,3)} × ${fmt(dz,3)} × 2 ≈ <b>${fmt(g*dz*2,4)}</b></div>`};
}
function matrix(rows,active=-1,choose=false){
  return `<div class="matrix">${rows.map((row,i)=>`<${choose?"button":"div"} class="mrow ${active===i?"hl":""}" ${choose?`data-set="row" data-value="${i}" aria-label="输入第 ${i+1} 行" aria-pressed="${i===active}"`:""}>${row.map(v=>`<span>${v}</span>`).join("")}</${choose?"button":"div"}>`).join("")}</div>`;
}
function tensorViz(i,s){
  const simple=i===10, good=!simple||s.shape===1, p=!simple&&s.kind===1;
  const a=batchX[s.row], scores=batchX.map(row=>row[0]*2-row[1]*2+(simple?0:1));
  const col=good?scores.map(v=>[p?sigmoid(v).toFixed(3):v]):[];
  return {head:simple?"":tabs("kind",["分数 z","概率 p"],s.kind),
    viz:`<div class="matrix-grid"><div><b>输入 X</b>${matrix(batchX,s.row,true)}<small>[3, 2]</small></div>
      <strong>@</strong><div><b>权重 W</b>${matrix(simple?[[[2,-2]],[[2],[-2]],[[2,1],[-2,0]]][s.shape]:[[2],[-2]])}<small>${simple?["[1, 2]","[2, 1]","[2, 2]"][s.shape]:"[2, 1]"}</small></div>
      <strong>${simple?"=":"→"}</strong><div><b>${p?"输出概率":simple?"结果":"分数"}</b>${good?matrix(col,s.row):s.shape===2?matrix([[2,1],[-2,0],[0,1]],s.row):'<div class="badshape">?</div>'}
      <small>${good?"[3, 1]":s.shape===2?"[3, 2]":"不匹配"}</small></div></div>
      <div class="formula-panel">${good?`第 ${s.row+1} 行　 ${a[0]} × 2 + ${a[1]} × (−2) ${simple?"":"+ 1"} = ${scores[s.row]} ${p?`→ ${col[s.row][0]}`:""}`:s.shape===2?"现在每条记录输出了两列。":"左边有 2 列，但右边只有 1 行。"}</div>`,
    ctrl:simple?`<div class="param-line">权重形状 ${tabs("shape",["[1, 2]","[2, 1]","[2, 2]"],s.shape)}</div>`:
      `<div class="param-line">行下标 ${tabs("row",["0","1","2"],s.row)}</div>`};
}
function accumViz(s){
  return {viz:`<div class="cache"><span>当前梯度缓存 · w.grad</span><strong>${s.cache}</strong><small>参数 w = 1　 ·　 本轮梯度 −4</small></div>
    <div class="formula-panel">清空后反传次数　<b>${s.cleared?s.back:"尚未清空"}</b></div>`,
    ctrl:`<div class="param-line"><button class="secondary" data-op="zero">${icon("reset")}清空梯度</button><button class="secondary tinted" data-op="backprop">${icon("back")}重新前向并反传</button></div>`};
}
function orderViz(s){
  return {viz:`<div class="ordering">${sequence.map((_,j)=>`<button data-remove="${j}" ${s.order.length<=j?"disabled":""}>
    <b>${j+1}</b>${sequence[s.order[j]]||"等待选择"}${s.order.length>j?icon("close",16):""}</button>`).join("")}</div>`,
    ctrl:`<div class="chips">${[3,1,4,0,2].map(i=>`<button data-add="${i}" ${s.order.includes(i)?"disabled":""}>${sequence[i]}</button>`).join("")}</div>`};
}
function switchViz(s){
  const bits=[[0,0],[1,0],[0,1],[1,1]];
  const predict=(x,y)=>s.mode?x+y>.5&&x+y<1.5:x+y>s.cut;
  const hits=bits.filter(([a,b])=>predict(a,b)===Boolean(a^b)).length;
  const fig=graph({xs:[-.35,1.35],ys:[-.35,1.35],xt:[0,1],yt:[0,1],xlabel:"左开关",ylabel:"右开关",aria:"双开关的四个状态和模型决策边界",
    draw:({x,y,L,T,R,B})=>{
      const area=level=>`<polygon points="${x(level-1.35)},${T} ${R},${y(level-1.35)} ${R},${T}" fill="${violet}" opacity=".18"/>`;
      let field;
      if(s.mode){
        field=`<polygon points="${L},${y(.85)} ${L},${T} ${x(.15)},${T} ${R},${y(.15)} ${R},${B} ${x(.85)},${B}" fill="${violet}" opacity=".18"/>`+
          line(L,y(.85),x(.85),B,violet,2)+line(x(.15),T,R,y(.15),violet,2);
      }else{
        const p=s.cut;
        field=p<1?`<polygon points="${L},${y(p+.35)} ${L},${T} ${R},${T} ${R},${B} ${x(p+.35)},${B}" fill="${violet}" opacity=".18"/>`+
          line(L,y(p+.35),x(p+.35),B,violet,2):area(p)+line(x(p-1.35),T,R,y(p-1.35),violet,2);
      }
      return field+bits.map(([a,b])=>dot(x(a),y(b),(a^b)?violet:ink,15)+svgText(x(a),y(b)+5,a^b,"white",14)).join("");
    }});
  return {head:tabs("mode",["单条直线","非线性隐藏层"],s.mode),
    viz:fig+metrics(["模型示意",s.mode?"两条边界":"单侧阈值"],["分类正确",`${hits} / 4`,"purple"]),
    ctrl:s.mode?`<p class="caption">只在 0.5 &lt; x₁ + x₂ &lt; 1.5 时预测亮灯。</p>`:controls("cut","单侧阈值",s.cut,0,2,.1)};
}
function configViz(s){
  return {viz:`<div class="dataflow"><div><span>训练世界</span><b>11 · 23 · 37</b><small>388 条记录</small></div>${icon("arrow",23)}<div><span>验证世界</span><b>73 · 101</b><small>256 条记录</small></div></div>
    <p class="mini-title">预测时交给模型什么信息？</p>${options("feature",["当前近食、可见性、速度、能量","当前线索和未来 12 帧的进食结果","只看世界编号和核的 ID"],s.feature)}`,
    ctrl:controls("width","隐藏层宽度",s.width,2,32,2)+controls("lr","学习率",s.lr,.005,.1,.005)+controls("epochs","训练轮数",s.epochs,10,200,10)};
}


function labContent(i,s,data){
  switch(i){
    case 1: return expOne(s,data);
    case 2: return groupViz(s,data);
    case 3: return worldViz(s,data);
    case 4: return lineViz(s);
    case 5: return slopeViz(s);
    case 6: return stepViz(s);
    case 7: return fitViz(s);
    case 8: return sigmoidViz(s);
    case 9: return chainViz(s);
    case 10: case 11: return tensorViz(i,s);
    case 12: return accumViz(s);
    case 13: return orderViz(s);
    case 14: return switchViz(s);
    case 15: return configViz(s);
  }
}
function inspectExperiment(i,s,data){
  switch(i){
    case 1: {
      const m=mean(data.samples[s.group]);
      return Math.abs(s.a-m)<.01?"":`试着把预测值${s.a<m?"增大":"减小"}一点，看看损失能不能再低些。`;
    }
    case 2: {
      const j=data.groups.findIndex((g,k)=>Math.abs(g.hits/g.n-s["p"+k]/100)>.0300001);
      return j<0?"":`再看${j?"有近食":"无近食"}这组，分母应是 ${data.groups[j].n}。`;
    }
    case 3: return s.held.length===2&&[73,101].every(n=>s.held.includes(n))?"":"验证集只保留 73 和 101 两个完整世界。对照每张卡片的标记。";
    case 4: return s.b!==1?"先调截距。看清纵轴上那个观测点。":s.w!==2?"截距对了。再看相邻两点的高度差。":"";
    case 5: return 2*(s.x-5)<-1?"":"往左下坡的一侧找一找。目标坡度要小于 −1。";
    case 6: return (4-8*s.lr)**2<.2?"":"调节学习率，让更新点落到更靠近谷底的位置。";
    case 7: return s.steps>20?"先控制在 20 轮以内。":fitViz(s).finalLoss<.01?"":"这组设置还没有达到目标。观察损失是下降得慢，还是一直在升高。";
    case 8: return Math.abs(sigmoid(s.z)-.8)<=.02?"":"目标是 78% 到 82%。留意绿色区间。";
    case 9: return s.label===1?"":"此时预测高于目标。试着改变标签，再看第一段导数。";
    case 10: return s.shape===1?"":s.shape===0?"先让权重行数对上输入列数。":"现在每行有两列输出，题目只需要一列。";
    case 11: return s.row!==2?"Python 下标从 0 开始，第三行对应哪个下标？":s.kind===0?"你定位到了分数，再把它变成概率。":"";
    case 12: return !s.cleared?"先清空之前的梯度。":s.cache===-4?"":"只要一次反传得到的梯度。可以清空后重来。";
    case 13: {
      const j=sequence.findIndex((v,k)=>s.order[k]!==k);
      if(j<0)return "";
      if(s.order.length<=j)return "已选顺序正确，继续补齐剩余动作。";
      return `再看看第 ${j+1} 步。${["本课从清掉上一次留下的梯度开始。","要算损失，得先知道模型预测了什么。","反向传播需要从标量损失出发。","更新前需要算出新梯度。","更新要使用刚才得到的梯度。"][j]}`;
    }
    case 14:return s.mode===1?"":"试过移动阈值后，切换成非线性隐藏层再看。";
    case 15:return s.feature===0?"":"别提前看见未来，也不要用编号代替真实线索。";
  }
}
