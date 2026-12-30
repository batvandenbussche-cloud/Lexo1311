# Des séances enregistrées « à la maison », avec un piano et des bruits que l'oreille n'a jamais entendus
import sys,json,numpy as np,os; sys.path.insert(0,'code'); import gen
OUT='js/ep/'; os.makedirs(OUT,exist_ok=True); L=gen.Lib(['k18'],'test')
def seance(r,secs,pace=1.,soft=None):
    while 1:
        N,tp=L.songs[r.integers(len(L.songs))]; hand=r.choice(['R','L','B'],p=[.45,.3,.25]); i=r.integers(max(1,len(N)-60)); S=[]
        for b,d,m,h in N[i:]:
            if hand!='B' and h!=hand: continue
            if S and b-S[-1][0]<.06: S[-1][1].append((m,d))
            else: S.append((b,[(m,d)]))
            if len(S)>60: break
        if len(S)>12: break
    t=.8; ev=[]; st=[]; v0=soft if soft is not None else r.uniform(.12,.85); base=np.exp(r.uniform(np.log(.42),np.log(1.0)))*pace; leg=r.uniform(.5,1.15)
    for k,(b,n) in enumerate(S):
        g=(S[k+1][0]-b) if k+1<len(S) else 1; w=base*float(np.clip(g,.5,2))*np.exp(r.normal(0,.22)); w=max(w,.22)
        if t+w+.4>secs: break
        ms=sorted(set(m for m,_ in n)); st.append((t,ms))
        for m in ms: ev.append((t+(0 if len(ms)==1 else abs(r.normal(0,.012))),w*leg,m,float(np.clip(v0+r.normal(0,.09),.03,1))))
        t+=w
    return ev,st
C=[('calme','calme',None,.7),('doux','calme',None,.06),('tele15','tele',15,None),('tele5','tele',5,None),('voix10','voix',10,None),('voix0','voix',0,None),('maison10','maison',10,None),('maison0','maison',0,None)]
idx=[]; n=int(sys.argv[1]); seed=int(sys.argv[2]); secs=24.
for c,(nom,kind,snr,soft) in enumerate(C):
    for k in range(n):
        r=np.random.default_rng(seed*1000+c*100+k); ev,st=seance(r,secs,soft=soft); gen.score=lambda *a:ev
        x,notes,rate,t0=gen.clip(r,L,secs,48000,neg=0,snr=snr,noise=kind,full=True); f=f'{nom}-{k}.i16'; (np.clip(x[t0-16384:],-1,1)*32767).astype(np.int16).tofile(OUT+f); idx.append(dict(f=f,cond=nom,steps=[[round(t,3),[int(m) for m in ms]] for t,ms in st]))
for c,kind in enumerate(['voix','tele','maison','musique']):
    for k in range(n):
        r=np.random.default_rng(seed*1000+900+c*20+k); x,notes,rate,t0=gen.clip(r,L,secs,48000,neg=1.,noise=kind,full=True); f=f'seul-{kind}-{k}.i16'; (np.clip(x[t0-16384:],-1,1)*32767).astype(np.int16).tofile(OUT+f); _,st=seance(r,secs); idx.append(dict(f=f,cond='seul-'+kind,steps=[[0,ms] for t,ms in st]))
json.dump(idx,open(OUT+'index.json','w')); print(len(idx),'extraits')
