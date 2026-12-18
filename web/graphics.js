"use strict";
const icons={
  panel:"M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM9 4v16",
  note:"M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 3v18m3-13h5m-5 4h3",
  help:"M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-13-3a3.1 3.1 0 1 1 4.7 2.65c-1.1.7-1.7 1.1-1.7 2.35m0 3h.01",
  down:"m6 9 6 6 6-6",right:"m9 6 6 6-6 6",left:"m15 6-6 6 6 6",
  close:"M6 6l12 12M6 18 18 6",arrow:"M4 12h16m-7-7 7 7-7 7",back:"M20 12H4m7-7-7 7 7 7",
  check:"m4 12 5 5L20 6",done:"M21 11v1a9 9 0 1 1-5-8m-8 8 4 4 10-11",arrowUpRight:"M6 18 18 6M6 6h12v12",
  time:"M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2",
  code:"m7 6-5 6 5 6m10-12 5 6-5 6M14 4l-4 16",
  lab:"M9 3h6m-5 0v7l-6 9a1.4 1.4 0 0 0 1 2h14a1.4 1.4 0 0 0 1-2l-6-9V3m-7 12h10M11 18h.01",
  chart:"M3 4v16h18M6 8q6 19 14-3",
  history:"M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2",
  cloud:"M7 18H6a4 4 0 1 1 .2-8 6 6 0 0 1 11.8-1 4.5 4.5 0 1 1 .5 9h-1M9 17l2 2 5-6",
  reset:"M3 11a9 9 0 1 1 2 7M3 5v6h6",
  swap:"M3 7h17l-4-4m5 14H4l4 4",
  target:"M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-4.5 0a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM12 12h.01",
  bulb:"M9 18h6m-5 3h4M9 15c0-2-3.5-3-3.5-7a6.5 6.5 0 1 1 13 0c0 4-3.5 5-3.5 7Z",
  play:"M6 4v16l14-8Z",
  book:"M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1Zm0 0v14",
  star:"M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z",
  eye:"M2 12Q12-3 22 12 12 27 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  pencil:"m4 16 12-12a3 3 0 1 1 4 4L8 20l-5 1Zm10-10 4 4M4 16l4 4",
  warning:"M12 8v5m0 4h.01M12 2 1 21h22Z",
  plus:"M12 5v14M5 12h14",minus:"M5 12h14",download:"M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  expand:"M14 4h6v6m0-6-7 7M4 14v6h6m-6 0 7-7",
  layers:"m2 8 10-5 10 5-10 5Zm0 4 10 5 10-5M2 16l10 5 10-5"
};
function icon(name,size=18){
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${name==="play"?"currentColor":"none"}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]||icons.help}"/></svg>`;
}
function esc(value){return String(value).replace(/[&<>"']/g,s=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[s]))}
const fmt=(value,n=2)=>Number(Number(value).toFixed(n)).toString();
const pct=(v,n=1)=>fmt(100*v,n)+"%";
const mean=a=>a.reduce((p,c)=>p+c,0)/a.length;
const clamp=(v,min,max)=>Math.min(Math.max(v,min),max);
const sumSq=(a,p)=>mean(a.map(y=>(y-p)**2));
const sigmoid=z=>1/(1+Math.exp(-z));
const violet="#6358e6",coral="#f18143",green="#129773",ink="#282f4c";
const svgText=(x,y,v,c="#798099",size=13,anchor="middle",extra="")=>`<text x="${x}" y="${y}" fill="${c}" font-size="${size}" text-anchor="${anchor}" ${extra}>${esc(v)}</text>`;
const line=(x,y,a,b,c="#e5e8f1",width=1,more="")=>`<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${c}" stroke-width="${width}" ${more}/>`;
function dot(x,y,c=violet,r=5,halo=false){
  return (halo?`<circle cx="${x}" cy="${y}" r="${r+8}" fill="${c}" opacity=".15"/>`:"")+`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="white" stroke-width="2.6"/>`;
}
function tag(x,y,text,c=ink,width=84){
  return `<g transform="translate(${x} ${y})"><rect x="${-width/2}" y="-15" width="${width}" height="30" rx="8" fill="${c}"/>${svgText(0,5,text,"white",14,"middle",'font-weight="600"')}</g>`;
}
let chartId=0;
function graph({xs=[0,10],ys=[0,30],xt,yt,xlabel="",ylabel="",aria,drag="",height=278,draw}){
  const id="curve"+(++chartId),W=640,L=48,R=617,T=35,B=height-35;
  const x=v=>L+(v-xs[0])/(xs[1]-xs[0])*(R-L),y=v=>B-(v-ys[0])/(ys[1]-ys[0])*(B-T);
  const path=(pairs,c=violet,fill=false,width=3.5,dash=false)=>{
    const points=pairs.map(([a,b])=>`${x(a).toFixed(2)} ${y(b).toFixed(2)}`);
    const p="M"+points.join("L");
    return (fill?`<path d="${p} L${x(pairs.at(-1)[0])} ${B} L${x(pairs[0][0])} ${B} Z" fill="url(#${id})"/>`:"")+
    `<path d="${p}" fill="none" stroke="${c}" stroke-linejoin="round" stroke-linecap="round" stroke-width="${width}" ${dash?'stroke-dasharray="6 6"':""}/>`;
  };
  const curve=(fn,c,fill)=>path(Array.from({length:121},(_,i)=>{const t=xs[0]+(xs[1]-xs[0])*i/120;return [t,fn(t)]}),c,fill);
  function marker(a,b,label,c=coral){
    const px=x(a),py=y(b),w=Math.max(72,label.length*8.4+18);
    return line(px,py,px,B,c,1.65,'stroke-dasharray="5 5"')+dot(px,py,c,7.8,true)+
      tag(clamp(px,L+w*.5,R-w*.5),py<52?py+36:py-35,label,c,w);
  }
  const grid=(yt||Array.from({length:5},(_,i)=>ys[0]+(ys[1]-ys[0])*i/4)).map(v=>
    line(L,y(v),R,y(v),v===ys[0]?"#cbd1df":"#e3e6f0",1,v===ys[0]?"":'stroke-dasharray="5 5"')+
    svgText(L-12,y(v)+4.5,fmt(v,3),"#737b92",13,"end")).join("")+
    (xt||[0,2,4,6,8,10]).map(v=>line(x(v),B,x(v),B+4,"#d1d5e4")+svgText(x(v),B+23,fmt(v))).join("");
  return `<svg ${drag?`data-drag="${drag}" data-min="${xs[0]}" data-max="${xs[1]}"`:""} class="plot" viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(aria||ylabel)}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${violet}" stop-opacity=".17"/><stop offset="1" stop-color="${violet}" stop-opacity=".018"/></linearGradient></defs>
    ${grid}${svgText(L,15,ylabel,"#747c93",13,"start")}${svgText(R,15,xlabel,"#747c93",13,"end")}
    ${draw({x,y,L,T,R,B,curve,path,marker})}</svg>`;
}
function trend(values,valid,aria="从第 0 轮开始的损失曲线"){
  const maxX=Math.max(1,values.length-1);
  const top=Math.max(...values,...(valid||[]),.001), unit=10**Math.floor(Math.log10(top));
  const peak=Math.ceil(top/unit*2)*unit/2;
  const tick=[...new Set([0,1,2,3,4,5].map(i=>Math.round(i*maxX/5)))];
  return graph({xs:[0,maxX],ys:[0,peak],xt:tick,ylabel:"损失",xlabel:"更新轮数",aria,
    draw:({x,y,path})=>[values,valid].map((array,i)=>{
      if(!array)return "";
      const c=i?coral:violet;
      return path(array.map((v,j)=>[j,v]),c,!i,3.2)+dot(x(array.length-1),y(array.at(-1)),c,5.5);
    }).join("")});
}
