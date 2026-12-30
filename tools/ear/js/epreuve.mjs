// Joue les seances d'epreuve dans le vrai moteur de l'application, avec l'ancien micro ou le nouveau
import fs from 'node:fs'; import {Engine} from '../../../js/engine.js'; import {buildSong} from '../../../js/song.js'; import {Detector,BUFFER} from '../../../js/dsp.js'; import {Listener} from '../../../js/listen.js';
const [,,tag,part='0/1',D='js/ep/',rules='{}']=process.argv,[pa,pb]=part.split('/').map(Number),R=JSON.parse(rules);
const idx=JSON.parse(fs.readFileSync(D+'index.json')).filter((_,i)=>i%pb===pa),T=1200,out=[];
let seed=7;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
const GAPS=[1,-1,2,-2,3,-4,5,-5,7,-7,12,-12,19,-19,24];
function run(c,wrong){
  const steps=c.steps.map(([t,ms],i)=>{const s={t,ms,bad:null};if(wrong&&i%3===2){const g=GAPS[Math.floor(rnd()*GAPS.length)],w=ms[0]+g;if(w>=28&&w<=100&&!ms.includes(w)&&!(c.steps[i-1]?.[1]||[]).includes(w)&&!(c.steps[i+1]?.[1]||[]).includes(w))s.bad={g,m:w}}return s});
  const raw={sure:true,tracks:[{name:'a',notes:steps.flatMap((s,i)=>(s.bad?[s.bad.m]:s.ms).map(m=>({beat:i,dur:.9,midi:m,vel:80,ch:0})))},{name:'b',notes:[]}],tempos:[{beat:0,spq:.5}],timesigs:[{beat:0,num:4,den:4}],keysigs:[{beat:0,fifths:0}],pedals:[]};
  const song=buildSong(raw,{hands:['R','L']}),piano={time:0,note(){},click(){},stopAll(){}},val=[];
  const eng=new Engine(piano,{step:()=>{val[eng.stepIdx-1]??=piano.time}});eng.load(song);eng.set({mode:'learn',hands:'both',input:'mic',accomp:false,once:true});eng.play();
  const b=fs.readFileSync(D+c.f),x=new Int16Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),only=c.cond.startsWith('seul');let P,det,buf,ls;
  if(tag==='old'){det=new Detector(48000);buf=new Float32Array(BUFFER)}else{P=fs.readFileSync(`${D}${c.f}.${tag}`);ls=new Listener(R)}
  const on=new Float32Array(88),up=new Float32Array(88);let other=0,okOther=0,done=0;const res=steps.map(()=>null);
  for(let f=0;f<T;f++){const t=f*.02;piano.time=t;
    // la personne n'attend pas : si une note n'a pas ete reconnue, on passe a la suivante, et on le compte
    if(!only)for(let j=0;j+1<steps.length;j++)if(t>=steps[j+1].t+.04&&eng.stepIdx<=j&&eng.steps[j]){res[j]=0;eng.stepIdx=j+1;eng.openStep();eng.opened=-9;eng.heardAt=steps[j+1].t-.05}
    eng.frame();if(!eng.playing){if(only){eng.seek(0);eng.play();val.length=0}else break}
    const exp=!only&&t<steps[0].t-.1?[]:eng.expected(),since=eng.since;let r;
    if(det){for(let i=0,o=f*960;i<BUFFER;i++)buf[i]=(x[o+i]||0)/32767;r=det.process(buf,t,exp,since)}
    else{for(let k=0;k<88;k++){on[k]=P[f*88+k]/255;up[k]=P[(T+f)*88+k]/255}r=ls.frame(on,up,t,exp,since)}
    const at=eng.stepIdx;for(const m of r.hits)eng.noteOn(m,'mic',Math.max(0,r.late||0));if(only)done+=Math.max(0,eng.stepIdx-at);
    if(r.heard!==null&&r.heard!==undefined){other++;if(!only&&c.steps.some(([s,ms])=>ms.includes(r.heard)&&t-s>0&&t-s<.5))okOther++}
  }
  if(only)return{cond:c.cond,done,other,min:T*.02/60};
  const A={cond:c.cond,n:0,ok:0,early:0,lat:[],w:{},other,okOther};
  steps.forEach((s,j)=>{const v=val[j],end=Math.min(steps[j+1]?.t+.04||24,s.t+1.2);if(s.t>23)return;
    if(s.bad){const k=Math.abs(s.bad.g);(A.w[k]??=[0,0])[1]++;if(v!==undefined&&v<end+.02&&v>s.t-.02)A.w[k][0]++;return}
    A.n++;if(v!==undefined&&v<s.t-.02)A.early++;else if(v!==undefined&&v<=end+.02&&res[j]!==0){A.ok++;A.lat.push(v-s.t)}});
  return A}
for(const c of idx){out.push({k:'juste',...run(c,false)});if(!c.cond.startsWith('seul'))out.push({k:'faux',...run(c,true)})}
fs.writeFileSync(`js/res-${tag}-${pa}.json`,JSON.stringify(out));
