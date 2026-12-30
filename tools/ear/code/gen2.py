# Fabrique des extraits de piano « comme à la maison » et leurs réponses
import numpy as np, scipy.fft as sfft, scipy.signal as ss, json, glob
SR=48000; HOP=960
N_FFT=(4096,8192,16384); FMIN=27.5; BPS=3; LO=-3          # 3 cases par demi-ton ; case 0 = la0 moins 1 demi-ton
NB=300                                                     # jusqu'a environ 8,9 kHz
def freqs(): return FMIN*2**((np.arange(NB)+LO)/(12*BPS))
def windows():
    W=[]
    for n in N_FFT:                                        # monte lentement, retombe vite : reagit plus tot
        d=int(n*.15); u=n-d; w=np.concatenate([.5-.5*np.cos(np.pi*np.arange(u)/u),.5+.5*np.cos(np.pi*(np.arange(d)+1)/d)]).astype(np.float32); W.append(w/ (w.sum()/2))
    return W
def bank(rate):
    from scipy.sparse import csr_matrix
    B=[]; f=freqs(); st=2**(1/(12*BPS))
    for n in N_FFT:
        r,c,v=[],[],[]; df=rate/n
        for i,x in enumerate(f):
            h=max(x*(st-1),df); a=int(np.ceil((x-h)/df)); b=int(np.floor((x+h)/df))
            for k in range(max(a,0),min(b,n//2)+1):
                w=1-abs(k*df-x)/h
                if w>0: r.append(i);c.append(k);v.append(w)
        B.append(csr_matrix((np.array(v,np.float32),(r,c)),shape=(NB,n//2+1)))
    return B
WIN=windows(); BANK={r:bank(r) for r in (48000,44100)}
TAU=1-np.exp(-.02/2.); EPS=1e-11
def features(x,rate,T,t0):
    # t0 : echantillon ou finit la premiere image ; un pas fait toujours 20 ms
    hop=rate//50; X=np.zeros((3,T,NB),np.float32)
    for j,n in enumerate(N_FFT):
        v=np.lib.stride_tricks.sliding_window_view(x,n)[t0-n:t0-n+hop*T:hop]
        P=np.abs(sfft.rfft(v*WIN[j],axis=1)).astype(np.float32)**2
        X[j]=10*np.log10((BANK[rate][j]@P.T).T+EPS)
    m=X.mean((0,2)); L=np.empty(T,np.float32); l=m[0]
    for t in range(T): l+=TAU*(m[t]-l); L[t]=l
    return np.clip((X-L[None,:,None])/20,-2,5)
class Lib:
    def __init__(s,pianos,part,root='data/'):
        s.P=[]
        for p in pianos:
            z=np.load(f'{root}piano-{p}.npz'); s.P.append((p,z['idx'],[z[f'a{k}'].astype(np.float32) for k in z['k']]))
        def load(n):
            z=np.load(root+n+'.i.npz'); o=np.concatenate([[0],np.cumsum(z['n'])]); l=[(int(o[i]),int(o[i+1])) for i in range(len(z['n']))]; return np.load(root+n+'.x.npy',mmap_mode='r'),l,z
        def cut(l,q=.85): k=int(len(l)*q); return l[:k] if part=='train' else l[k:]
        x,l,_=load('bruits'); rng=np.random.default_rng(3); l=[l[i] for i in rng.permutation(len(l))]; s.noise=(x,cut(l))
        x,l,_=load('musique'); l=[l[i] for i in rng.permutation(len(l))]; s.music=(x,cut(l))
        x,l,z=load('voix'); sp=z['sp']; u=sorted(set(sp)); te=set(u[:3]); s.voice=(x,[q for q,p in zip(l,sp) if (p in te)==(part!='train')])
        x,l,_=load('piece-reel'); l=[l[i] for i in rng.permutation(len(l))]; a=(x,cut(l)); x,l,_=load('piece-simule'); l=[l[i] for i in rng.permutation(len(l))]; s.rir=[a,(x,cut(l))]
        s.songs=[]
        for f in sorted(glob.glob('../../assets/pieces/*.json')):
            d=json.load(open(f)); N=[]
            for h in 'RL':
                a=np.array(d[h]).reshape(-1,4); b=np.cumsum(a[:,0])/480
                N+= [(b[i],a[i,1]/480,int(a[i,2]),h) for i in range(len(a))]
            N.sort(); s.songs.append((N,np.array(d['tempos'],float)))
def take(r,src,n,loop=True):
    x,l=src; out=np.zeros(n,np.float32); p=0
    while p<n:
        a,b=l[r.integers(len(l))]; m=min(b-a,n-p); o=a+(r.integers(b-a-m+1) if b-a>m else 0); y=x[o:o+m].astype(np.float32); y/=np.sqrt((y**2).mean())+1e-3; y=y[:m]
        f=min(480,len(y)//2); y[:f]*=np.linspace(0,1,f); y[len(y)-f:]*=np.linspace(1,0,f); out[p:p+m]=y; p+=m
        if not loop: break
    return out
def score(r,L,dur):
    ev=[]; u=r.random()   # (t,duree,note,force)
    if u<.38:
        N,tp=L.songs[r.integers(len(L.songs))]; i=r.integers(len(N)); b0=N[i][0]; spq=tp[tp[:,0]<=b0*480][-1,1]*r.uniform(1,2.6); tr=r.integers(-4,5); hand=r.choice(['','R','L'],p=[.5,.27,.23]); v0=r.uniform(.15,.9)
        for b,d,m,h in N[i:i+400]:
            t=(b-b0)*spq
            if t>dur: break
            if hand and h!=hand: continue
            ev.append((t+abs(r.normal(0,.012)),max(.08,d*spq*r.uniform(.6,1.05)),m+tr,np.clip(v0+r.normal(0,.1)-(.1 if h=='L' else 0),.03,1)))
    else:
        t=r.uniform(0,.8); c=int(np.clip(r.normal(62,13),30,96)); gap=np.exp(r.uniform(np.log(.12),np.log(1.6))); v0=r.uniform(.08,.95); poly=r.choice([1,2,3,4,6],p=[.45,.2,.17,.12,.06]); rep=r.uniform(0,.35); leg=r.uniform(.3,1.6); prev=c; two=r.random()<.35; low=int(np.clip(c-r.integers(12,30),24,80))
        while t<dur:
            k=1 if r.random()<.5 else r.integers(1,poly+1); g=gap*np.exp(r.normal(0,.35)); ms=set()
            if r.random()>rep: prev=int(np.clip(prev+round(r.normal(0,4)),c-14,c+14))
            ms.add(prev)
            for _ in range(k-1): ms.add(prev+int(r.choice([-12,-9,-8,-7,-5,-4,-3,3,4,5,7,8,9,12,12,-12,2,1])))
            if two and r.random()<.6:
                a=low+int(r.integers(-5,6)); ms.add(a)
                if r.random()<.4: ms.add(a+int(r.choice([12,7,4,3,12])))
            for m in ms: ev.append((t+(0 if k==1 else abs(r.normal(0,.014))),max(.07,g*leg*r.uniform(.6,1.4)),m,np.clip(v0+r.normal(0,.12),.02,1)))
            t+=g
    return [(t,d,m,v) for t,d,m,v in ev if 21<=m<=108 and t<dur]
def render(r,L,ev,n,pre):
    # pre : avance en echantillons avant t=0
    x=np.zeros(n,np.float32); name,idx,A=L.P[r.integers(len(L.P))]; glob_=float(np.clip(r.normal(-.03,.09) if r.random()<.8 else r.normal(-.12,.22),-.5,.4)); tune=r.normal(0,.04 if r.random()<.8 else .1,109); lev=r.normal(0,1.2,109); ped=r.random()<.3; S=[]; dyn=r.uniform(22,40)
    ev=sorted(ev); nxt={}
    for q in range(len(ev)-1,-1,-1):
        t,d,m,v=ev[q]; e=nxt.get(m,1e9); nxt[m]=t; end=t+d
        if ped: end=max(end,(int(t/2.2)+1)*2.2)
        if m>90: end=t+20
        end=min(end,e-.01 if e-t>.06 else e)
        S.append((t,end,m,v))
    notes=[]
    for t,end,m,v in S[::-1]:
        c=np.abs(idx[:,0]-m)*3+np.abs(idx[:,1]-v)*4+r.random(len(idx))*1.2; k=int(np.argmin(c)); a=A[k]; dm=m-idx[k,0]+glob_+tune[m]; q=2**(dm/12)
        i0=pre+int(t*SR); N=min(n-i0,int((end-t+.45)*SR),int((len(a)-2)/q))
        if N<200: continue
        p=np.arange(N,dtype=np.float32)*np.float32(q); j=p.astype(np.int32); f=p-j; y=a[j]*(1-f)+a[j+1]*f
        rel=int((end-t)*SR)
        if rel<N: tau=(.03+.09*max(0,(72-m))/48)*SR*1.0; y[rel:]*=np.exp(-np.arange(N-rel,dtype=np.float32)/tau)
        g=10**(((v-1)*dyn+lev[m])/20); y*=g; x[i0:i0+N]+=y; notes.append((t,end,m,v))
    return x,notes
def clip(r,L,secs=6.,rate=None,neg=.09,snr=None,noise=None,full=False):
    # renvoie traits [3,T,NB], notes (t en s depuis la premiere image)
    rate=rate or int(r.choice([48000,44100],p=[.7,.3])); T=int(secs*50); pre=16384+int(.1*SR); n=pre+int((secs+.05)*SR)
    ev=[] if r.random()<neg else score(r,L,secs)
    x,notes=render(r,L,ev,n,pre)
    F=sfft.next_fast_len(n+80000,True); H=np.ones(F//2+1,np.complex64); fr=np.fft.rfftfreq(F,1/SR)
    # piece : son direct plus ou moins proche
    if r.random()<.85:
        X,l=L.rir[int(r.random()<.45)]; a,b=l[r.integers(len(l))]; h=X[a:b].astype(np.float32).copy(); h[72:]*=10**(r.uniform(-14,3)/20); H=sfft.rfft(h,F)
    # micro et haut-parleur : graves et aigus deformes
    pts=np.sort(np.exp(r.uniform(np.log(40),np.log(14000),6))); E=np.interp(np.log(fr+1),np.log(pts),r.normal(0,1,6)*r.uniform(1,6)); fc=np.exp(r.uniform(np.log(25),np.log(220))); E=10**(E/20)/np.sqrt(1+(fc/(fr+1))**(2*r.integers(1,4)))
    if r.random()<.3: E=E/np.sqrt(1+(fr/r.uniform(3000,12000))**4)
    if notes: x=sfft.irfft(sfft.rfft(x,F)*H*E.astype(np.float32),F)[:n]
    ref=np.sqrt((x**2).mean()) if notes else .05
    ref=max(ref,1e-5); kind=noise if noise is not None else r.choice(['calme','voix','tele','maison','musique'],p=[.27,.21,.17,.27,.08])
    if kind!='calme':
        s=snr if snr is not None else r.uniform(-6,32) if notes else r.uniform(-15,25)
        if kind=='voix': y=take(r,L.voice,n)
        elif kind=='tele': y=take(r,L.voice,n)+take(r,L.music,n)*r.uniform(.1,1.2)+take(r,L.noise,n)*r.uniform(0,.3)
        elif kind=='musique': y=take(r,L.music,n)
        else:
            y=take(r,L.noise,n)
            if r.random()<.4: y=y+take(r,L.noise,n)*r.uniform(.1,1)
        if r.random()<.6:
            X,l=L.rir[int(r.random()<.5)]; a,b=l[r.integers(len(l))]; y=sfft.irfft(sfft.rfft(y,F)*sfft.rfft(X[a:b].astype(np.float32),F)*E.astype(np.float32),F)[:n]
        y/=np.sqrt((y**2).mean())+1e-9; x=x+y*ref*10**(-s/20)
    if r.random()<.14:
        e=ss.lfilter([.0004],[1,-.9996],np.abs(x[::16])+1e-6)+1e-5; e=np.interp(np.arange(n),np.arange(len(e))*16,e).astype(np.float32); x=x*(e/e.max()+.02)**(-r.uniform(.2,.75))
    pk=np.abs(x).max()+1e-9; x=x/pk*10**(r.uniform(-45,-.5)/20)
    x=x+r.normal(0,1,n).astype(np.float32)*10**(r.uniform(-95,-62)/20)
    if r.random()<.08: x=np.tanh(x*r.uniform(1,4)/(np.abs(x).max()+1e-9))
    x=x.astype(np.float32)
    if rate!=SR: x=ss.resample_poly(x,147,160).astype(np.float32)
    t0=int(pre*rate/SR)
    if full: return x,notes,rate,t0
    return features(x,rate,T,t0),notes
def target(notes,T):
    # 0 non, 1 oui, 2 sans importance, 3 non, et c'est un piege (rebond de la meme touche, harmoniques) ; R = la note sonne
    Y=np.zeros((T,88),np.uint8); R=np.zeros((T,88),np.uint8); f=lambda x:max(0,int(x/.02)+1)
    for t,end,m,v in notes:
        k=m-21; a=f(t+.18); b=f(min(end,t+.9)); Y[a:b,k]=3
        for h in (12,19,24,28):
            if k+h<88: Y[f(t):f(t+.32),k+h]=3
        for h in (12,19):
            if k-h>=0: Y[f(t):f(t+.32),k-h]=3
    for t,end,m,v in notes:
        k=m-21; a=max(0,int(np.ceil(t/.02))); Y[a:f(t+.055),k]=2; z=Y[f(t+.14):f(t+.18),k]; z[z!=1]=2
    for t,end,m,v in notes:
        k=m-21; Y[f(t+.055):f(t+.14),k]=1; R[f(t+.055):f(min(end,t+3)),k]=1
    return Y,R
if __name__=='__main__':
    import time
    L=Lib(['kw'],'train') ; r=np.random.default_rng(1); t=time.time()
    for i in range(20): X,N=clip(r,L)
    print((time.time()-t)/20,'s par extrait',X.shape,X.min(),X.max(),len(N))
