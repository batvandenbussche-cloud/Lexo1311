import fs from 'node:fs'; import {Ear} from '../../../js/ear.js';
const f=(p)=>{const b=fs.readFileSync(p);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
const x=f('js/p.f32'),F=f('js/p.feat'),Z=f('js/p.out'),e=new Ear(48000,f(process.argv[2]).buffer);let t=0,df=0,dz=0,du=0,T=150;const t0=performance.now();
for(let i=0;i<x.length;i+=1024)e.hear(x.subarray(i,i+1024),()=>{if(t<T){for(let j=0;j<3;j++)for(let b=0;b<300;b++)df=Math.max(df,Math.abs(e.x[j][60+b]-F[(j*T+t)*300+b]));for(let k=0;k<88;k++){dz=Math.max(dz,Math.abs(e.on[k]-Z[t*88+k]));du=Math.max(du,Math.abs(e.up[k]-Z[(T+t)*88+k]))}}t++});
console.log('tranches',t,'ecart traits',df.toFixed(4),'attaque',dz.toFixed(5),'tenue',du.toFixed(5),'ms/tranche',((performance.now()-t0)/t).toFixed(2));
