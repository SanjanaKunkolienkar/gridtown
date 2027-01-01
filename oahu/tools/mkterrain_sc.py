"""Write oahu/terrain-sc.js: South Carolina, laid out in the isometric
renderer's own world space, so the Oahu renderer can draw the 500-bus case.

    python -I oahu/tools/mkterrain_sc.py

This is mkterrain.py for a second location. The differences, and all of them
are data:

  * zoom 9 rather than 11. The footprint is 320 km across instead of 50, and
    253 m a source pixel is ample at a 2.4 km grid cell.
  * the projection matches prep_sc_ac.py exactly, so the heightfield and the
    bus coordinates cannot drift apart.
  * `exag` travels in the file. Oahu takes the renderer's default of 2.4; the
    Piedmont rises about 1,000 m over 300 km, which at 2.4 is a flat green
    sheet, so this file asks for 6.
  * no harbour is carved. Pearl Harbour needs that because the tiles flatten
    sheltered water; nothing on this footprint does.

Tiles come from the cache carolina/tools/.tiles already holds, because
carolina/tools/mkterrain.py fetches the same 36 zoom-9 tiles for the same
case. Delete that cache to refetch. Pure stdlib, as the other two are.
"""
import os, math, json, zlib, base64, struct, subprocess, urllib.request

Z = 9                       # about 253 m a pixel at this latitude
PAD = 20                    # world units of context beyond the case's substations
CELLS = 32000               # about 43 KB once base64'd
STEP = 8                    # metres a level: the padding reaches 1,800 m
RIDGE = .35                 # how far a cell leans from its mean toward its tallest pixel
EXAG = 6                    # written into the file; the renderer reads it
URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png'

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
AUX = os.path.join(ROOT, 'data', 'ACTIVSg500', 'ACTIVSg500.aux')
CACHE = os.path.join(ROOT, 'carolina', 'tools', '.tiles')
OUT = os.path.join(HERE, '..', 'tests', 'terrain-sc.js')
TS, N = 256, 2 ** Z


def fetch(tx, ty):
    os.makedirs(CACHE, exist_ok=True)
    f = os.path.join(CACHE, '%d_%d_%d.png' % (Z, tx, ty))
    if not os.path.exists(f):
        url = URL % (Z, tx, ty)
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                data = r.read()
        except Exception:
            data = subprocess.run(['curl', '-fsS', url],
                                  capture_output=True, check=True).stdout
        open(f, 'wb').write(data)
    return open(f, 'rb').read()


def png_rgb(data):
    """Decode a non-interlaced 8-bit RGB PNG. Enough for these tiles.

    The same decoder mkterrain.py carries. It is duplicated instead of
    imported because that file builds Oahu at import time."""
    assert data[:8] == b'\x89PNG\r\n\x1a\n', 'not a PNG'
    i, idat, w = 8, [], None
    while i < len(data):
        ln = struct.unpack('>I', data[i:i + 4])[0]
        typ = data[i + 4:i + 8]
        body = data[i + 8:i + 8 + ln]
        if typ == b'IHDR':
            w, h, bd, ct, _, _, il = struct.unpack('>IIBBBBB', body[:13])
            assert (bd, ct, il) == (8, 2, 0), 'unexpected PNG format'
        elif typ == b'IDAT':
            idat.append(body)
        elif typ == b'IEND':
            break
        i += 12 + ln
    raw = zlib.decompress(b''.join(idat))
    bpp, stride = 3, w * 3
    out = bytearray(stride * h)
    prev = bytearray(stride)
    pos = 0
    for y in range(h):
        ft = raw[pos]; pos += 1
        line = bytearray(raw[pos:pos + stride]); pos += stride
        if ft == 1:
            for x in range(bpp, stride):
                line[x] = (line[x] + line[x - bpp]) & 255
        elif ft == 2:
            for x in range(stride):
                line[x] = (line[x] + prev[x]) & 255
        elif ft == 3:
            for x in range(stride):
                a = line[x - bpp] if x >= bpp else 0
                line[x] = (line[x] + ((a + prev[x]) >> 1)) & 255
        elif ft == 4:
            for x in range(stride):
                a = line[x - bpp] if x >= bpp else 0
                b = prev[x]; c = prev[x - bpp] if x >= bpp else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[x] = (line[x] + pr) & 255
        elif ft != 0:
            raise ValueError('filter %d' % ft)
        out[y * stride:(y + 1) * stride] = line
        prev = line
    return w, h, out


# ---- the case's own extent, and the projection prep_sc_ac.py uses ----------
def read_subs():
    import re
    txt = open(AUX, encoding='latin-1').read()
    m = re.search(r'DATA\s*\(\s*Substation\s*,\s*\[(.*?)\]\s*\)\s*\{(.*?)\n\}',
                  txt, re.S)
    fields = [f.strip() for f in m.group(1).replace('\n', ' ').split(',') if f.strip()]
    la, lo = fields.index('Latitude'), fields.index('Longitude')
    out = []
    for line in m.group(2).splitlines():
        t, i, n = [], 0, len(line)
        while i < n:
            if line[i].isspace(): i += 1; continue
            if line[i] == '"':
                j = line.index('"', i + 1); t.append(line[i + 1:j]); i = j + 1
            else:
                j = i
                while j < n and not line[j].isspace(): j += 1
                t.append(line[i:j]); i = j
        if len(t) > max(la, lo):
            out.append((float(t[lo]), float(t[la])))
    return out


