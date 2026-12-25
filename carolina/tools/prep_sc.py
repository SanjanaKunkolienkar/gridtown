"""Build carolina/data.js from the Texas A&M ACTIVSg500 synthetic grid.

    python -I carolina/tools/prep_sc.py

Reads two files, because neither one holds everything:

  data/ACTIVSg500/case_ACTIVSg500.m   the network, costs and fuel types
  data/ACTIVSg500/ACTIVSg500.aux      the substation latitudes and longitudes

Texas A&M's own file-format page says coordinates live only in the PowerWorld
files, and that is right: the MATPOWER .m carries mpc.bus_name but no position.
The AUX carries both, so the join is on bus number. The .m in data/ is the same
data as the copy MATPOWER ships; only the citation in its header differs.

Pure stdlib. The case is CC BY 4.0, so the derived data.js may be redistributed
with attribution; see the LICENCE note written into the file.

WHAT IS DROPPED. This page is a DC model of an energy market, so resistance,
line charging, shunts, reactive power, voltage limits and transformer taps are
all read and discarded. Branch reactance and MVA rating are what survive. The
case has no off-nominal taps and no phase shifters, so nothing is lost there
that a DC model could have used.
"""
import os, re, json, math, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
DATA = os.path.join(ROOT, 'data', 'ACTIVSg500')
CASE = os.path.join(DATA, 'case_ACTIVSg500.m')
AUX  = os.path.join(DATA, 'ACTIVSg500.aux')
OUT  = os.path.join(HERE, '..', 'data.js')

SPREAD = 2.0        # km: how far a substation's buses sit from its centre


# ---- MATPOWER .m reader ---------------------------------------------------
def read_m(path):
    txt = open(path, encoding='utf-8', errors='replace').read()
    out = {}
    for name in ('bus', 'gen', 'branch', 'gencost'):
        m = re.search(r'mpc\.%s\s*=\s*\[(.*?)\];' % name, txt, re.S)
        rows = []
        for line in m.group(1).splitlines():
            line = re.sub(r'%.*$', '', line).strip().rstrip(';').strip()
            if line:
                rows.append([float(v) for v in re.split(r'[\s,]+', line)])
        out[name] = rows
    for name in ('bus_name', 'genfuel', 'gentype'):
        m = re.search(r'mpc\.%s\s*=\s*\{(.*?)\};' % name, txt, re.S)
        out[name] = re.findall(r"'([^']*)'", m.group(1)) if m else []
    m = re.search(r'mpc\.baseMVA\s*=\s*([\d.]+)', txt)
    out['baseMVA'] = float(m.group(1)) if m else 100.0
    return out


# ---- PowerWorld AUX reader (the blocks we need) ---------------------------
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


def read_aux(path, want):
    txt = open(path, encoding='latin-1').read()
    blocks, n = {}, len(txt)
    for m in re.finditer(r'DATA\s*\(\s*(\w+)\s*,\s*\[(.*?)\]\s*\)\s*\{', txt, re.S):
        name = m.group(1)
        if name not in want: continue
        fields = [f.strip() for f in m.group(2).replace('\n', ' ').split(',') if f.strip()]
        j, depth = m.end(), 1
        while j < n and depth:
            depth += (txt[j] == '{') - (txt[j] == '}')
            j += 1
        rows = []
        for line in txt[m.end():j - 1].splitlines():
            s = line.strip()
            if not s or s.startswith('//'): continue
            t = _tokens(line)
            if rows and len(rows[-1]) < len(fields) and len(t) < len(fields):
                rows[-1].extend(t)
            else:
                rows.append(t)
        blocks.setdefault(name, []).extend(
            dict(zip(fields, r)) for r in rows if len(r) >= len(fields))
    return blocks


# ---- cost curves ----------------------------------------------------------
NPTS = 5        # points per curve, the same conversion MATPOWER's poly2pwl does

