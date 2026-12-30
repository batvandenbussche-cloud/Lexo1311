import sys,time,os,numpy as np,torch,torch.nn.functional as F,multiprocessing as mp; sys.path.insert(0,'code')
import gen2 as gen; from net import Net
MIN=float(sys.argv[1]); TH=int(sys.argv[2]); NG=int(sys.argv[3]); OUT=sys.argv[4]; INIT=sys.argv[5] if len(sys.argv)>5 else None
T=300; CAP=4000; B=12; BF=os.environ.get('BF','1')=='1'
def worker(L,seed,X,Y,R,cnt,stop):
    import scipy.fft; r=np.random.default_rng(seed); os.nice(1)
    x=np.frombuffer(X,np.uint8).reshape(CAP,3,T,300); y=np.frombuffer(Y,np.uint8).reshape(CAP,T,88); q=np.frombuffer(R,np.uint8).reshape(CAP,T,88)
    while not stop.value:
        f,N=gen.clip(r,L); a,b=gen.target(N,T)
        if not np.isfinite(f).all(): print('extrait abime',flush=True); continue
        with cnt.get_lock(): i=cnt.value; cnt.value+=1
        i%=CAP; x[i]=np.round((f+2)/7*255).astype(np.uint8); y[i]=a; q[i]=b
def main():
    mp.set_start_method('fork'); L=gen.Lib(['salamander','iowa','kw','ydp'],'train'); print('sons charges',flush=True)
    X=mp.RawArray('B',CAP*3*T*300); Y=mp.RawArray('B',CAP*T*88); R=mp.RawArray('B',CAP*T*88); cnt=mp.Value('q',0); stop=mp.Value('b',0)
    W=[mp.Process(target=worker,args=(L,1000+int(time.time())%100000+k,X,Y,R,cnt,stop),daemon=True) for k in range(NG)]; [w.start() for w in W]
    torch.set_num_threads(TH); net=Net().to(memory_format=torch.channels_last)
    if INIT: net.load_state_dict(torch.load(INIT)['m'])
    opt=torch.optim.AdamW(net.parameters(),float(os.environ.get('LR','3e-3')),weight_decay=1e-3); print(sum(p.numel() for p in net.parameters()),'poids',flush=True)
    x=np.frombuffer(X,np.uint8).reshape(CAP,3,T,300); y=np.frombuffer(Y,np.uint8).reshape(CAP,T,88); q=np.frombuffer(R,np.uint8).reshape(CAP,T,88)
    while cnt.value<300: time.sleep(1)
    r=np.random.default_rng(0); t0=time.time(); it=0; bad=0; acc=[]; lr0=opt.param_groups[0]['lr']; ema={k:v.clone() for k,v in net.state_dict().items()}
    while time.time()-t0<MIN*60:
        p=(time.time()-t0)/(MIN*60); lr=lr0*min(1,(it+1)/200)*(.5+.5*np.cos(np.pi*p))+2e-5
        for g in opt.param_groups: g['lr']=lr
        hi=min(CAP,cnt.value-NG); i=np.sort(r.choice(hi,B,replace=False))
        a=torch.from_numpy(x[i].astype(np.float32)*(7/255)-2); a=a+torch.randn(B,1,1,1)*.05; b=torch.from_numpy(y[i]); c=torch.from_numpy(q[i]).float()
        a=a.contiguous(memory_format=torch.channels_last)
        with torch.autocast('cpu',torch.bfloat16,enabled=BF): z=net(a)
        z=z.float(); w=(b!=2).float(); w[:,:40]=0; tg=(b==1).float(); w=w*(1+3*tg+2*(b==3))
        l1=(F.binary_cross_entropy_with_logits(z[:,0],tg,reduction='none')*w).sum()/(B*T*.6); l2=F.binary_cross_entropy_with_logits(z[:,1,40:],c[:,40:],reduction='sum')/(B*T)
        l=l1+.08*l2; opt.zero_grad(); l.backward(); gn=torch.nn.utils.clip_grad_norm_(net.parameters(),2.); it+=1
        if not (torch.isfinite(gn) and torch.isfinite(l)):
            bad+=1; print('pas saute',it,l.item(),[n for n,p in net.named_parameters() if p.grad is not None and not torch.isfinite(p.grad).all()][:6],torch.isfinite(z).all().item(),flush=True)
            if bad>30: raise SystemExit('trop de pas sautes')
            continue
        opt.step()
        with torch.no_grad():
            d=min(.999,it/(it+100)); 
            for k,v in net.state_dict().items(): ema[k]=ema[k]*d+v*(1-d) if v.dtype.is_floating_point else v.clone()
        acc.append((l1.item(),l2.item()))
        if it%50==0: m=np.mean(acc,0); acc=[]; print(f'{it} {time.time()-t0:.0f}s attaque {m[0]:.4f} tenue {m[1]:.3f} extraits {cnt.value} pas {lr:.5f}',flush=True)
        if it%200==0: torch.save({'m':ema},OUT)
    torch.save({'m':ema},OUT); stop.value=1; print('termine',flush=True)
main()
