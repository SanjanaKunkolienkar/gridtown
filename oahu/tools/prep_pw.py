"""Build oahu/tools/case.json from a PowerWorld AUX export of the Hawaii case.

A drop-in alternative to prep.py, which reads ORNL GridKit's JSON instead. Both
write the same case.json, so mkdata.py, data.js and the engine are unchanged.

    python -I oahu/tools/prep_pw.py data/Hawaii_20261130/Hawaii_20261130.AUX

Pure stdlib. Export the AUX from PowerWorld with File > Save Case As >
PowerWorld Auxiliary File. The educational edition handles this case.

Why bother, when prep.py already works: the AUX states what GridKit's export
makes you infer. Bus type, the slack, the Palm shunt, each unit's in-service
status and every substation's real latitude and longitude are written down
rather than reconstructed. Two of those change the answer; see OPEN UNITS.

OPEN UNITS. Six generators are out of service in the case (Kalaeloa 3 and 6,
Kahe 1, 2, 4 and 6: 681.8 MW of plant). prep.py counts their capacity as
available headroom because GridKit's device list does not carry status. This
script does not. Dispatch is identical either way, so the power flow and the
cascade do not move, but dispatchable headroom drops from 870 MW to 188, and
Kalaeloa's from 340 MW to 75. Set KEEP_OPEN_UNITS = True to reproduce prep.py.

NOT IN THE AUX. FuelTypeCode and UnitTypeCode are "UN" for all 45 units, and
nothing else separates a wind or solar unit from a thermal one: every unit has
AVR yes, WindContMode none, GenX 1.0 and MVABase 1.1 times Pmax. GridKit
carried a cost curve and prep.py called zero marginal cost renewable. That
classification is carried over below as (bus number, unit id) pairs, and
checked against the capacities it has to reproduce. Fuel type for the six
thermal plants is likewise not here; it stays hand-written in mkdata.py.
"""
import os, sys, re, json, cmath

KEEP_OPEN_UNITS = False

# Wind and solar units, from GridKit's zero-marginal-cost test. Bus 23 Waipahu
# is the only site with both kinds, and its two renewable units are 9 and 10.
RENEWABLE_UNITS = {(23, '9'), (23, '10'), (26, '1'), (26, '2'), (27, '1'),
                   (27, '2'), (28, '1'), (28, '2'), (33, '1')}
# What those units must add up to, as a guard against the list going stale.
RENEWABLE_CAP = {23: 60.6, 26: 30.2, 27: 57.6, 28: 118.0, 33: 27.6}
HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_AUX = os.path.join(HERE, '..', '..', 'data', 'Hawaii_20261130',
                           'Hawaii_20261130.AUX')


# ---- AUX reader -----------------------------------------------------------
def _tokens(line):
    out, i, n = [], 0, len(line)
    while i < n:
        if line[i].isspace(): i += 1; continue
        if line[i] == '"':
            j = line.index('"', i + 1)
            out.append(line[i + 1:j]); i = j + 1
        else:
            j = i
            while j < n and not line[j].isspace(): j += 1
            out.append(line[i:j]); i = j
    return out


def read_aux(path):
    """{ObjectName: [ {field: value}, ... ]}. Repeated blocks concatenate."""
    txt = open(path, encoding='utf-8', errors='replace').read()
    blocks, n = {}, len(txt)
    for m in re.finditer(r'([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)\s*\{', txt, re.S):
        fields = [f.strip() for f in m.group(2).replace('\n', '').split(',') if f.strip()]
        j, depth = m.end(), 1
        while j < n and depth:
            depth += (txt[j] == '{') - (txt[j] == '}')
            j += 1
        body = re.sub(r'<SUBDATA.*?</SUBDATA>', '', txt[m.end():j - 1], flags=re.S)
        rows = []
        for line in body.splitlines():
            line = line.strip()
            if not line or line.startswith('//'): continue
            t = _tokens(line)
            if len(t) < len(fields) and rows and len(rows[-1]) < len(fields):
                rows[-1].extend(t)                      # wrapped row
            else:
                rows.append(t)
        blocks.setdefault(m.group(1), []).extend(
            dict(zip(fields, r)) for r in rows if len(r) >= len(fields))
    return blocks


