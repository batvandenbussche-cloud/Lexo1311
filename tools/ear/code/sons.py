# Range tous les sons : pianos (note, force, wav mono 48 kHz float16), pieces, bruits, voix
import numpy as np, soundfile as sf, scipy.signal as ss, glob, re, os, io, sys, json
SR=48000; OUT='data'
NM={'C':0,'C#':1,'Db':1,'D':2,'D#':3,'Eb':3,'E':4,'F':5,'F#':6,'Gb':6,'G':7,'G#':8,'Ab':8,'A':9,'A#':10,'Bb':10,'B':11}
def midi(s): m=re.match(r'([A-G][#b]?)(-?\d)',s); return NM[m[1]]+12*(int(m[2])+1)
def rs(x,r):
    if x.ndim>1: x=x.mean(1)
    if r!=SR:
        from math import gcd; g=gcd(r,SR); x=ss.resample_poly(x,SR//g,r//g)
    return x.astype(np.float32)
def trim(x):
    # coupe le silence avant l'attaque : premier instant a 3 % du maximum, moins 3 ms
    e=np.abs(x); p=e[:SR*2].max(); i=int(np.argmax(e>p*.03)); return x[max(0,i-144):]
def garde(nom,items):
    out={}; idx=[]
    for k,(m,v,x) in enumerate(items):
        x=trim(x)[:SR*9]; g=np.abs(x).max(); 
        if g<1e-5: continue
        out[f'a{k}']=(x/g).astype(np.float16); idx.append((m,v,float(g)))
        out.setdefault('k',[]).append(k)
    out['idx']=np.array(idx); out['k']=np.array(out['k']); np.savez(f'{OUT}/piano-{nom}.npz',**out); print(nom,len(idx),'forces',sorted(set(i[1] for i in idx))[:20],'notes',min(i[0] for i in idx),max(i[0] for i in idx),flush=True)
def sal():
    it=[]
    for f in sorted(glob.glob('dl/sal/*/44.1khz16bit/*v*.wav')):
        m=re.match(r'([A-G]#?\d)v(\d+)\.wav',os.path.basename(f))
        if not m or int(m[2]) not in (1,3,5,7,9,11,13): continue
        x,r=sf.read(f,frames=44100*10); it.append((midi(m[1]),int(m[2])/16,rs(x,r)))
    garde('salamander',it)
def iowa():
    it=[]
    for f in sorted(glob.glob('dl/iowa/*.aiff')):
        m=re.match(r'Piano\.(pp|mf|ff)\.([A-G]b?\d)\.aiff',os.path.basename(f))
        if not m: continue
        x,r=sf.read(f,frames=44100*11); it.append((midi(m[2]),{'pp':.25,'mf':.6,'ff':.9}[m[1]],rs(x,r)))
    garde('iowa',it)
def kw():
    it=[]
    for f in sorted(glob.glob('dl/kw/*/samples/*.flac')):
        m=re.match(r'([A-G]#?\d)v([LH])',os.path.basename(f)); x,r=sf.read(f,frames=48000*10); it.append((midi(m[1]),{'L':.35,'H':.85}[m[2]],rs(x,r)))
    garde('kw',it)
def k18():
    it=[]; F={'pp':.12,'p':.27,'mp':.42,'mf':.57,'f':.75,'ff':.92}
    for f in sorted(glob.glob('dl/k18/K18/*.wav')):
        m=re.match(r'([A-G]#?\d)\.(pp|p|mp|mf|f|ff)\.wav',os.path.basename(f))
        if m: x,r=sf.read(f,frames=48000*10); it.append((midi(m[1]),F[m[2]],rs(x,r)))
    garde('k18',it)
def ydp():
    import struct
    b=open(glob.glob('dl/ydp/*/*.sf2')[0],'rb').read(); i=b.find(b'smpl'); n=struct.unpack('<I',b[i+4:i+8])[0]; pcm=np.frombuffer(b[i+8:i+8+n],'<i2').astype(np.float32)/32768
    i=b.find(b'shdr'); n=struct.unpack('<I',b[i+4:i+8])[0]; h=b[i+8:i+8+n]; it=[]
    for k in range(0,n-46,46):
        nm,a,z,ls,le,sr,key,cor,link,ty=struct.unpack('<20sIIIIIBbHH',h[k:k+46]); nm=nm.split(b'\0')[0].decode()
        if k<46*6: print(nm,a,z,sr,key,ty)
        if ty&2: continue   # une seule voie sur les deux
        m=re.search(r'v(\d+)|L(\d)|_(\d+)$',nm); it.append((key if key<128 else None,nm,rs(pcm[a:z][:int(sr*10)],sr)))
    print([ (x[0],x[1]) for x in it][:12],len(it))
    vs={}
    for m,nm,x in it: vs.setdefault(m,[]).append((float(np.abs(x[:20000]).max()),nm,x))
    garde('ydp',[(m,(r+.5)/len(l),x) for m,l in vs.items() for r,(g,nm,x) in enumerate(sorted(l,key=lambda q:q[0]))])
def bruits():
    import pyarrow.parquet as pq
    BAD=re.compile(r"\b(pianos?|music\w*|melod\w*|harmon(y|ies|ica)|guitars?|chimes?|bells?|organ|harp|marimba|xylophone|vibraphone|synth\w*|musical|chords?|sings?|singing|sung|vocal performance|hums|humming|whistl\w*|glockenspiel|violins?|cello|flute|trumpet|horn|saxophone|accordion|gongs?|keyboard instrument|semitone|note is played|arpeggi\w*)\b",re.I)
    HOME=re.compile(r"\b(water|sink|tap|faucet|dish\w*|plates?|cutlery|kitchen|door|footsteps?|vacuum|fan|traffic|car|dogs?|bark\w*|cats?|meow|typ(ing|ewriter)|keystrokes?|television|tv|radio|crowd|laugh\w*|cough\w*|baby|cry\w*|rain|wind|engine|clock|ticking|paper|knock\w*|cupboard|drawer|chair|breath\w*|sneez\w*|speech|speak\w*|talk\w*|voices?|conversation|applau\w*|birds?|scissors|zipper|frying|boil\w*|shower|toilet|bath|coins?|keys|pour\w*|glass|train|children|male|female|hiss)\b",re.I)
    N=[];M=[];cap=[]
    for f in sorted(glob.glob('dl/cc*-*.parquet')):
        t=pq.ParquetFile(f)
        for b in t.iter_batches(200):
            for r in b.to_pylist():
                c=r['caption'] or ''
                mus=re.search(r'\b(song|guitar|drums?|synth\w*|orchestra|musical|melody)\b',c,re.I) and not re.search('piano|keyboard|single note',c,re.I)
                ok=HOME.search(c) and not BAD.search(c)
                if not(ok or mus) or (mus and len(M)>900) or (ok and len(N)>4500): continue
                try: x,q=sf.read(io.BytesIO(r['audio']['bytes']))
                except Exception: continue
                if len(x)<q*.7: continue
                x=rs(x[:q*20],q); g=np.abs(x).max()
                if g<1e-3: continue
                (M if mus else N).append((x/g*32767).astype(np.int16)); 
        print(f,len(N),len(M),flush=True)
    for n,l in(('bruits',N),('musique',M)): np.savez(f'{OUT}/{n}.npz',x=np.concatenate(l),n=np.array([len(i) for i in l])); print(n,len(l),sum(len(i) for i in l)/SR/60,'min')
def voix():
    import pyarrow.parquet as pq
    V=[];sp=[]
    for b in pq.ParquetFile('dl/fr-test.parquet').iter_batches(100):
        for r in b.to_pylist():
            if r['audio_duration']<5 or sp.count(int(r['speaker_id']))>=60: continue
            x,q=sf.read(io.BytesIO(r['audio']['bytes'])); x=rs(x[:q*15],q); V.append((x/np.abs(x).max()*32767).astype(np.int16)); sp.append(int(r['speaker_id']))
        if sum(len(i) for i in V)>SR*3600*3: break
    np.savez(f'{OUT}/voix.npz',x=np.concatenate(V),n=np.array([len(i) for i in V]),sp=np.array(sp)); print('voix',len(V),len(set(sp)),'personnes')
def pieces():
    R=[];S=[]
    for f in glob.glob('dl/rirs/**/*.wav',recursive=True):
        x,q=sf.read(f); 
        if 'noise' in os.path.basename(f).lower(): continue
        if x.ndim>1: x=x[:,0]
        x=rs(x,q); i=int(np.argmax(np.abs(x))); x=x[max(0,i-48):i+int(SR*1.6)]; x=x/np.abs(x).max()
        (R if 'real_rirs' in f else S).append(x.astype(np.float16))
    for n,l in(('reel',R),('simule',S)): np.savez(f'{OUT}/piece-{n}.npz',x=np.concatenate(l),n=np.array([len(i) for i in l])); print('pieces',n,len(l))
if __name__=='__main__':
    for a in sys.argv[1:]: globals()[a]()
