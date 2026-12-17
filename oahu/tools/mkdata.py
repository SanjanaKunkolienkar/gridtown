import os
GK = os.environ.get('GRIDKIT_CASES', 'GridKit/cases')  # path to GridKit's cases/ folder
import json, numpy as np
c=json.load(open(os.path.join(os.path.dirname(__file__), 'case.json'))); o=json.load(open(GK+'/OptimalPowerFlow/Hawaii/Hawaii.case.json'))
N=37; load=np.array(c['load']); pg=np.array(c['pg']); pg=pg*(load.sum()/pg.sum())
pmax=np.zeros(N); ren=np.zeros(N)
for x in o['devices']:
  if x['class']=='Generator':
    b=x['ports']['bus']-1; p=x['params']
    if p['c1']==0: ren[b]+=p['Pmax']*100
    else: pmax[b]+=p['Pmax']*100
renout=np.minimum(ren,pg); disp=pg-renout
LL={1:(-157.937,21.334),2:(-157.929,21.339),3:(-157.895,21.353),4:(-157.885,21.326),5:(-157.864,21.319),6:(-157.857,21.312),7:(-157.835,21.285),8:(-157.800,21.410),9:(-157.808,21.284),10:(-157.801,21.278),11:(-157.826,21.316),12:(-157.815,21.346),13:(-157.785,21.292),14:(-157.746,21.393),15:(-157.738,21.387),16:(-157.752,21.287),17:(-157.706,21.345),18:(-157.706,21.292),19:(-157.966,21.401),20:(-158.010,21.452),21:(-157.930,21.386),22:(-158.018,21.379),23:(-158.009,21.386),24:(-158.075,21.340),25:(-158.013,21.321),26:(-158.004,21.327),27:(-157.955,21.680),28:(-158.100,21.590),29:(-157.925,21.640),30:(-158.020,21.500),31:(-158.130,21.571),32:(-157.906,21.606),33:(-158.185,21.440),34:(-158.065,21.495),35:(-158.090,21.311),36:(-158.110,21.326),37:(-158.125,21.358)}
lon0,lat0=-157.97,21.47
def km(lon,lat): return ((lon-lon0)*103.6,(lat-lat0)*110.9)
fuel={2:'oil',23:'oil',34:'bio',35:'coal',36:'bio',37:'oil'}
renk={23:'solar',26:'solar',27:'wind',28:'wind',33:'solar'}
def nice(n):
  n=n.replace('138','').replace('69','').strip().title(); return n
B=[]
for i in range(N):
  e,nn=km(*LL[i+1]); name=c['names'][i]
  B.append(dict(n=nice(name),kv=138 if '138' in name else 69,e=round(e,2),nn=round(nn,2),load=round(load[i],1),gen=round(disp[i],1),pmax=round(pmax[i],1),ren=round(renout[i],1),renCap=round(ren[i],1),fuel=fuel.get(i+1,''),rk=renk.get(i+1,'')))
BR=[[e['a'],e['b'],round(e['x'],5),e['rate']] for e in c['br']]
js='const BUSES = '+json.dumps(B,separators=(',',':')).replace('},{','},\n  {')+';\nconst BR = '+json.dumps(BR,separators=(',',':'))+';\n'
open(os.path.join(os.path.dirname(__file__), '..', 'data.js'),'w').write(js)
print(js[:600]); print(len(js))
