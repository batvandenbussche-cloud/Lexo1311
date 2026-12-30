# De quoi rejouer une vraie séance : chaque note du piano (jamais entendu par l'oreille) dans la pièce, et le bruit autour
import sys,json,numpy as np,os,scipy.fft as sfft; sys.path.insert(0,'code'); import gen
from epreuve_seance import seance
OUT=os.environ.get('OUT','js/vie/'); os.makedirs(OUT,exist_ok=True); L=gen.Lib(['k18'],'test'); SR=48000; DUR=int(2.6*SR)
C=[('calme','calme',None,.6),('doux','calme',None,.06),('tele12','tele',12,None),('tele3','tele',3,None),('voix8','voix',8,None),('voix0','voix',0,None),('maison8','maison',8,None),('maison0','maison',0,None)]
name,idx,A=L.P[0]; todo=sys.argv[3].split(',') if len(sys.argv)>3 else [c[0] for c in C]; n=int(sys.argv[1]); seed=int(sys.argv[2]); ref_all=[]
for c,(nom,kind,snr,soft) in enumerate(C):
    if nom not in todo: continue
    for k in range(n):
        r=np.random.default_rng(seed*1000+c*100+k); ev,st=seance(L,r,60,soft=soft); st=[ms for t,ms in st][:34]
        v0=soft if soft is not None else r.uniform(.15,.8); G=[1,-1,2,-2,3,-4,5,-5,7,-7,12,-12]; faux={}
        for i,ms in enumerate(st):
            if i%6==4 and len(ms)==1:
                w=ms[0]+int(G[r.integers(len(G))])
                near=set(sum(st[max(0,i-2):i+3],[]))
                if 28<=w<=100 and w not in near: faux[i]=w
        need=sorted(set(sum(st,[]))|set(faux.values()))
        glob_=float(np.clip(r.normal(-.04,.1),-.3,.25)); glob_=float(os.environ.get('DET',glob_)); tune=r.normal(0,.04,109); lev=r.normal(0,1.2,109); dyn=r.uniform(22,40)
        F=sfft.next_fast_len(DUR+80000,True); H=np.ones(F//2+1,np.complex64); fr=np.fft.rfftfreq(F,1/SR)
        X,l=L.rir[int(r.random()<.35)]; a,b=l[r.integers(len(l))]; h=X[a:b].astype(np.float32).copy(); h[72:]*=10**(r.uniform(-14,2)/20); H=sfft.rfft(h,F)
        pts=np.sort(np.exp(r.uniform(np.log(40),np.log(14000),6))); E=np.interp(np.log(fr+1),np.log(pts),r.normal(0,1,6)*r.uniform(1,5)); fc=np.exp(r.uniform(np.log(25),np.log(200))); E=(10**(E/20)/np.sqrt(1+(fc/(fr+1))**(2*r.integers(1,4)))).astype(np.float32)
        N={}
        for m in need:
            for u in (0,1):                                  # u=1 : rejouee un peu plus fort
                v=float(np.clip(v0+r.normal(0,.07)+.14*u,.03,1)); d=np.abs(idx[:,0]-m)*3+np.abs(idx[:,1]-v)*4+r.random(len(idx)); q=int(np.argmin(d)); y=A[q]; s=2**((m-idx[q,0]+glob_+tune[m])/12)
                M=min(DUR,int((len(y)-2)/s)); p=np.arange(M,dtype=np.float32)*np.float32(s); j=p.astype(np.int32); f=p-j; x=np.zeros(DUR,np.float32); x[:M]=(y[j]*(1-f)+y[j+1]*f)*10**(((v-1)*dyn+lev[m])/20)
                x[-4800:]*=np.linspace(1,0,4800); N[(m,u)]=sfft.irfft(sfft.rfft(x,F)*H*E,F)[:DUR]
        ref=float(np.sqrt(np.mean([np.mean(N[(m,0)][:int(.5*SR)]**2) for m in need]))); nb=45*SR; z=np.zeros(nb,np.float32)
        if kind!='calme':
            y=gen.take(r,L.voice,nb) if kind=='voix' else gen.take(r,L.voice,nb)+gen.take(r,L.music,nb)*r.uniform(.1,1.2)+gen.take(r,L.noise,nb)*r.uniform(0,.3) if kind=='tele' else gen.take(r,L.noise,nb)
            FF=sfft.next_fast_len(nb+80000,True); X,l=L.rir[int(r.random()<.5)]; a,b=l[r.integers(len(l))]; ff=np.fft.rfftfreq(FF,1/SR); y=sfft.irfft(sfft.rfft(y,FF)*sfft.rfft(X[a:b].astype(np.float32),FF)*np.interp(ff,fr,E).astype(np.float32),FF)[:nb]
            y/=np.sqrt((y**2).mean())+1e-9; z=y*ref*10**(-snr/20)
        pk=max(max(np.abs(x).max() for x in N.values()),np.abs(z).max()*.7); g=10**(r.uniform(-38,-8)/20)/pk; z=z*g+r.normal(0,1,nb).astype(np.float32)*10**(r.uniform(-92,-66)/20)
        # tout est range en int16, avec une echelle commune pour ne pas perdre les sons faibles
        sc=min(30000/max(np.abs(x*g).max() for x in N.values()),30000/np.abs(z).max()); f=f'{nom}-{k}'
        with open(OUT+f+'.bin','wb') as o:
            o.write((z*sc).astype(np.int16).tobytes())
            for m in need:
                for u in (0,1): o.write((N[(m,u)]*g*sc).astype(np.int16).tobytes())
        json.dump(dict(f=f,cond=nom,sc=float(sc),nb=nb,dur=DUR,need=[int(m) for m in need],steps=[[int(m) for m in ms] for ms in st],faux={int(i):int(w) for i,w in faux.items()},pace=float(r.uniform(.3,1.0)),seed=int(seed*1000+c*100+k)),open(OUT+f+'.json','w')); print(f,len(st),len(need),flush=True)