subs = read_subs()
lats = [p[1] for p in subs]
lons = [p[0] for p in subs]
LAT0, LON0 = (min(lats) + max(lats)) / 2, min(lons)
KMLAT = 111.32
KMLON = 111.32 * math.cos(math.radians(LAT0))
print('%d substations, lat %.3f..%.3f lon %.3f..%.3f'
      % (len(subs), min(lats), max(lats), min(lons), max(lons)))

# ---- the renderer's world space: ui.js toT(e, n) = ((e-n)/2, -(e+n)/2) ----
# The grid has to be axis-aligned in world space, because a grid row is a
# screen row and that is what lets terrain() paint back to front without
# sorting. World space is the lat/lon frame turned 45 degrees, so a square in
# world space is a diamond in lat/lon and the raster has to cover its corners.
# Oahu never hits this: everything outside its land is sea, and sea is what it
# should draw. Here the land runs past the case in every direction.
toT = lambda e, n: ((e - n) / 2, (-e - n) / 2)
ll2w = lambda lon, lat: toT((lon - LON0) * KMLON, (lat - LAT0) * KMLAT)


def w2ll(x, y):
    e, n = x - y, -(x + y)
    return e / KMLON + LON0, n / KMLAT + LAT0


wp = [ll2w(lo, la) for lo, la in subs]
X0, X1 = min(p[0] for p in wp) - PAD, max(p[0] for p in wp) + PAD
Y0, Y1 = min(p[1] for p in wp) - PAD, max(p[1] for p in wp) + PAD
corners = [w2ll(x, y) for x in (X0, X1) for y in (Y0, Y1)]
BBOX = (min(c[0] for c in corners), min(c[1] for c in corners),
        max(c[0] for c in corners), max(c[1] for c in corners))
print('world bbox x %.2f..%.2f y %.2f..%.2f' % (X0, X1, Y0, Y1))
print('raster bbox %.3f %.3f %.3f %.3f' % BBOX)

lon2px = lambda l: (l + 180) / 360 * N * TS
lat2py = lambda l: (1 - math.asinh(math.tan(math.radians(l))) / math.pi) / 2 * N * TS
px2lon = lambda p: p / (N * TS) * 360 - 180
py2lat = lambda p: math.degrees(math.atan(math.sinh((1 - 2 * p / (N * TS)) * math.pi)))

tx0, tx1 = int(lon2px(BBOX[0]) // TS), int(lon2px(BBOX[2]) // TS)
ty0, ty1 = int(lat2py(BBOX[3]) // TS), int(lat2py(BBOX[1]) // TS)
W, H = (tx1 - tx0 + 1) * TS, (ty1 - ty0 + 1) * TS
print('tiles x %d..%d y %d..%d -> raster %dx%d' % (tx0, tx1, ty0, ty1, W, H))
el = [0.0] * (W * H)
for ty in range(ty0, ty1 + 1):
    for tx in range(tx0, tx1 + 1):
        w, h, px = png_rgb(fetch(tx, ty))
        ox, oy = (tx - tx0) * TS, (ty - ty0) * TS
        for j in range(TS):
            row = (oy + j) * W + ox
            base = j * TS * 3
            for i in range(TS):
                k = base + i * 3
                el[row + i] = px[k] * 256 + px[k + 1] + px[k + 2] / 256 - 32768

span_x, span_y = X1 - X0, Y1 - Y0
cell_w = math.sqrt(span_x * span_y / CELLS)
NX, NY = int(round(span_x / cell_w)), int(round(span_y / cell_w))
DX, DY = span_x / (NX - 1), span_y / (NY - 1)
print('grid %d x %d = %d cells, %.0f m a cell'
      % (NX, NY, NX * NY, DX * 2 ** .5 * 1000))


def cell(x, y):
    """Area average over the cell around a node. Wet if most of it is wet."""
    us, vs = [], []
    for dx, dy in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)):
        lon, lat = w2ll(x + dx * DX, y + dy * DY)
        us.append(lon2px(lon) - tx0 * TS); vs.append(lat2py(lat) - ty0 * TS)
    i0, i1 = max(0, int(min(us))), min(W - 1, int(max(us)) + 1)
    j0, j1 = max(0, int(min(vs))), min(H - 1, int(max(vs)) + 1)
    if i0 > i1 or j0 > j1: return True, 0.0
    tot = dry = 0
    acc = hi = 0.0
    for j in range(j0, j1 + 1):
        row = j * W
        for i in range(i0, i1 + 1):
            h = el[row + i]
            tot += 1
            if h > 0:
                dry += 1; acc += h
                if h > hi: hi = h
    if not dry: return True, 0.0
    mean = acc / dry
    return dry * 2 <= tot, mean + RIDGE * (hi - mean)


buf = bytearray(NX * NY)
hi = 0.0
for j in range(NY):
    for i in range(NX):
        wet, h = cell(X0 + i * DX, Y0 + j * DY)
        if not wet:
            buf[j * NX + i] = min(255, int(round(h / STEP)) + 1)
            hi = max(hi, h)
print('max sampled elevation %.0f m, land cells %d of %d'
      % (hi, sum(1 for v in buf if v), NX * NY))

js = ('// Generated by oahu/tools/mkterrain_sc.py. Do not hand-edit.\n'
      '// Elevation: AWS Terrain Tiles (Mapzen), zoom 9.\n'
      'const TERRAIN = ' + json.dumps({
          'nx': NX, 'ny': NY, 'x0': round(X0, 4), 'y0': round(Y0, 4),
          'dx': round(DX, 6), 'dy': round(DY, 6), 'step': STEP, 'exag': EXAG,
          'd': base64.b64encode(bytes(buf)).decode(),
      }, separators=(',', ':')) + ';\n')
open(OUT, 'w').write(js)
print('wrote %s, %d bytes' % (os.path.relpath(OUT, ROOT), len(js)))
