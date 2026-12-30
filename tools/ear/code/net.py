import torch, torch.nn as nn, torch.nn.functional as F, numpy as np
NB=300; HARM=[.5,1,2,3,4,5,6,7,8,10]; C=32; M=12; FAR=[-24,-19,-12,-7,7,12,19,24]
PAD=(60,140)
class Net(nn.Module):
    # une meme petite oreille pour les 88 touches : harmoniques -> temps -> voisines -> temps
    def __init__(s,c=C,m=M,dil=(1,2,4,8)):
        super().__init__(); s.dil=dil; s.c=c; s.m=m
        s.off=[3+int(round(36*np.log2(h)))-2 for h in HARM]          # case de depart pour la touche 0
        s.h=nn.ModuleList(nn.Conv2d(3,c,(1,5),stride=(1,3),bias=False) for _ in HARM); s.b1=nn.BatchNorm2d(c)
        s.key=nn.Parameter(torch.zeros(1,c,1,88))
        s.t0=nn.Conv2d(c,c,(3,1),bias=False); s.bt0=nn.BatchNorm2d(c)
        s.red=nn.Conv2d(c,m,1); s.near=nn.Conv2d(m,c,(1,11),padding=(0,5),bias=False); s.far=nn.Conv2d(m*len(FAR),c,1,bias=False); s.b2=nn.BatchNorm2d(c)
        s.dw=nn.ModuleList(nn.Conv2d(c,c,(3,1),dilation=(d,1),groups=c,bias=False) for d in dil); s.pw=nn.ModuleList(nn.Conv2d(c,c,1,bias=False) for d in dil); s.bn=nn.ModuleList(nn.BatchNorm2d(c) for d in dil)
        s.out=nn.Conv2d(c,2,1)
        with torch.no_grad(): s.out.bias[0]=-4.; s.out.bias[1]=-2.
    def forward(s,x):                                                # x [B,3,T,NB]
        x=F.pad(x,PAD); z=0
        for o,cv in zip(s.off,s.h): a=o+PAD[0]; z=z+cv(x[...,a:a+87*3+5])
        h=F.relu(s.b1(z)+s.key)
        h=h+F.relu(s.bt0(s.t0(F.pad(h,(0,0,2,0)))))
        r=F.relu(s.red(h)); p=F.pad(r,(24,24)); f=torch.cat([p[...,24+o:24+o+88] for o in FAR],1)
        h=h+F.relu(s.b2(s.near(r)+s.far(f)))
        for d,dw,pw,bn in zip(s.dil,s.dw,s.pw,s.bn): h=h+F.relu(bn(pw(dw(F.pad(h,(0,0,2*d,0))))))
        return s.out(h)                                              # [B,2,T,88]
