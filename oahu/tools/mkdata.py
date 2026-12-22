"""Write oahu/data.js from oahu/tools/case.json. Run prep_pw.py first."""
import os, json

HERE = os.path.dirname(__file__)
c = json.load(open(os.path.join(HERE, 'case.json')))
N = len(c['names'])

# Geographic layout, in km east / north of a point off Oahu. The coordinates
# are the case's own substation latitude and longitude, carried through
# case.json by prep_pw.py. They were hand-estimated here until Dec 2026, to a
# median error of 2.7 km and a worst of 9.0 km at Wahiawa.
lon0, lat0 = -157.97, 21.47
km = lambda lon, lat: ((lon - lon0) * 103.6, (lat - lat0) * 110.9)

# Every bus of a substation shares that substation's one coordinate, so the
# transformer between two voltage levels would have zero length and draw as a
# dot. Spread a substation's buses around its real centre, highest voltage
# first, and leave the centre itself exactly where the case puts it.
SPREAD = 0.45                                    # km from the centre

# NOT IN THE CASE, and editorial. FuelTypeCode is "UN" for all 45 units and no
# fuel string appears anywhere in the .pwb, so SimAuto would return "UN" too.
# These map the synthetic plants onto the real Oahu fleet by name and size.
# What the case does settle is renewable against synchronous: the PSCAD model
# shipped with it has REGCA/REECA/REPCA inverter models on exactly the nine
# units prep_pw.py calls renewable, and synchronous machines on the rest.
fuel = {2:'oil', 23:'oil', 34:'bio', 35:'coal', 36:'bio', 37:'oil'}
renk = {23:'solar', 26:'solar', 27:'wind', 28:'wind', 33:'solar'}

def layout(lonlat, subnum, kv):
    """Bus positions in km, spread within each substation."""
    import math
    from collections import defaultdict
    at = defaultdict(list)
    for i, s in enumerate(subnum): at[s].append(i)
    pos = [None] * len(subnum)
    for s, idx in at.items():
        idx.sort(key=lambda i: -kv[i])
        cx, cy = km(*lonlat[idx[0]])
        for k, i in enumerate(idx):
            if len(idx) == 1:
                pos[i] = (cx, cy)
            else:
                a = 2 * math.pi * k / len(idx) + math.pi / 4
                pos[i] = (cx + SPREAD * math.cos(a), cy + SPREAD * math.sin(a))
    return pos
nice = lambda n: n.replace('138', '').replace('69', '').strip().title()
BT = {'PQ': 0, 'PV': 1, 'SL': 2}

# Renewable units run at their cap where the case leaves room; the rest of the
# bus output is dispatchable. Generation is NOT rescaled to load: under AC it
# has to cover the 18 MW of losses as well.
KV = [138 if '138' in n else 69 for n in c['names']]
POS = layout(c['lonlat'], c['subnum'], KV)

B = []
for i in range(N):
    e, nn = POS[i]
    name = c['names'][i]
    ren = min(c['rencap'][i], max(0.0, c['pg'][i]))
    B.append(dict(
        n=nice(name), kv=KV[i],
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
