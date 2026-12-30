# vraies notes repetees contre simples ondulations : quelle certitude, combien de temps apres la frappe ?
import json,numpy as np,sys
D='js/ep/'; tag=sys.argv[1]; T=1200; I=[e for e in json.load(open(D+'index.json')) if not e['cond'].startswith('seul')]; R=[];B=[];F=[];H=[]
for e in I:
    P=np.fromfile(D+e['f']+'.'+tag,np.uint8).reshape(2,T,88)[0]/255.; st=e['steps']; hits={}
    for t,ms in st:
        for m in ms: hits.setdefault(m,[]).append(t)
    pk=lambda m,a,b: P[max(0,int(a/.02)):max(1,int(np.ceil(b/.02))),m-21].max(initial=0)
    for m,L in hits.items():
        for i,t in enumerate(L):
            if t>22.5: continue
            p=pk(m,t+.02,t+.16)
            if i and t-L[i-1]<2: R.append((t-L[i-1],p))
            else: F.append(p)
            nx=L[i+1] if i+1<len(L) else 99
            for a,b in((.16,.24),(.24,.34),(.34,.5),(.5,.8),(.8,1.3)):
                if t+b<nx-.02: B.append((a,pk(m,t+a,t+b)))
    al=sorted((t,m) for m,L in hits.items() for t in L)
    for t,m in al:
        for h in(12,19,24,28,31,36):
            if m+h>108: continue
            if any(abs(t2-t)<.35 and (m2==m+h or m2==m+h-12 and h>12) for t2,m2 in al): continue
            H.append((h,pk(m+h,t+.02,t+.3)))
F=np.array(F);R=np.array(R);B=np.array(B);H=np.array(H);q=lambda x:' '.join(f'{(x<v).mean()*100:5.1f}' for v in(.2,.3,.4,.5,.6,.7,.8,.9))
print('part (en %) sous   .2    .3    .4    .5    .6    .7    .8    .9'); print('premiere frappe ',q(F),len(F))
for a,b in((.15,.3),(.3,.5),(.5,1),(1,2)): x=R[(R[:,0]>=a)&(R[:,0]<b)][:,1]; print(f'repetee {a}-{b}  ',q(x),len(x))
for a in(.16,.24,.34,.5,.8): x=B[B[:,0]==a][:,1]; print(f'rebond apres {a}  ',q(x),len(x))
for h in(12,19,24,28,31,36): x=H[H[:,0]==h][:,1]; print(f'harmonique +{h}   ',q(x),len(x))
