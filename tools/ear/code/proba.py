# les reponses de l'oreille pour toutes les seances d'epreuve (traits gardes sur disque)
import sys,json,os,torch,numpy as np; sys.path.insert(0,'code'); import gen; from net import Net
src,tag,D=sys.argv[1],sys.argv[2],(sys.argv[3] if len(sys.argv)>3 else 'js/ep/'); torch.set_num_threads(int(os.environ.get('TH','2')))
n=Net(); n.load_state_dict(torch.load(src)['m']); n.eval(); idx=json.load(open(D+'index.json')); T=1200
for e in idx:
    f=D+e['f']; g=f+'.feat.npy'
    if os.path.exists(g): X=np.load(g).astype(np.float32)
    else: x=np.fromfile(f,np.int16).astype(np.float32)/32767; X=gen.features(np.concatenate([np.zeros(16),x]).astype(np.float32),48000,T,16400); np.save(g,X.astype(np.float16))
    with torch.no_grad(): z=torch.sigmoid(n(torch.from_numpy(X)[None]))[0].numpy()
    (z*255).round().astype(np.uint8).tofile(f'{f}.{tag}')
