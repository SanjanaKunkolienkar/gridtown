"""Write oahu/data-sc.js: the ACTIVSg500 South Carolina case in the
format oahu/data.js uses, so the same engine can be run on a second location.

    python -I oahu/tools/prep_sc_ac.py

Reads the same two files carolina/tools/prep_sc.py reads, and for the same
reason: neither one holds everything.

  data/ACTIVSg500/case_ACTIVSg500.m   the network, limits and fuel types
  data/ACTIVSg500/ACTIVSg500.aux      the substation names and coordinates

Nothing about the engine is Oahu-specific, so porting a location is a matter
of writing this file. What the Hawaii path does in prep_pw.py plus mkdata.py
is done here in one pass, because this case needs none of the editorial that
one does: the .m carries fuel type per unit and reactive limits per machine,
both of which the Hawaii AUX leaves out.

ONE DIFFERENCE FROM HAWAII. This case has reactive load, 1,334 MVAr of it,
and the Hawaii case has none. The bus record therefore carries a `qld` field,
which the Hawaii file leaves at zero. The engine subtracts it from the
scheduled reactive injection at a PQ bus and from the machine's own output at
a PV bus, so a generator at a bus with reactive load serves that load first.

NO RENDERER. This writes the model's data only. The isometric renderer needs a
height map laid out in its own world space, and the lesson is written about
Oahu, so neither is produced here. What this file supports is
oahu/tests/portable.js, which solves this case with oahu/engine.js and
compares the answer with the case's own solved state.
"""
import os, re, sys, json, math, cmath, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
DATA = os.path.join(ROOT, 'data', 'ACTIVSg500')
CASE = os.path.join(DATA, 'case_ACTIVSg500.m')
AUX = os.path.join(DATA, 'ACTIVSg500.aux')
OUT = os.path.join(HERE, '..', 'tests', 'data-sc.js')

SPREAD = 2.0            # km from a substation's centre to each of its buses
RENEWABLE = {'wind', 'solar'}


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# prep_sc.py runs its build on import only under __main__, so this is safe.
_ps = _load('prep_sc', os.path.join(ROOT, 'carolina', 'tools', 'prep_sc.py'))
read_m, read_aux = _ps.read_m, _ps.read_aux

# MATPOWER column indices, from the manual's Appendix B.
BUS_I, BUS_TYPE, PD, QD, GS, BS, _, VM, VA, BASE_KV = 0, 1, 2, 3, 4, 5, 6, 7, 8, 9
GEN_BUS, PG, QG, QMAX, QMIN, VG, MBASE, GEN_STATUS, PMAX, PMIN = range(10)
F_BUS, T_BUS, BR_R, BR_X, BR_B, RATE_A, _rb, _rc, TAP, SHIFT, BR_STATUS = range(11)


