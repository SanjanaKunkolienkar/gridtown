"""Build oahu/tools/case.json from the GridKit Hawaii case.

Pure stdlib: no numpy, no GridKit clone. The two source files are fetched from a
pinned commit, or read from $GRIDKIT_CASES if you have a clone.

Fidelity note: the case carries no reactive load (every load is unity power
factor). It does carry line charging on 77 of 89 branches, generator Q limits,
and a solved complex voltage state. The one reactive device not in the device
list is a shunt capacitor at Palm, which survives in the solved state and is
recovered here the same way generation is.
"""
import os, json, cmath, subprocess, urllib.request

SHA = '208abde110061d32c62f9225570c9be00812a4d7'
RAW = 'https://raw.githubusercontent.com/ORNL/GridKit/' + SHA + '/cases/'
SRC = {'case': 'OptimalPowerFlow/Hawaii/Hawaii.case.json',
       'state': 'PhasorDynamics/Hawaii/Hawaii.state.json'}

def load(which):
    gk = os.environ.get('GRIDKIT_CASES')
    if gk:
        with open(os.path.join(gk, SRC[which])) as f: return json.load(f)
    url = RAW + SRC[which]
    try:
        with urllib.request.urlopen(url, timeout=60) as r:
            return json.loads(r.read().decode())
    except Exception:
        # Some Python builds ship without a CA bundle; curl has one.
        return json.loads(subprocess.run(['curl', '-fsS', url],
                                         capture_output=True, check=True).stdout.decode())

o, st = load('case'), load('state')
N = len(o['buses'])
names = [b['name'] for b in o['buses']]
V = [complex(st['buses'][str(i + 1)]['Vr'], st['buses'][str(i + 1)]['Vi']) for i in range(N)]

# Y bus from the series admittance and half the line charging at each end.
Y = [[0j] * N for _ in range(N)]
br = []
for d in o['devices']:
    if d['class'] != 'Branch': continue
    a, b = d['ports']['bus1'] - 1, d['ports']['bus2'] - 1
    p = d['params']
    y = 1 / complex(p['R'], p['X']); bc = p['B']
    Y[a][a] += y + 1j * bc / 2; Y[b][b] += y + 1j * bc / 2
    Y[a][b] -= y; Y[b][a] -= y
    br.append(dict(a=a, b=b, r=p['R'], x=p['X'], bc=bc, rate=round(p['Smax'] * 100)))

# Complex injection at every bus, in MW / MVAr.
S = [V[i] * (sum(Y[i][k] * V[k] for k in range(N))).conjugate() * 100 for i in range(N)]

pl = [0.0] * N; isgen = [False] * N
qmin = [0.0] * N; qmax = [0.0] * N
pmax = [0.0] * N; rencap = [0.0] * N
for d in o['devices']:
    if d['class'] == 'Load':
        pl[d['ports']['bus'] - 1] += d['params']['P'] * 100
    if d['class'] == 'Generator':
        i = d['ports']['bus'] - 1; isgen[i] = True
        p = d['params']
        qmin[i] += p['Qmin'] * 100; qmax[i] += p['Qmax'] * 100
        # zero marginal cost means it is a renewable unit, not dispatchable
        (rencap if p['c1'] == 0 else pmax)[i] += p['Pmax'] * 100

# Generation is whatever the injection needs on top of load. Shunt is the
# reactive injection left over at a bus with no generator: Palm's capacitor.
pg = [S[i].real + pl[i] for i in range(N)]
qg = [S[i].imag for i in range(N)]
shunt = [0.0] * N
for i in range(N):
    if not isgen[i] and abs(S[i].imag) > 0.01:
        shunt[i] = S[i].imag / abs(V[i]) ** 2   # MVAr at 1.0 pu
        qg[i] = 0.0

# Bus types: the voltage-controlled set sits at exactly 1.0 pu in the solved
# state. Largest of them is the slack.
vm = [abs(v) for v in V]
pv = [i for i in range(N) if isgen[i] and abs(vm[i] - 1.0) < 1e-6]
slack = max(pv, key=lambda i: pg[i])
btype = ['PQ'] * N
for i in pv: btype[i] = 'PV'
btype[slack] = 'SL'

# Sending-end complex flow, series current plus half the line charging.
def flow(e):
    va, vb = V[e['a']], V[e['b']]
    return (va * ((va - vb) / complex(e['r'], e['x']) + va * 1j * e['bc'] / 2).conjugate()) * 100

out = dict(
    names=names, sha=SHA,
    load=[round(v, 2) for v in pl],
    pg=[round(v, 2) for v in pg],
    qg=[round(v, 3) for v in qg],
    shunt=[round(v, 3) for v in shunt],
    vm=[round(v, 6) for v in vm],
    ang=[round(cmath.phase(v) * 180 / cmath.pi, 3) for v in V],
    qmin=[round(v, 2) for v in qmin], qmax=[round(v, 2) for v in qmax],
    pmax=[round(v, 2) for v in pmax], rencap=[round(v, 2) for v in rencap],
    btype=btype, br=br,
    ac=[round(flow(e).real, 2) for e in br],
    acq=[round(flow(e).imag, 2) for e in br],
)
with open(os.path.join(os.path.dirname(__file__), 'case.json'), 'w') as f:
    json.dump(out, f)

print('buses %d  branches %d' % (N, len(br)))
print('slack %s   PV %s' % (names[slack], [names[i] for i in pv if i != slack]))
print('load %.1f MW  gen %.1f MW  losses %.2f MW (%.2f%%)'
      % (sum(pl), sum(pg), sum(pg) - sum(pl), 100 * (sum(pg) - sum(pl)) / sum(pl)))
print('shunts: %s' % {names[i]: round(shunt[i], 1) for i in range(N) if shunt[i]})
print('|V| %.4f to %.4f' % (min(vm), max(vm)))
