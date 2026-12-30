import sys,torch,numpy as np; sys.path.insert(0,'code'); from net import *
src,dst=sys.argv[1:3]; m=torch.load(src)['m']; n=Net(); n.load_state_dict(m); n.eval(); out=[]
def bn(b): g=(b.weight/torch.sqrt(b.running_var+b.eps)).detach(); return g,(b.bias-b.running_mean*g).detach()
def put(x): out.append(x.detach().contiguous().numpy().astype(np.float32).ravel())
g,b=bn(n.b1); W=torch.cat([h.weight.reshape(C,3,5) for h in n.h],1).reshape(C,-1); put(W*g[:,None]); put(b); put(n.key[0,:,0].T)
g,b=bn(n.bt0); put(n.t0.weight[...,0].permute(0,2,1).reshape(C,-1)*g[:,None]); put(b)
put(n.red.weight.reshape(M,C)); put(n.red.bias)
g,b=bn(n.b2); put(torch.cat([n.near.weight[:,:,0].permute(0,2,1).reshape(C,-1),n.far.weight.reshape(C,-1)],1)*g[:,None]); put(b)
for d in n.dw: put(d.weight.reshape(C,3))
bs=[bn(q) for q in n.bn]
for p,(g,b) in zip(n.pw,bs): put(p.weight.reshape(C,C)*g[:,None])
for g,b in bs: put(b)
put(n.out.weight.reshape(2,C)); put(n.out.bias); x=np.concatenate(out); x.tofile(dst); print(len(x),'poids',np.isfinite(x).all(),np.abs(x).max())
