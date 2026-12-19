"""Write oahu/terrain.js: a heightfield of Oahu from open elevation tiles.

Pure stdlib. Elevation comes from the AWS Terrain Tiles "terrarium" set, which
needs no key and encodes metres as r*256 + g + b/256 - 32768. The grid is laid
out in the renderer's own world space (ui.js toT), so a row of the grid is a row
on screen and the terrain can be painted back to front without sorting.

The page cannot fetch anything at run time, so the grid ships inside it: one
byte a cell, 0 for sea, otherwise (height / STEP) + 1.
"""
import os, io, json, math, zlib, base64, struct, subprocess, urllib.request

Z = 11                      # ~71 m a pixel at this latitude
BBOX = (-158.32, 21.22, -157.60, 21.75)
CELLS = 32000               # about 43 KB once base64'd
STEP = 5                    # metres a level
RIDGE = .45                 # how far a cell leans from its mean toward its tallest pixel
URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png'
HERE = os.path.dirname(__file__)
CACHE = os.path.join(HERE, '.tiles')
TS, N = 256, 2 ** Z

def fetch(tx, ty):
    os.makedirs(CACHE, exist_ok=True)
    f = os.path.join(CACHE, '%d_%d_%d.png' % (Z, tx, ty))
    if not os.path.exists(f):
        url = URL % (Z, tx, ty)
        try:
            with urllib.request.urlopen(url, timeout=60) as r: data = r.read()
        except Exception:
            data = subprocess.run(['curl', '-fsS', url], capture_output=True, check=True).stdout
        open(f, 'wb').write(data)
    return open(f, 'rb').read()

def png_rgb(data):
    """Decode a non-interlaced 8-bit RGB PNG. Enough for these tiles."""
    assert data[:8] == b'\x89PNG\r\n\x1a\n', 'not a PNG'
    i, idat, w = 8, [], None
    while i < len(data):
        ln = struct.unpack('>I', data[i:i + 4])[0]
        typ = data[i + 4:i + 8]
        body = data[i + 8:i + 8 + ln]
        if typ == b'IHDR':
            w, h, bd, ct, _, _, il = struct.unpack('>IIBBBBB', body[:13])
            assert (bd, ct, il) == (8, 2, 0), 'unexpected PNG format %s' % ((bd, ct, il),)
        elif typ == b'IDAT': idat.append(body)
        elif typ == b'IEND': break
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
            for x in range(bpp, stride): line[x] = (line[x] + line[x - bpp]) & 255
        elif ft == 2:
            for x in range(stride): line[x] = (line[x] + prev[x]) & 255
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

# ---- assemble the elevation raster ----
lon2px = lambda l: (l + 180) / 360 * N * TS
lat2py = lambda l: (1 - math.asinh(math.tan(math.radians(l))) / math.pi) / 2 * N * TS
px2lon = lambda p: p / (N * TS) * 360 - 180
py2lat = lambda p: math.degrees(math.atan(math.sinh((1 - 2 * p / (N * TS)) * math.pi)))