def build():
    mpc = read_m(CASE)
    aux = read_aux(AUX, {'Substation', 'Bus'})
    bus, gen, br = mpc['bus'], mpc['gen'], mpc['branch']
    fuels = mpc['genfuel']
    N = len(bus)
    num = {int(r[BUS_I]): i for i, r in enumerate(bus)}

    sub = {int(r['SubNum']): (r['SubName'], float(r['Longitude']), float(r['Latitude']))
           for r in aux['Substation']}
    busSub = {int(r['BusNum']): int(r['SubNum']) for r in aux['Bus']}
    missing = [n for n in num if n not in busSub]
    if missing:
        raise SystemExit('%d buses carry no substation in the AUX' % len(missing))

    # Project to kilometres east and north of a point west of the state, the
    # same way mkdata.py does for Oahu. The degree lengths are taken at the
    # middle of the case so that the map is not stretched at one end.
    lats = [sub[busSub[int(r[BUS_I])]][2] for r in bus]
    lons = [sub[busSub[int(r[BUS_I])]][1] for r in bus]
    lat0, lon0 = (min(lats) + max(lats)) / 2, min(lons)
    kmLat = 111.32
    kmLon = 111.32 * math.cos(math.radians(lat0))

    # Every bus of a substation shares one coordinate, so a transformer between
    # two voltage levels would draw as a dot. Spread them, highest voltage at
    # the centre's own position, as mkdata.py does.
    at = {}
    for i, r in enumerate(bus):
        at.setdefault(busSub[int(r[BUS_I])], []).append(i)
    pos = [None] * N
    for s, idx in at.items():
        idx.sort(key=lambda i: -bus[i][BASE_KV])
        _, lon, lat = sub[s]
        cx, cy = (lon - lon0) * kmLon, (lat - lat0) * kmLat
        for k, i in enumerate(idx):
            if len(idx) == 1:
                pos[i] = (cx, cy)
            else:
                a = 2 * math.pi * k / len(idx) + math.pi / 4
                pos[i] = (cx + SPREAD * math.cos(a), cy + SPREAD * math.sin(a))

    pg = [0.0] * N; qg = [0.0] * N; pmax = [0.0] * N
    rencap = [0.0] * N; ren = [0.0] * N
    qmin = [0.0] * N; qmax = [0.0] * N
    kinds = [''] * N
    for u, g in enumerate(gen):
        if g[GEN_STATUS] <= 0:
            continue
        i = num[int(g[GEN_BUS])]
        f = (fuels[u] if u < len(fuels) else '').strip().lower()
        pg[i] += g[PG]; qg[i] += g[QG]
        qmin[i] += g[QMIN]; qmax[i] += g[QMAX]
        if f in RENEWABLE:
            rencap[i] += g[PMAX]; ren[i] += g[PG]
            kinds[i] = kinds[i] or f
        else:
            pmax[i] += g[PMAX]

    # Fuel of the largest non-renewable unit at the bus, for the map's caption.
    big = {}
    for u, g in enumerate(gen):
        if g[GEN_STATUS] <= 0:
            continue
        f = (fuels[u] if u < len(fuels) else '').strip().lower()
        if f in RENEWABLE:
            continue
        i = num[int(g[GEN_BUS])]
        if g[PMAX] > big.get(i, (0, ''))[0]:
            big[i] = (g[PMAX], f)

    B = []
    for i, r in enumerate(bus):
        e, nn = pos[i]
        name = sub[busSub[int(r[BUS_I])]][0].title()
        B.append(dict(
            n=name, kv=round(r[BASE_KV], 1),
            e=round(e, 2), nn=round(nn, 2),
            load=round(r[PD], 1), qld=round(r[QD], 1),
            gen=round(pg[i] - ren[i], 1), pmax=round(pmax[i], 1),
            ren=round(ren[i], 1), renCap=round(rencap[i], 1),
            qg=round(qg[i], 1), sh=round(r[BS], 1),
            vs=round(r[VM], 4),
            qmin=round(qmin[i], 1), qmax=round(qmax[i], 1),
            bt={1: 0, 2: 1, 3: 2}[int(r[BUS_TYPE])],
            fuel=big.get(i, (0, ''))[1], rk=kinds[i]))

    off = [(int(r[TAP]) if False else r[TAP], r[SHIFT]) for r in br]
    bad = [k for k, (t, s) in enumerate(off) if (t not in (0.0, 1.0)) or abs(s) > 1e-9]
    if bad:
        raise SystemExit('%d branches carry an off-nominal tap or a phase '
                         'shift, which the engine does not model' % len(bad))

    # Order branches the way the Hawaii path does, by endpoint pair, so that a
    # branch index means the same thing however the source file is ordered.
    rows = []
    for r in br:
        if r[BR_STATUS] <= 0:
            continue
        rows.append(dict(a=num[int(r[F_BUS])], b=num[int(r[T_BUS])],
                         r=r[BR_R], x=r[BR_X], bc=r[BR_B], rate=round(r[RATE_A], 1)))
    rows.sort(key=lambda e: (min(e['a'], e['b']), max(e['a'], e['b']), e['x']))
    BR = [[e['a'], e['b'], round(e['r'], 6), round(e['x'], 6),
           round(e['bc'], 6), e['rate']] for e in rows]

    V = [cmath.rect(r[VM], math.radians(r[VA])) for r in bus]

    def flow(e):                 # sending end, series plus half the charging
        va, vb = V[e['a']], V[e['b']]
        return va * ((va - vb) / complex(e['r'], e['x'])
                     + va * 1j * e['bc'] / 2).conjugate() * 100

    REF = dict(vm=[round(r[VM], 6) for r in bus],
               ang=[round(r[VA], 4) for r in bus],
               p=[round(flow(e).real, 2) for e in rows],
               q=[round(flow(e).imag, 2) for e in rows])
    return B, BR, REF


if __name__ == '__main__':
    B, BR, REF = build()
    js = ('// Generated by oahu/tools/prep_sc_ac.py. Do not hand-edit.\n'
          '// Texas A&M ACTIVSg500 synthetic grid (South Carolina footprint),\n'
          '// CC BY 4.0. It represents no real utility.\n'
          'const BUSES = ' + json.dumps(B, separators=(',', ':')).replace('},{', '},\n  {') + ';\n'
          + 'const BR = ' + json.dumps(BR, separators=(',', ':')) + ';\n'
          + 'const REF = ' + json.dumps(REF, separators=(',', ':')) + ';\n')
    open(OUT, 'w').write(js)
    print('wrote %s, %d bytes' % (os.path.relpath(OUT, ROOT), len(js)))
    print('buses %d  branches %d  substations %d'
          % (len(B), len(BR), len(set(b['n'] for b in B))))
    print('load %.1f MW, %.1f MVAr   gen %.1f MW (dispatchable %.1f + renewable %.1f)'
          % (sum(b['load'] for b in B), sum(b['qld'] for b in B),
             sum(b['gen'] + b['ren'] for b in B),
             sum(b['gen'] for b in B), sum(b['ren'] for b in B)))
    print('dispatchable Pmax %.1f MW  headroom %.1f MW'
          % (sum(b['pmax'] for b in B),
             sum(b['pmax'] for b in B) - sum(b['gen'] for b in B)))
    print('bus types: %d PQ, %d PV, slack %s'
          % (sum(1 for b in B if b['bt'] == 0), sum(1 for b in B if b['bt'] == 1),
             next(b['n'] for b in B if b['bt'] == 2)))
    kv = {}
    for b in B:
        kv[b['kv']] = kv.get(b['kv'], 0) + 1
    print('kV levels %s' % kv)
