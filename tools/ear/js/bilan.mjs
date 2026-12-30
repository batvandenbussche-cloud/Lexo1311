import fs from 'node:fs';const tag=process.argv[2],A=fs.readdirSync('js').filter(f=>f.startsWith(`res-${tag}-`)).flatMap(f=>JSON.parse(fs.readFileSync('js/'+f)));const by=new Map(),W={};
for(const r of A.filter(r=>r.k==='juste')){const b=by.get(r.cond)||{n:0,ok:0,early:0,lat:[],done:0,other:0,okOther:0,min:0};for(const k of['n','ok','early','done','other','okOther','min'])b[k]+=r[k]||0;b.lat.push(...(r.lat||[]));by.set(r.cond,b)}
for(const r of A.filter(r=>r.k==='faux'))for(const[k,[a,n]]of Object.entries(r.w)){(W[k]??=[0,0])[0]+=a;W[k][1]+=n}
const f=(x)=>(100*x).toFixed(1).padStart(5);
for(const[c,b]of by)console.log(c.padEnd(13),b.min?`fausses validations/min ${(b.done/b.min).toFixed(1)}  notes nommees a tort/min ${(b.other/b.min).toFixed(1)}`:`reconnues ${f(b.ok/b.n)} %  trop tot ${f(b.early/b.n)} %  delai ${(b.lat.sort((x,y)=>x-y)[b.lat.length>>1]*1000).toFixed(0)}/${(b.lat[Math.floor(b.lat.length*.95)]*1000).toFixed(0)} ms  (${b.n})`);
console.log('fausse note acceptee, par ecart en demi-tons :',Object.entries(W).map(([k,[a,n]])=>`${k}: ${a}/${n}`).join('  '));