# ---- case.json ------------------------------------------------------------
def build(path):
    b = read_aux(path)
    bus = sorted(b['Bus'], key=lambda r: int(r['Number']))
    N = len(bus)
    num = {int(r['Number']): i for i, r in enumerate(bus)}
    names = [r['Name'] for r in bus]
    vm = [float(r['Vpu']) for r in bus]
    ang = [float(r['Vangle']) for r in bus]
    V = [cmath.rect(vm[i], ang[i] * cmath.pi / 180) for i in range(N)]

    load = [0.0] * N
    for r in b['Load']:
        if r['Status'].strip() == 'Closed':
            load[num[int(r['BusNum'])]] += float(r['SMW'])

    pg = [0.0] * N; qg = [0.0] * N
    pmax = [0.0] * N; rencap = [0.0] * N
    qmin = [0.0] * N; qmax = [0.0] * N
    isgen = [False] * N
    for r in b['Gen']:
        live = r['Status'].strip() == 'Closed'
        if not (live or KEEP_OPEN_UNITS): continue
        i = num[int(r['BusNum'])]
        isgen[i] = isgen[i] or live
        if live:
            pg[i] += float(r['MWSetPoint']); qg[i] += float(r['MvarSetPoint'])
            qmin[i] += float(r['MvarMin']); qmax[i] += float(r['MvarMax'])
        ren = (int(r['BusNum']), r['ID']) in RENEWABLE_UNITS
        (rencap if ren else pmax)[i] += float(r['MWMax'])

    for n1, want in RENEWABLE_CAP.items():
        got = rencap[num[n1]]
        if abs(got - want) > 0.05:
            raise SystemExit('bus %d renewable capacity is %.1f MW, expected %.1f. '
                             'RENEWABLE_UNITS no longer matches the case.' % (n1, got, want))

    shunt = [0.0] * N
    for r in b['Shunt']:
        if r['Status'].strip() == 'Closed':
            shunt[num[int(r['BusNum'])]] += float(r['MvarNom'])

    btype = ['PQ'] * N
    for i in range(N):
        if isgen[i]: btype[i] = 'PV'
    slack = [i for i, r in enumerate(bus) if r['Slack'].strip() == 'YES']
    if len(slack) != 1: raise SystemExit('expected one slack bus, got %d' % len(slack))
    btype[slack[0]] = 'SL'

    # Two Branch blocks: lines carry R, X, B on the system base; transformers
    # carry Rxfbase, Xxfbase, Bxfbase on their own MVA base. Nominal kV on each
    # side matches the bus, so only the MVA ratio converts.
    br = []
    for r in b['Branch']:
        if r['Status'].strip() != 'Closed': continue
        a, z = num[int(r['BusNumFrom'])], num[int(r['BusNumTo'])]
        if 'R' in r:
            rr, xx, bb = float(r['R']), float(r['X']), float(r['B'])
        else:
            k = 100.0 / float(r['XFMVABase'])
            rr, xx = float(r['Rxfbase']) * k, float(r['Xxfbase']) * k
            bb = (float(r['Bxfbase']) + float(r['Bmagxfbase'])) / k
            tap, ph = float(r['Tapxfbase']), float(r['Phase'])
            if abs(tap - 1) > 1e-9 or abs(ph) > 1e-9:
                raise SystemExit('bus %s-%s: off-nominal tap %.4f or phase %.2f deg. '
                                 'The engine models neither.' % (r['BusNumFrom'], r['BusNumTo'], tap, ph))
        br.append(dict(a=a, b=z, r=rr, x=xx, bc=bb, rate=round(float(r['LimitMVAA'])),
                       ckt=r['Circuit']))

    # The AUX lists lines and transformers in two separate blocks. GridKit
    # orders every branch by its endpoint pair, and the lesson and the tests
    # address branches by index (line 55 is Pearl City to Waipahu circuit 1),
    # so reproduce that order. From and To keep the case's own direction,
    # which the sending-end flows below depend on.
    br.sort(key=lambda e: (min(e['a'], e['b']), max(e['a'], e['b']), e['ckt']))
    for e in br: del e['ckt']

    def flow(e):                       # sending end, series plus half charging
        va, vb = V[e['a']], V[e['b']]
        return va * ((va - vb) / complex(e['r'], e['x']) + va * 1j * e['bc'] / 2).conjugate() * 100

    out = dict(
        names=names, sha='powerworld:' + os.path.basename(path),
        load=[round(v, 2) for v in load],
        pg=[round(v, 2) for v in pg], qg=[round(v, 3) for v in qg],
        shunt=[round(v, 3) for v in shunt],
        vm=[round(v, 6) for v in vm], ang=[round(v, 3) for v in ang],
        qmin=[round(v, 2) for v in qmin], qmax=[round(v, 2) for v in qmax],
        pmax=[round(v, 2) for v in pmax], rencap=[round(v, 2) for v in rencap],
        btype=btype, br=br,
        ac=[round(flow(e).real, 2) for e in br],
        acq=[round(flow(e).imag, 2) for e in br],
    )

    sub = {int(r['Number']): (float(r['Longitude']), float(r['Latitude']))
           for r in b['Substation']}
    out['lonlat'] = [sub[int(r['SubNumber'])] for r in bus]
    out['subnum'] = [int(r['SubNumber']) for r in bus]
    return out, b


if __name__ == '__main__':
    path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_AUX
    out, b = build(path)
    with open(os.path.join(HERE, 'case.json'), 'w') as f: json.dump(out, f)
    N = len(out['names'])
    print('buses %d  branches %d  substations %d' % (N, len(out['br']), len(set(out['subnum']))))
    print('slack %s   PV %s' % (out['names'][out['btype'].index('SL')],
                                [out['names'][i] for i, t in enumerate(out['btype']) if t == 'PV']))
    print('load %.1f MW  gen %.1f MW  losses %.2f MW (%.2f%%)'
          % (sum(out['load']), sum(out['pg']), sum(out['pg']) - sum(out['load']),
             100 * (sum(out['pg']) - sum(out['load'])) / sum(out['load'])))
    print('dispatchable Pmax %.1f MW  renewable cap %.1f MW  headroom %.1f MW'
          % (sum(out['pmax']), sum(out['rencap']),
             sum(out['pmax']) + sum(out['rencap']) - sum(out['pg'])))
    print('shunts: %s' % {out['names'][i]: out['shunt'][i] for i in range(N) if out['shunt'][i]})
    print('|V| %.4f to %.4f' % (min(out['vm']), max(out['vm'])))
    print('open units skipped: %d' % sum(1 for r in b['Gen'] if r['Status'].strip() == 'Open'))
