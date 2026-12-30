// Une personne joue avec l'application au micro : elle lit, frappe, attend, rejoue si rien ne se passe
import fs from 'node:fs'; import {Engine} from '../../../js/engine.js'; import {buildSong} from '../../../js/song.js'; import {Detector,BUFFER} from '../../../js/dsp.js';
const [,,poids,part='0/1',rules='{}',tag='x',filtre='']=process.argv,[pa,pb]=part.split('/').map(Number),R=JSON.parse(rules),D=process.env.DIR||'js/vie/';
const {Listener}=await import(process.env.LISTEN||'../../../js/listen.js'),{Ear,LONGEST}=await import('../../../js/ear.js');
const W=poids==='old'?null:(b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length))(fs.readFileSync(poids)),HOP=960,out=[];
const files=fs.readdirSync(D).filter(f=>f.endsWith('.json')&&f.includes(filtre)).sort().filter((_,i)=>i%pb===pa);
for(const f of files){
  const c=JSON.parse(fs.readFileSync(D+f)),b=fs.readFileSync(D+c.f+'.bin'),A=new Int16Array(b.buffer,b.byteOffset,b.length/2),z=A.subarray(0,c.nb),voix=new Map();
  c.need.forEach((m,i)=>{for(const u of[0,1])voix.set(m*2+u,A.subarray(c.nb+(2*i+u)*c.dur,c.nb+(2*i+u+1)*c.dur))});
  let seed=c.seed;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff,nor=()=>Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(6.283*rnd());
  const raw={sure:true,tracks:[{name:'a',notes:c.steps.flatMap((ms,i)=>ms.map(m=>({beat:i,dur:.9,midi:m,vel:80,ch:0})))},{name:'b',notes:[]}],tempos:[{beat:0,spq:.5}],timesigs:[{beat:0,num:4,den:4}],keysigs:[{beat:0,fifths:0}],pedals:[]};
  const song=buildSong(raw,{hands:['R','L']}),piano={time:0,note(){},click(){},stopAll(){}},at=[];
  const eng=new Engine(piano,{step:()=>{at[eng.stepIdx-1]??=piano.time}});eng.load(song);eng.set({mode:'learn',hands:'both',input:'mic',accomp:false,once:true});eng.play();
  let det,buf,ear,ls=null;if(!W){det=new Detector(48000);buf=new Float32Array(BUFFER)}else{ear=new Ear(48000,W);if(process.env.SANS)ear.listen=()=>{};ls=new Listener(R);ls.last=null}
  const S=eng.steps.map(()=>({hits:0,first:null,ok:null,wrong:0,bad:false,blind:false})),V=[],x=new Float32Array(HOP);const mx=new Map();let t=0,cur=-1,next=0,plan=null,quit=0,heard=0,last=-9;
  // laisse d'abord l'oreille s'habituer a la piece, comme dans l'application
  const T=Math.floor((c.nb-HOP)/HOP);
  let lastS=-9;const strike=(ms,u,when)=>{lastS=when;for(const m of ms)V.push({m,u,at:when+(ms.length>1?Math.abs(nor())*.012:0),end:when+Math.max(.35,c.pace*.9)});V.sort((a,b)=>a.at-b.at)};
  for(let fr=0;fr<T;fr++){
    t=(fr+1)*.02;piano.time=t;
    // la personne
    if(eng.playing&&eng.stepIdx!==cur){ // une nouvelle note est demandee
      const j=eng.stepIdx;if(cur>=0&&j>cur){const s=S[cur];if(s.ok===null){s.ok=t;if(!s.hits){s.blind=true;if(process.env.TRACE)console.log(c.f,'pas',cur,'attendu',eng.steps[cur].notes.map(n=>n.midi).join('+'),'avant',cur?eng.steps[cur-1].notes.map(n=>n.midi).join('+'):'-','depuis la derniere frappe',(t-lastS).toFixed(2),'p',(Array.isArray(ls?.last)?ls.last:[]).map(q=>q.m+':'+q.p.toFixed(2)+'@'+(q.t-lastS).toFixed(2)).join(' '))}else if(s.inWrong)s.bad=true}}
      cur=j;if(S[j]){const w=Math.max(.16,c.pace*Math.exp(nor()*.25)-(j?0:-.6));plan={t:t+w,kind:c.faux[j]!==undefined?'faux':'juste',n:0}}else plan=null}
    if(plan&&t>=plan.t-.02&&S[cur]){const s=S[cur],ms=eng.steps[cur].notes.map(n=>n.midi);
      if(plan.kind==='faux'){strike([c.faux[cur]],0,plan.t);s.inWrong=true;s.wrong++;s.hits++;plan={t:plan.t+.9,kind:'juste',n:0}}
      else{s.inWrong=false;if(process.env.MISS&&plan.n)console.log(c.f,'pas',cur,'attendu',ms.join('+'),'reste',[...eng.need].join('+'),'essai',plan.n,'chance max',[...eng.need].map(m=>m+':'+(mx.get(m)||0).toFixed(2)).join(' '),'avant',cur?eng.steps[cur-1].notes.map(n=>n.midi).join('+'):'-');mx.clear();strike(ms,plan.n?1:0,plan.t);if(!plan.n){s.first=plan.t;if(!s.wrong)s.hits=0}s.hits++;plan.n++;s.n=plan.n;if(plan.n>=6){plan=null;setTimeout(()=>{},0);s.giveup=t+1}else plan={...plan,t:plan.t+1.15+rnd()*.3}}}
    if(S[cur]?.giveup&&t>S[cur].giveup&&S[cur].ok===null){quit++;S[cur].ok=-1;eng.stepIdx++;eng.openStep();if(!eng.steps[eng.stepIdx])break}
    // le son de cette tranche
    const o=fr*HOP;for(let i=0;i<HOP;i++)x[i]=z[o+i];
    for(let q=V.length-1;q>=0;q--){const v=V[q],s0=Math.round(v.at*48000),y=voix.get(v.m*2+v.u),e=Math.round(v.end*48000);if(s0>=o+HOP)continue;if(o-s0>=c.dur||o-e>24000){V.splice(q,1);continue}
      for(let i=Math.max(0,s0-o);i<HOP;i++){const p=o+i-s0;if(p>=c.dur)break;const r=o+i-e;x[i]+=y[p]*(r>0?Math.exp(-r/4800):1)}}
    for(let i=0;i<HOP;i++)x[i]=Math.max(-1,Math.min(1,x[i]/c.sc));
    eng.frame();if(!eng.playing)break;
    const exp=eng.expected();let r;
    if(det){buf.copyWithin(0,HOP);buf.set(x,BUFFER-HOP);r=det.process(buf,t,exp,eng.since);for(const m of r.hits)eng.noteOn(m,'mic',r.late)}
    else ear.hear(x,e=>{for(const m of eng.need)if(e.on[m-21]>(mx.get(m)||0))mx.set(m,e.on[m-21]);r=ls.frame(e.on,e.up,t,exp,eng.since,eng.done);if(r.again)eng.again();if(r.hits.length)ls.last=ls.news.filter(q=>q.used&&r.hits.includes(q.m)).map(q=>({...q}));for(const m of r.hits)eng.noteOn(m,'mic',Math.max(0,t-r.at-.08))});
    if(r&&r.heard!==null)heard++;
  }
  if(process.env.ACCORD)console.log(c.f,'accord trouve',ear.tuned.toFixed(2));
  const done=S.filter(s=>s.ok!==null),good=done.filter(s=>!s.blind&&!s.bad&&s.ok>0);
  out.push({cond:c.cond,f:c.f,n:done.length,first:good.filter(s=>s.n===1).length,second:good.filter(s=>s.n===2).length,more:good.filter(s=>s.n>2).length,quit,blind:done.filter(s=>s.blind).length,bad:done.filter(s=>s.bad).length,wrong:done.filter(s=>s.wrong).length,lat:good.filter(s=>s.n===1).map(s=>s.ok-s.first),heard,min:t/60})}
fs.writeFileSync(`js/vie-${tag}-${pa}.json`,JSON.stringify(out));
