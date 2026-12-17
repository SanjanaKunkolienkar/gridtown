import os
GK = os.environ.get('GRIDKIT_CASES', 'GridKit/cases')  # path to GridKit's cases/ folder
import json, numpy as np
c=json.load(open(os.path.join(os.path.dirname(__file__), 'case.json'))); N=37; br=c['br']; load=np.array(c['load']); pg=np.array(c['pg'])
pg=pg*(load.sum()/pg.sum())
def dcflow(P, out=set(), ref=36):
  B=np.zeros((N,N))
  for k,e in enumerate(br):
    if k in out: continue
    y=1/e['x']; a,b=e['a'],e['b']; B[a,a]+=y;B[b,b]+=y;B[a,b]-=y;B[b,a]-=y
  idx=[i for i in range(N) if i!=ref]
  th=np.zeros(N); th[idx]=np.linalg.lstsq(B[np.ix_(idx,idx)],P[idx]/100,rcond=None)[0]
  return np.array([0 if k in out else (th[e['a']]-th[e['b']])/e['x']*100 for k,e in enumerate(br)]), th
f,th=dcflow(pg-load)
ac=np.array(c['ac'])
print('corr DC vs AC', np.corrcoef(f,ac)[0,1].round(4), 'max abs diff MW', np.abs(f-ac).max().round(1))
print('angle corr', np.corrcoef(np.degrees(th), np.array(c['ang'])-c['ang'][36])[0,1].round(4))
rate=np.array([e['rate'] for e in br])
print('base max loading', (np.abs(f)/rate).max().round(3), 'argmax', np.argmax(np.abs(f)/rate))
import networkx as nx
o=json.load(open(GK+'/OptimalPowerFlow/Hawaii/Hawaii.case.json'))
pmax=np.zeros(N); ren=np.zeros(N)
for x in o['devices']:
  if x['class']=='Generator':
    b=x['ports']['bus']-1; p=x['params']
    if p['c1']==0: ren[b]+=p['Pmax']*100
    else: pmax[b]+=p['Pmax']*100
print('pmax disp', {c['names'][i]:round(pmax[i]) for i in range(N) if pmax[i]}); print('ren', {c['names'][i]:round(ren[i]) for i in range(N) if ren[i]})
renout=np.minimum(ren, pg)  # renewables first at each bus
disp0=pg-renout
def dispatch(lam):
  L=load*lam; extra=L.sum()-pg.sum(); g=disp0.copy(); head=np.maximum(pmax-g,0)
  g+=head/head.sum()*extra; return renout+g, L
def nm1(lam):
  P,L=dispatch(lam); base,_=dcflow(P-L)
  G=nx.MultiGraph(); G.add_nodes_from(range(N))
  for k,e in enumerate(br): G.add_edge(e['a'],e['b'],key=k)
  res=[]
  for k,e in enumerate(br):
    H=G.copy(); H.remove_edge(e['a'],e['b'],key=k)
    if not nx.is_connected(H): res.append((k,None,None)); continue
    f,_=dcflow(P-L,{k}); r=np.abs(f)/rate; r[k]=0; j=int(np.argmax(r)); res.append((k,j,r[j]))
  return base,res
nm=lambda k: f"{c['names'][br[k]['a']]}-{c['names'][br[k]['b']]}#{k}"
for lam in [1.0,1.1,1.2,1.25,1.3]:
  base,res=nm1(lam); bad=[(nm(k),nm(j),round(v,2)) for k,j,v in res if v and v>1]
  print(f'lam {lam}: base max {(np.abs(base)/rate).max():.2f}, splits {sum(1 for r in res if r[1] is None)}, violations {len(bad)}', bad[:8])
