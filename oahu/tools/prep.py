import os
GK = os.environ.get('GRIDKIT_CASES', 'GridKit/cases')  # path to GridKit's cases/ folder
import json, collections, numpy as np
o=json.load(open(GK+'/OptimalPowerFlow/Hawaii/Hawaii.case.json'))
s=json.load(open(GK+'/PhasorDynamics/Hawaii/Hawaii.state.json'))
N=len(o['buses']); names={b['number']:b['name'] for b in o['buses']}
V=np.array([complex(s['buses'][str(i)]['Vr'],s['buses'][str(i)]['Vi']) for i in range(1,N+1)])
Y=np.zeros((N,N),complex); br=[]
for x in o['devices']:
  if x['class']!='Branch': continue
  a,b=x['ports']['bus1']-1,x['ports']['bus2']-1; p=x['params']; y=1/complex(p['R'],p['X']); bc=p['B']
  Y[a,a]+=y+1j*bc/2; Y[b,b]+=y+1j*bc/2; Y[a,b]-=y; Y[b,a]-=y
  br.append(dict(a=a,b=b,r=p['R'],x=p['X'],rate=round(p['Smax']*100)))
S=V*np.conj(Y@V)*100
load=np.zeros(N); 
for x in o['devices']:
  if x['class']=='Load': load[x['ports']['bus']-1]+=x['params']['P']*100
pg=S.real+load
print('gen by bus', {names[i+1]:round(pg[i],1) for i in range(N) if abs(pg[i])>0.5})
print('total gen',pg.sum().round(1),'load',load.sum().round(1),'losses',S.real.sum().round(1))
ang=np.angle(V,deg=True)
# AC branch flows
ac=[ ((V[e['a']]*np.conj((V[e['a']]-V[e['b']])/complex(e['r'],e['x']))).real*100) for e in br]
json.dump(dict(names=[names[i+1] for i in range(N)], load=load.round(2).tolist(), pg=pg.round(2).tolist(), ang=ang.round(3).tolist(), br=br, ac=[round(v,2) for v in ac]), open(os.path.join(os.path.dirname(__file__), 'case.json'),'w'))
