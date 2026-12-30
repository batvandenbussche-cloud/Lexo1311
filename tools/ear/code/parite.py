import sys,torch,numpy as np; sys.path.insert(0,'code'); import gen; from net import Net
L=gen.Lib(['kw'],'test'); r=np.random.default_rng(4); x,N,rate,t0=gen.clip(r,L,3.,48000,neg=0,full=True); T=150
f=gen.features(x,rate,T,t0); n=Net(); n.load_state_dict(torch.load(sys.argv[1])['m']); n.eval()
with torch.no_grad(): z=torch.sigmoid(n(torch.from_numpy(f)[None]))[0].numpy()
x[t0-16384:].astype(np.float32).tofile('js/p.f32'); f.astype(np.float32).tofile('js/p.feat'); z.astype(np.float32).tofile('js/p.out'); print(rate,len(x)-t0+16384,z[0].max(),N[:4])
