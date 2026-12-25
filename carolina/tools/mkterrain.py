"""Write carolina/terrain.js: a heightfield of upstate South Carolina.

Pure stdlib, and the same open data Oahu's terrain comes from: the AWS Terrain
Tiles "terrarium" set, which needs no key and encodes metres as
r*256 + g + b/256 - 32768.

The grid is laid out in the page's own kilometres, the projection `prep_sc.py`
writes into `NET_SC.geo`, so the heightfield and the network are in one
coordinate system by construction rather than by agreement. The page cannot
fetch anything at run time, so the grid ships inside it: one byte a cell, 0 for
no data, otherwise metres / STEP + 1.

Run: python -I carolina/tools/mkterrain.py
"""
import os, io, json, math, re, zlib, base64, struct, subprocess, urllib.request

Z = 9                       # about 253 m a pixel at this latitude
PAD = 0.40                  # degrees of context beyond the case's substations
CELLS = 24000               # about 32 KB once base64'd
STEP = 8                    # metres a level: the padding reaches the Smokies at 1840 m
RIDGE = .35                 # how far a cell leans from its mean toward its tallest pixel
URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png'
HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, '.tiles')
DATA = os.path.join(HERE, '..', 'data.js')
OUT = os.path.join(HERE, '..', 'terrain.js')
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


# ---- where the page puts its kilometres ----------------------------------
txt = io.open(DATA, encoding='utf-8').read()
geo = json.loads(re.search(r'geo:\s*(\{.*?\})', txt).group(1))
LAT0, LON0 = geo['lat0'], geo['lon0']
KMLAT, KMLON = geo['kmLat'], geo['kmLon']
subs = re.findall(r'"x":(-?[\d.]+),"y":(-?[\d.]+)', txt)
sx = [float(a) for a, b in subs]
sy = [float(b) for a, b in subs]
LON = lambda x: x / KMLON + LON0
LAT = lambda y: y / KMLAT + LAT0

lo0, lo1 = LON(min(sx)) - PAD, LON(max(sx)) + PAD
la0, la1 = LAT(min(sy)) - PAD, LAT(max(sy)) + PAD
print('case spans lon %.3f..%.3f lat %.3f..%.3f, padded to %.2f..%.2f / %.2f..%.2f'
      % (LON(min(sx)), LON(max(sx)), LAT(min(sy)), LAT(max(sy)), lo0, lo1, la0, la1))

# ---- assemble the elevation raster ---------------------------------------
lon2px = lambda l: (l + 180) / 360 * N * TS
lat2py = lambda l: (1 - math.asinh(math.tan(math.radians(l))) / math.pi) / 2 * N * TS

tx0, tx1 = int(lon2px(lo0) // TS), int(lon2px(lo1) // TS)
ty0, ty1 = int(lat2py(la1) // TS), int(lat2py(la0) // TS)
W, H = (tx1 - tx0 + 1) * TS, (ty1 - ty0 + 1) * TS
print('tiles x %d..%d y %d..%d -> raster %d x %d (%d tiles)'
      % (tx0, tx1, ty0, ty1, W, H, (tx1 - tx0 + 1) * (ty1 - ty0 + 1)))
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

# ---- the grid, in the page's kilometres ----------------------------------
X0, X1 = (lo0 - LON0) * KMLON, (lo1 - LON0) * KMLON
Y0, Y1 = (la0 - LAT0) * KMLAT, (la1 - LAT0) * KMLAT
cell = math.sqrt((X1 - X0) * (Y1 - Y0) / CELLS)
NX, NY = int(round((X1 - X0) / cell)), int(round((Y1 - Y0) / cell))
DX, DY = (X1 - X0) / (NX - 1), (Y1 - Y0) / (NY - 1)
print('grid %d x %d = %d cells, %.2f x %.2f km' % (NX, NY, NX * NY, DX, DY))


def sample(x, y):
    """Mean elevation over the cell around a node, leaned toward its tallest
    pixel. A cell is about 2 km and a ridge crest is narrower than that, so a
    plain mean planes the Blue Ridge off; on flat ground the two agree."""
    us, vs = [], []
    for ddx, ddy in ((-.5, -.5), (.5, .5)):
        us.append(lon2px(LON(x + ddx * DX)) - tx0 * TS)
        vs.append(lat2py(LAT(y - ddy * DY)) - ty0 * TS)
    i0, i1 = max(0, int(min(us))), min(W - 1, int(max(us)))
    j0, j1 = max(0, int(min(vs))), min(H - 1, int(max(vs)))
    if i0 > i1 or j0 > j1:
        return None
    tot = 0
    acc = 0.0
    hi = -1e9
    for j in range(j0, j1 + 1):
        row = j * W
        for i in range(i0, i1 + 1):
            h = el[row + i]
            tot += 1
            acc += h
            if h > hi:
                hi = h
    if not tot:
        return None
    mean = acc / tot
    return mean + RIDGE * (hi - mean)


buf = bytearray(NX * NY)
hi, lo, blank = -1e9, 1e9, 0
for j in range(NY):
    for i in range(NX):
        h = sample(X0 + i * DX, Y0 + j * DY)
        if h is None:
            blank += 1
            continue
        hi = max(hi, h)
        lo = min(lo, h)
        buf[j * NX + i] = max(1, min(255, int(round(max(h, 0.0) / STEP)) + 1))
print('elevation %.0f m to %.0f m, %d cells with no data' % (lo, hi, blank))
over = sum(1 for v in buf if v == 255)
if over:
    print('WARNING: %d cells clipped at %d m' % (over, 254 * STEP))

js = ('const TERRAIN = ' + json.dumps({
    'nx': NX, 'ny': NY, 'x0': round(X0, 3), 'y0': round(Y0, 3),
    'dx': round(DX, 5), 'dy': round(DY, 5), 'step': STEP,
    'd': base64.b64encode(bytes(buf)).decode(),
}, separators=(',', ':')) + ';\n')
io.open(OUT, 'w', newline='\n').write(js)
print('wrote terrain.js, %d bytes' % len(js))