tx0, tx1 = int(lon2px(BBOX[0]) // TS), int(lon2px(BBOX[2]) // TS)
ty0, ty1 = int(lat2py(BBOX[3]) // TS), int(lat2py(BBOX[1]) // TS)
W, H = (tx1 - tx0 + 1) * TS, (ty1 - ty0 + 1) * TS
print('tiles x %d..%d y %d..%d  -> raster %dx%d' % (tx0, tx1, ty0, ty1, W, H))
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

def sample(lon, lat):
    """Bilinear elevation, in metres. Outside the raster is sea."""
    u = lon2px(lon) - tx0 * TS
    v = lat2py(lat) - ty0 * TS
    i, j = int(math.floor(u)), int(math.floor(v))
    if i < 0 or j < 0 or i >= W - 1 or j >= H - 1: return -1.0
    fu, fv = u - i, v - j
    a, b = el[j * W + i], el[j * W + i + 1]
    c, d = el[(j + 1) * W + i], el[(j + 1) * W + i + 1]
    return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv

# ---- the renderer's world space: ui.js toT(e, n) = ((e-n)/2, -(e+n)/2) ----
toT = lambda e, n: ((e - n) / 2, (-e - n) / 2)
ll2w = lambda lon, lat: toT((lon + 157.97) * 103.6, (lat - 21.47) * 110.9)
def w2ll(x, y):
    e, n = x - y, -(x + y)
    return e / 103.6 - 157.97, n / 110.9 + 21.47

# land bounding box in world space, from the raster itself
xs, ys = [], []
for j in range(0, H, 4):
    lat = py2lat(ty0 * TS + j)
    for i in range(0, W, 4):
        if el[j * W + i] > 0:
            x, y = ll2w(px2lon(tx0 * TS + i), lat)
            xs.append(x); ys.append(y)
pad = 1.2
X0, X1 = min(xs) - pad, max(xs) + pad
Y0, Y1 = min(ys) - pad, max(ys) + pad
span_x, span_y = X1 - X0, Y1 - Y0
# square cells, about CELLS of them
cell = math.sqrt(span_x * span_y / CELLS)
NX, NY = int(round(span_x / cell)), int(round(span_y / cell))
DX, DY = span_x / (NX - 1), span_y / (NY - 1)
print('world bbox x %.2f..%.2f  y %.2f..%.2f' % (X0, X1, Y0, Y1))
print('grid %d x %d = %d cells, %.3f x %.3f world units (%.0f m)'
      % (NX, NY, NX * NY, DX, DY, DX * 2 ** .5 * 1000))

def cell(x, y):
    """Area average over the cell around a node, so narrow inlets survive.

    Taking a single bilinear sample averages Pearl Harbour's lochs against the
    land around them until the harbour fills in. Counting wet pixels instead
    keeps anything that is mostly water wet."""
    hi = 0.0
    us, vs = [], []
    for dx, dy in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)):
        lon, lat = w2ll(x + dx * DX, y + dy * DY)
        us.append(lon2px(lon) - tx0 * TS); vs.append(lat2py(lat) - ty0 * TS)
    i0, i1 = max(0, int(min(us))), min(W - 1, int(max(us)) + 1)
    j0, j1 = max(0, int(min(vs))), min(H - 1, int(max(vs)) + 1)
    if i0 > i1 or j0 > j1: return True, 0.0
    tot = dry = 0
    acc = 0.0
    for j in range(j0, j1 + 1):
        row = j * W
        for i in range(i0, i1 + 1):
            h = el[row + i]
            tot += 1
            if h > 0:
                dry += 1; acc += h
                if h > hi: hi = h
    if not tot: return True, 0.0
    if not dry: return True, 0.0
    mean = acc / dry
    # A cell is 330 m across and a ridge crest is narrower than that, so a plain
    # mean planes the Koolau and Waianae crests off: Kaala came out 45 m short.
    # Leaning part way toward the tallest pixel in the cell puts the ridge lines
    # back. On flat ground the two are the same, so nothing else moves.
    return dry * 2 <= tot, mean + RIDGE * (hi - mean)

buf = bytearray(NX * NY)
hi = 0
for j in range(NY):
    for i in range(NX):
        wet, h = cell(X0 + i * DX, Y0 + j * DY)
        if not wet:
            buf[j * NX + i] = min(255, int(round(h / STEP)) + 1)
            hi = max(hi, h)
# Pearl Harbour has to be put in by hand. The elevation tiles carry real
# bathymetry for open ocean, but inland and sheltered water is flattened to a
# small positive height: the harbour reads as 0 to 10 m, no lower than the plain
# around it, so no threshold can separate them. These points trace its lochs.
HARBOUR = [(-158.030, 21.345), (-158.020, 21.368), (-158.000, 21.378),
           (-157.988, 21.366), (-157.976, 21.380), (-157.960, 21.383),
           (-157.944, 21.374), (-157.934, 21.358), (-157.946, 21.344),
           (-157.966, 21.337), (-157.974, 21.323), (-157.988, 21.325),
           (-157.990, 21.340), (-158.012, 21.337)]

def inside(lon, lat, poly):
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c

cut = 0
for j in range(NY):
    for i in range(NX):
        if not buf[j * NX + i]: continue
        lon, lat = w2ll(X0 + i * DX, Y0 + j * DY)
        if inside(lon, lat, HARBOUR): buf[j * NX + i] = 0; cut += 1
print('carved Pearl Harbour: %d cells' % cut)

print('max sampled elevation %.0f m, land cells %d of %d'
      % (hi, sum(1 for v in buf if v), NX * NY))

js = ('const TERRAIN = ' + json.dumps({
    'nx': NX, 'ny': NY, 'x0': round(X0, 4), 'y0': round(Y0, 4),
    'dx': round(DX, 6), 'dy': round(DY, 6), 'step': STEP,
    'd': base64.b64encode(bytes(buf)).decode(),
}, separators=(',', ':')) + ';\n')
open(os.path.join(HERE, '..', 'terrain.js'), 'w').write(js)
print('wrote terrain.js, %d bytes' % len(js))
