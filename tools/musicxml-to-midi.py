# partition MusicXML pour piano -> MIDI à deux pistes (up/down) + mesures
import sys,json,struct
import xml.etree.ElementTree as E
S=dict(C=0,D=2,E=4,F=5,G=7,A=9,B=11);T=480
def conv(src,dst):
    r=E.parse(src).getroot();N=[];bars=[];ts=[];ks=[];ped=[];base=0;div=480;tied={}
    for m in r.find('part').findall('measure'):
        bars.append(base);at=mx=0;last=0;gr=[]
        for x in m:
            t=x.tag
            if t=='attributes':
                if x.findtext('divisions'): div=int(x.findtext('divisions'))
                if x.findtext('time/beats'): ts.append((base,int(x.findtext('time/beats')),int(x.findtext('time/beat-type'))))
                if x.findtext('key/fifths'): ks.append((base,int(x.findtext('key/fifths'))))
            elif t=='backup': at-=int(x.findtext('duration'))/div
            elif t=='forward': at+=int(x.findtext('duration'))/div
            elif t=='direction':
                p=x.find('.//pedal')
                if p is not None: ped.append((base+at,p.get('type')))
            elif t=='note':
                p=x.find('pitch');mi=p is not None and 12*(int(p.findtext('octave'))+1)+S[p.findtext('step')]+round(float(p.findtext('alter') or 0))
                st=int(x.findtext('staff') or 1)
                if x.find('grace') is not None:
                    if p is not None: gr.append((mi,st));
                    continue
                d=int(x.findtext('duration'))/div;ch=x.find('chord') is not None
                b=last if ch else at
                if not ch: last=at;at+=d
                if p is None: continue
                # petites notes : juste avant le temps
                for i,(g,s) in enumerate(gr): N.append([base+b-0.07*(len(gr)-i),0.1,g,s])
                gr=[]
                ty=[q.get('type') for q in x.findall('tie')];k=(st,mi)
                if 'stop' in ty and k in tied:
                    tied[k][1]=base+b+d-tied[k][0]
                    if 'start' not in ty: del tied[k]
                    continue
                n=[base+b,d,mi,st];N.append(n)
                if 'start' in ty: tied[k]=n
            mx=max(mx,at)
        if abs(mx-round(mx*2)/2)<.05: mx=round(mx*2)/2
        base+=mx
    # même touche écrite deux fois sur la même portée
    seen={}
    for n in N:
        k=(round(n[0],3),n[2],n[3])
        if k in seen: seen[k][1]=max(seen[k][1],n[1])
        else: seen[k]=n
    N=[n for n in seen.values() if n[0]>=0]
    # trilles écrits à une vitesse que personne ne joue : une note sur deux battements
    N.sort(key=lambda n:(n[3],n[0],n[2]));out=[]
    fast=[n for n in N if n[1]<.07];fs=set(map(id,fast));i=0
    for n in N:
        if id(n) in fs:
            q=round(n[0]/.0625)
            if q%4>1: continue
            n=[(q-q%4)*.0625+(q%4)*.125,.125,n[2],n[3]]
        out.append(n)
    N=out
    def var(v):
        o=[v&127];v>>=7
        while v: o.insert(0,128|v&127);v>>=7
        return bytes(o)
    def trk(ev,name):
        ev=sorted(ev,key=lambda e:(e[0],e[1]));o=b'\0\xff\x03'+var(len(name))+name.encode();p=0
        for t,_,d in ev: o+=var(t-p)+d;p=t
        o+=b'\0\xff\x2f\0';return b'MTrk'+struct.pack('>I',len(o))+o
    q=lambda b:round(b*T);import math
    g=[(q(b),0,b'\xff\x58\x04'+bytes([n,int(math.log2(d)),24,8])) for b,n,d in ts]+[(q(b),0,b'\xff\x59\x02'+struct.pack('b',f)+b'\0') for b,f in ks]+[(0,0,b'\xff\x51\x03'+(500000).to_bytes(3,'big'))]
    tr=[trk(g,'')]
    for s,name in ((1,'up'),(2,'down')):
        e=[]
        for b,d,mi,st in N:
            if st==s: e+=[(q(b),1,bytes([144,mi,80])),(max(q(b)+20,q(b+d)-4),0,bytes([128,mi,0]))]
        tr.append(trk(e,name))
    open(dst,'wb').write(b'MThd'+struct.pack('>IHHH',6,1,len(tr),T)+b''.join(tr))
    return bars,len(N),ped
if __name__=='__main__':
    b,n,p=conv(sys.argv[1],sys.argv[2]);json.dump([round(x,4) for x in b],open(sys.argv[2]+'.bars','w'));print(len(b),n,b[-1],p)
