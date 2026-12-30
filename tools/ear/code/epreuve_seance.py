import numpy as np
def seance(L,r,secs,pace=1.,soft=None):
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