def pwl_points(pmin, pmax, npts):
    """MATPOWER poly2pwl's breakpoints, so the engine and the reference agree."""
    if pmin > 0:
        step = (pmax - pmin) / (npts - 2)
        return [0.0] + [pmin + step * i for i in range(npts - 1)]
    if pmax < 0:
        step = (pmax - pmin) / (npts - 2)
        return [pmin + step * i for i in range(npts - 1)] + [0.0]
    step = (pmax - pmin) / (npts - 1)
    return [pmin + step * i for i in range(npts)]


# ---- build ----------------------------------------------------------------
def build():
    mpc = read_m(CASE)
    aux = read_aux(AUX, {'Substation', 'Bus'})
    bus, gen, br, gc = mpc['bus'], mpc['gen'], mpc['branch'], mpc['gencost']
    N = len(bus)
    idx = {int(b[0]): i for i, b in enumerate(bus)}

    # substation centre per bus
    sub = {int(r['SubNum']): (r['SubName'], float(r['Latitude']), float(r['Longitude']))
           for r in aux['Substation']}
    busSub = {int(r['BusNum']): int(r['SubNum']) for r in aux['Bus']}
    missing = [b[0] for b in bus if int(b[0]) not in busSub]
    if missing:
        sys.exit('no substation for %d buses, first few: %s' % (len(missing), missing[:5]))

    lats = [sub[s][1] for s in busSub.values()]
    lons = [sub[s][2] for s in busSub.values()]
    lat0 = (min(lats) + max(lats)) / 2
    lon0 = (min(lons) + max(lons)) / 2
    kmLat = 110.9
    kmLon = 111.32 * math.cos(math.radians(lat0))

    # one entry per substation, in first-appearance order
    order, sidx = [], {}
    for b in bus:
        s = busSub[int(b[0])]
        if s not in sidx:
            sidx[s] = len(order); order.append(s)
    SUBS = []
    for s in order:
        nm, la, lo = sub[s]
        SUBS.append(dict(n=nm.title(), x=round((lo - lon0) * kmLon, 2),
                         y=round((la - lat0) * kmLat, 2)))

    # spread each substation's buses around its centre, highest voltage first
    at = {}
    for i, b in enumerate(bus): at.setdefault(sidx[busSub[int(b[0])]], []).append(i)
    pos = [None] * N
    for s, members in at.items():
        members.sort(key=lambda i: -bus[i][9])
        cx, cy = SUBS[s]['x'], SUBS[s]['y']
        for k, i in enumerate(members):
            if len(members) == 1:
                pos[i] = (cx, cy)
            else:
                a = 2 * math.pi * k / len(members) + math.pi / 4
                pos[i] = (cx + SPREAD * math.cos(a), cy + SPREAD * math.sin(a))

    BUSES = []
    for i, b in enumerate(bus):
        x, y = pos[i]
        BUSES.append(dict(n=mpc['bus_name'][i].title(), kv=round(b[9], 1),
                          sub=sidx[busSub[int(b[0])]],
                          x=round(x, 2), y=round(y, 2),
                          load=round(b[2], 2), ref=int(b[1]) == 3))

    # branches: DC needs reactance and rating, nothing else
    BR = []
    for e in br:
        if e[10] <= 0: continue                       # out of service
        BR.append([idx[int(e[0])], idx[int(e[1])], round(e[3], 6),
                   round(e[5], 1), 1 if e[8] != 0 else 0])

    GENS = []
    for k, g in enumerate(gen):
        if g[7] <= 0: continue                        # out of service
        pmax, pmin = g[8], g[9]
        c2, c1, c0 = gc[k][4], gc[k][5], gc[k][6]
        xx = pwl_points(pmin, pmax, NPTS)
        tot = lambda x: c2 * x * x + c1 * x + c0
        blk, i0 = [], xx.index(pmin)
        for a, b in zip(xx[i0:], xx[i0 + 1:]):        # segments above Pmin only
            if b - a <= 1e-9: continue
            slope = (tot(b) - tot(a)) / (b - a)
            if blk and abs(slope - blk[-1][1]) < 1e-9:
                blk[-1][0] = round(blk[-1][0] + (b - a), 4)
            else:
                blk.append([round(b - a, 4), round(slope, 6)])
        # rounding must not quietly cost the unit a fraction of a megawatt
        if blk:
            blk[-1][0] = round(blk[-1][0] + (pmax - pmin) - sum(w for w, _ in blk), 6)
        GENS.append(dict(bus=idx[int(g[0])], fuel=mpc['genfuel'][k],
                         type=mpc['gentype'][k],
                         pmax=round(pmax, 2), pmin=round(pmin, 2),
                         run=round(tot(pmin), 2),   # $/h to sit at Pmin
                         blk=blk))

    js = []
    js.append('// Generated by carolina/tools/prep_sc.py. Do not hand-edit.\n')
    js.append('// Network: ACTIVSg500, a synthetic 500-bus grid on the footprint of South\n'
              '// Carolina, from Texas A&M. It represents no real utility. Licensed\n'
              '// CC BY 4.0; cite Birchfield et al., IEEE Trans. Power Systems 32(4), 2017,\n'
              '// and Xu et al., HICSS 2017 for the generator cost models.\n')
    # One object, not four globals: the page carries three networks and they
    # cannot each claim the names SUBS, BUSES, BR and GENS.
    js.append('const NET_SC = {\n')
    js.append("  name: 'South Carolina', real: true,\n")
    # Where the kilometres came from. The terrain builder needs exactly this
    # projection or its heightfield lands beside the network rather than under
    # it, and recomputing it there from the same file is one more place for the
    # two to drift apart.
    js.append('  geo: ' + json.dumps({'lat0': round(lat0, 6), 'lon0': round(lon0, 6),
                                      'kmLat': kmLat, 'kmLon': round(kmLon, 4)},
                                     separators=(',', ':')) + ',\n')
    js.append('  subs: ' + json.dumps(SUBS, separators=(',', ':')).replace('},{', '},\n  {') + ',\n')
    js.append('  buses: ' + json.dumps(BUSES, separators=(',', ':')).replace('},{', '},\n  {') + ',\n')
    js.append('  br: ' + json.dumps(BR, separators=(',', ':')) + ',\n')
    js.append('  gens: ' + json.dumps(GENS, separators=(',', ':')).replace('},{', '},\n  {') + '\n')
    js.append('};\n')
    out = ''.join(js)
    open(OUT, 'w', newline='\n').write(out)

    load = sum(b['load'] for b in BUSES)
    cap = sum(g['pmax'] for g in GENS)
    print('wrote data.js, %d bytes' % len(out))
    print('%d buses at %d substations, %d branches (%d transformers), %d units'
          % (len(BUSES), len(SUBS), len(BR), sum(e[4] for e in BR), len(GENS)))
    print('load %.0f MW, capacity %.0f MW' % (load, cap))
    byf = {}
    for g in GENS:
        f = byf.setdefault(g['fuel'], [0, 0.0, []])
        f[0] += 1; f[1] += g['pmax']
        f[2].extend(b[1] for b in g['blk'])
    for f in sorted(byf):
        n, mw, cs = byf[f]
        print('  %-8s %2d units %7.0f MW  marginal $%.2f-$%.2f' % (f, n, mw, min(cs), max(cs)))
    nb = sum(len(g['blk']) for g in GENS)
    print('cost blocks: %d over %d units (%d units have a curve)'
          % (nb, len(GENS), sum(1 for g in GENS if len(g['blk']) > 1)))
    print('fleet floor (sum Pmin) %.0f MW = %.2f x load'
          % (sum(g['pmin'] for g in GENS), sum(g['pmin'] for g in GENS) / load))
    xs = [s['x'] for s in SUBS]; ys = [s['y'] for s in SUBS]
    print('extent %.0f x %.0f km' % (max(xs) - min(xs), max(ys) - min(ys)))
    print('reference bus: %s' % next(b['n'] for b in BUSES if b['ref']))


if __name__ == '__main__':
    build()
