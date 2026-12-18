"""Write oahu/data.js from oahu/tools/case.json. Run prep.py first."""
import os, json

HERE = os.path.dirname(__file__)
c = json.load(open(os.path.join(HERE, 'case.json')))
N = len(c['names'])

# Geographic layout, in km east / north of a point off Oahu.
LL = {1:(-157.937,21.334),2:(-157.929,21.339),3:(-157.895,21.353),4:(-157.885,21.326),5:(-157.864,21.319),
      6:(-157.857,21.312),7:(-157.835,21.285),8:(-157.800,21.410),9:(-157.808,21.284),10:(-157.801,21.278),
      11:(-157.826,21.316),12:(-157.815,21.346),13:(-157.785,21.292),14:(-157.746,21.393),15:(-157.738,21.387),
      16:(-157.752,21.287),17:(-157.706,21.345),18:(-157.706,21.292),19:(-157.966,21.401),20:(-158.010,21.452),
      21:(-157.930,21.386),22:(-158.018,21.379),23:(-158.009,21.386),24:(-158.075,21.340),25:(-158.013,21.321),
      26:(-158.004,21.327),27:(-157.955,21.680),28:(-158.100,21.590),29:(-157.925,21.640),30:(-158.020,21.500),
      31:(-158.130,21.571),32:(-157.906,21.606),33:(-158.185,21.440),34:(-158.065,21.495),35:(-158.090,21.311),
      36:(-158.110,21.326),37:(-158.125,21.358)}
lon0, lat0 = -157.97, 21.47
km = lambda lon, lat: ((lon - lon0) * 103.6, (lat - lat0) * 110.9)
fuel = {2:'oil', 23:'oil', 34:'bio', 35:'coal', 36:'bio', 37:'oil'}
renk = {23:'solar', 26:'solar', 27:'wind', 28:'wind', 33:'solar'}
nice = lambda n: n.replace('138', '').replace('69', '').strip().title()
BT = {'PQ': 0, 'PV': 1, 'SL': 2}

# Renewable units run at their cap where the case leaves room; the rest of the
# bus output is dispatchable. Generation is NOT rescaled to load: under AC it
# has to cover the 18 MW of losses as well.
B = []
for i in range(N):
    e, nn = km(*LL[i + 1])
    name = c['names'][i]
    ren = min(c['rencap'][i], max(0.0, c['pg'][i]))
    B.append(dict(
        n=nice(name), kv=138 if '138' in name else 69,
        e=round(e, 2), nn=round(nn, 2),
        load=round(c['load'][i], 1),
        gen=round(c['pg'][i] - ren, 1),
        pmax=round(c['pmax'][i], 1),
        ren=round(ren, 1), renCap=round(c['rencap'][i], 1),
        qg=round(c['qg'][i], 1),
        sh=round(c['shunt'][i], 1),
        vs=round(c['vm'][i], 4),
        qmin=round(c['qmin'][i], 1), qmax=round(c['qmax'][i], 1),
        bt=BT[c['btype'][i]],
        fuel=fuel.get(i + 1, ''), rk=renk.get(i + 1, '')))

BR = [[e['a'], e['b'], round(e['r'], 6), round(e['x'], 6), round(e['bc'], 6), e['rate']] for e in c['br']]
# The solved state the case was built from, so the engine can check itself.
REF = dict(vm=[round(v, 6) for v in c['vm']], ang=[round(v, 4) for v in c['ang']],
           p=c['ac'], q=c['acq'])

js = ('const BUSES = ' + json.dumps(B, separators=(',', ':')).replace('},{', '},\n  {') + ';\n'
      + 'const BR = ' + json.dumps(BR, separators=(',', ':')) + ';\n'
      + 'const REF = ' + json.dumps(REF, separators=(',', ':')) + ';\n')
open(os.path.join(HERE, '..', 'data.js'), 'w').write(js)
print('wrote data.js, %d bytes' % len(js))
print('load %.1f  gen %.1f  (dispatchable %.1f + renewable %.1f)'
      % (sum(b['load'] for b in B), sum(b['gen'] + b['ren'] for b in B),
         sum(b['gen'] for b in B), sum(b['ren'] for b in B)))
print('bus types: %d PQ, %d PV, 1 slack (%s)'
      % (sum(1 for b in B if b['bt'] == 0), sum(1 for b in B if b['bt'] == 1),
         next(b['n'] for b in B if b['bt'] == 2)))
