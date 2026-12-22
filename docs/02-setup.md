# 3. Installation and usage

[← Index](README.md)

## 3.1 System requirements

| Need | For what | Notes |
| --- | --- | --- |
| A modern browser | Viewing either explainer | Canvas 2D, `<dialog>`, `structuredClone`, `ResizeObserver`, CSS `light-dark()` and `color-mix()`. Developed and checked against Chrome. |
| POSIX `sh` | `build.sh` | On Windows use Git Bash or WSL. **Not PowerShell** — `CLAUDE.md` says so explicitly and the script uses `$(dirname "$0")`, brace grouping and `printf`. |
| Node.js | Running the model checks in `tests/` | Any version with `Float64Array`, `Math.hypot` and template literals. No `package.json`, no `npm install`. |
| Python 3, standard library only | Regenerating `oahu/data.js` and `oahu/terrain.js` | `prep_pw.py`, `prep.py`, `mkdata.py` and `mkterrain.py` import only `os, io, re, sys, json, math, cmath, zlib, base64, struct, subprocess, urllib.request, collections`. |
| PowerWorld | Re-exporting the AUX only | Not needed to build or run anything. The AUX in `data/Hawaii_20261130/` is already exported; PowerWorld is only required to produce a new one from the `.pwb`. The free educational edition is large enough for a 37-bus case. |
| Network access | Regenerating terrain, and the GridKit cross-check | One-off fetches. Never at page run time. The PowerWorld path needs none: it reads a local file. |
| `curl` on `PATH` | Fallback only | Both Python fetchers fall back to `curl` when `urllib` raises, because some Python builds ship without a CA bundle (`prep.py:27-30`, `mkterrain.py:30-31`). Not used by `prep_pw.py`. |

### Optional, and only for one legacy tool

`oahu/tools/dc.py` is the superseded DC-against-AC comparison. It needs **numpy and
networkx**, and it needs a local GridKit clone — it reads
`$GRIDKIT_CASES/OptimalPowerFlow/Hawaii/Hawaii.case.json` directly (`dc.py:2`,
`dc.py:21`) and has no network fallback. Nothing in the build, the page or the tests
depends on it.

## 3.2 Dependencies

**Runtime, in the page:** one Google Fonts stylesheet for Barlow and Barlow Semi
Condensed (`oahu/head.html:9`). Everything else is inline. The page works offline except
that the fonts fall back to the declared `system-ui, sans-serif` stack.

**Build:** none.

**Test:** none.

**Data generation:** none beyond the Python standard library, for the three tools that
matter.

## 3.3 Environment setup

There is nothing to install. Clone and open.

```sh
git clone <repo>
cd gridtown
# open oahu/index.html in a browser, or:
python3 -m http.server 8000     # then http://localhost:8000/oahu/
```

`file://` works for both explainers; nothing uses `fetch`, modules or workers, so there
is no cross-origin restriction to trip over.

## 3.4 Building

Always edit the parts, never `index.html`. Rebuild and commit both.

```sh
sh oahu/build.sh              # parts -> oahu/index.html, prints the byte count
DEBUG=1 sh oahu/build.sh      # same, plus the window.__gt hook for browser tests
sh town/build.sh              # parts -> town/index.html
```

Expected output of a clean `oahu` build, at version 1.7:

```
189178 oahu/index.html
```

That figure is line-ending dependent and so is only exact on a checkout where the parts
have LF endings. On Windows with `core.autocrlf=true` the same build is 190,401 bytes,
1,223 more, which is one carriage return per line of `ui.js`. The content is identical;
`git diff --ignore-cr-at-eol` on `index.html` is empty either way. See the wrinkle below.

### A Windows line-ending wrinkle

With `core.autocrlf=true`, Git checks `index.html` out with CRLF while `build.sh` writes
its six wrapper lines with LF. A rebuild therefore always shows those six lines as
modified even when nothing changed. This is harmless: commit it or `git checkout --
oahu/index.html`.

### Do not commit the DEBUG build

`DEBUG=1` appends a `window.__gt = {...}` object exposing internals. It is for browser
tests only. The committed `index.html` should be a plain build.

## 3.5 Running the model checks

No test runner, no assertions, no exit codes. Each script prints numbers to compare
against the calibration in [06-testing.md](06-testing.md).

```sh
node oahu/tests/acref.js              # does the AC solve reproduce the case's own state?
node oahu/tests/cascade.js 1.0        # N-1 scan at 100% demand
node oahu/tests/cascade.js 1.02       # N-1 scan at 102%, and the cascade each causes
node oahu/tests/cascade.js 1.02 55 0  # one run: load factor, line index, operator 0/1
node oahu/tests/terrain.js            # heightfield sanity
node town/tests/t_kcl.js              # KCL and island-balance residuals
node town/tests/t_dyn.js              # every single-line outage, at two load levels
node town/tests/t_sc.js heat heatop   # named scenarios
```

All paths are relative to the repository root. The scripts resolve their own `__dirname`,
so the working directory does not matter.

### `cascade.js` argument contract

`oahu/tests/cascade.js:6` reads `process.argv.slice(2).map(Number)` into
`[lam, line, op]`.

| Form | Behaviour |
| --- | --- |
| `node cascade.js 1.02` | `line` is `NaN`, so it runs the **scan** branch: base loading, N-1 violations, and a 150 s replay of each violating outage |
| `node cascade.js 1.02 55` | `op` is `NaN`, which is falsy, so the operator is off |
| `node cascade.js 1.02 55 1` | Single replay with the operator on |

`line` is a **branch index into `LINES`**, not a name. Index 55 is
`Pearl City–Waipahu #1`, the lesson's initiating outage. There is no validation: an
out-of-range index throws inside `tripLine`.

### `t_sc.js` scenario names

`town/tests/t_sc.js:3-11` defines eight: `calmSteam`, `normSteam`, `windySteam`,
`normNuc1`, `windyNuc1`, `storm`, `heat`, `heatop`. Pass one or more as arguments. An
unknown name produces `TypeError: Cannot read properties of undefined` — there is no
validation.

## 3.6 Regenerating the generated data

### `oahu/data.js`

```sh
python3 -I oahu/tools/prep_pw.py data/Hawaii_20261130/Hawaii_20261130.AUX
python3 -I oahu/tools/mkdata.py    # case.json -> oahu/data.js
sh oahu/build.sh
```

`prep_pw.py` reads PowerWorld's own text export of the case and needs no network. The
AUX path defaults to `data/Hawaii_20261130/Hawaii_20261130.AUX`, so the argument can be
omitted when running from the repository root. To produce a new AUX, open the `.pwb` in
PowerWorld and choose File > Save Case As > PowerWorld Auxiliary File.

Expected output:

```
buses 37  branches 89  substations 31
slack WAIPAHU69   PV ['ALOHA69', 'EWA BEACH69', 'KAHUKU69', 'HALEIWA69', 'WAIANAE69', 'SCHOFIELD69', 'KALAELOA138', 'COGEN69', 'KAHE138']
load 1136.3 MW  gen 1154.7 MW  losses 18.39 MW (1.62%)
dispatchable Pmax 1049.1 MW  renewable cap 294.0 MW  headroom 188.4 MW
shunts: {'PALM69': 32.0}
|V| 0.9749 to 1.0034
open units skipped: 6
```

```
wrote data.js, 11503 bytes
load 1136.3  gen 1154.7  (dispatchable 863.4 + renewable 291.3)
bus types: 27 PQ, 9 PV, 1 slack (Waipahu)
```

### The GridKit cross-check

`oahu/tools/prep.py` writes the same `case.json` from ORNL/GridKit's copy of the case,
fetching two files from a pinned commit
(`SHA = '208abde110061d32c62f9225570c9be00812a4d7'`, `prep.py:14`). To use a local clone
instead, set `GRIDKIT_CASES` to the path of GridKit's `cases/` folder:

```sh
GRIDKIT_CASES=/path/to/GridKit/cases python3 -I oahu/tools/prep.py
```

It was the original source and is kept because running both and diffing the output is a
real check. They agree **exactly** on load, generation, reactive output, the shunt,
voltages, angles, renewable capacity, bus names, and every branch's endpoints, r, x, b
and rating. They differ in two places, and in both the AUX is right:

| Field | GridKit | PowerWorld AUX | Why |
| --- | --- | --- | --- |
| `pmax`, `qmin`, `qmax` | 1730.9 MW total | 1049.1 MW total | Six units are out of service. GridKit's device list has no status field. |
| `btype` | 5 buses PQ | those 5 PV | `prep.py` infers PV from a bus sitting at exactly 1.0 pu; these sit at their var limit instead. |

Neither difference moves the power flow, because dispatch is unchanged. Both move the
lesson: the first is why step 8 runs at 102% demand and not 110%.

**Changing the source case, or the pinned SHA, invalidates every number in the
calibration table.** Re-run all the checks and update `CLAUDE.md` and `ARCHITECTURE.md`
if any move.

### `oahu/terrain.js`

```sh
python3 -I oahu/tools/mkterrain.py
sh oahu/build.sh
```

It fetches 20 tiles (x 123–127, y 897–900 at zoom 11) into `oahu/tools/.tiles/`, which is
gitignored. The cache makes re-runs free; delete the directory to refetch. Decoding is
pure-Python PNG inflate plus unfiltering (`mkterrain.py:35-77`) and is the slow part —
20 × 256 × 256 pixels in interpreted Python.

> **Note on the `-I` flag.** `python3 -I` runs in isolated mode: it ignores `PYTHONPATH`
> and does not put the script's directory on `sys.path`. `CLAUDE.md` recommends it for
> `mkterrain.py`. It is good practice for all three tools.

## 3.7 Configuration options

There is no configuration file. Configuration lives in three places.

### Simulation configuration: the `cfg` object

Passed to `newSim(cfg)` and stored as `S.cfg`.

**`oahu/`** (`oahu/engine.js:193`):

| Field | Type | Unit | Default | Meaning |
| --- | --- | --- | --- | --- |
| `load` | number | multiplier | required | Scales every bus load. `1.0` is the case's own peak, 1,136.3 MW. The UI slider ranges 0.80–1.25. |
| `op` | 0 or 1 | — | falsy | Run the automatic operator inside `step()` |
| `sched` | array | — | `[]` | Scheduled outages: `{t: seconds, line: index, why?: string}` |

**`town/`** (`town/engine.js:58`):

| Field | Type | Unit | Default | Meaning |
| --- | --- | --- | --- | --- |
| `load` | number | multiplier | required | Scales total demand against `TOTAL` = 2,040 MW |
| `ren` | number | fraction | required | Renewable share of the scaled demand |
| `op` | 0 or 1 | — | falsy | Automatic operator |
| `sched` | array | — | `[]` | `{t, line}` or `{t, gen}`, each with optional `why` |

### Build-time tuning constants

These are edited in source and require a rebuild.

| Constant | File:line | Value | Meaning |
| --- | --- | --- | --- |
| `BASE` | `oahu/engine.js:10` | 100 | Per-unit power base, MVA |
| `TAU` | `oahu/engine.js:10` | 11 | Nominal thermal time constant, s |
| `DT` | `oahu/ui.js:4` | 0.02 | Fixed simulation timestep, s |
| `EXAG` | `oahu/ui.js:85` | 2.4 | Terrain vertical exaggeration |
| `VERSION` | `oahu/ui.js:837` | `'1.6'` | Reported in the About dialog |
| `UNDOMAX` | `oahu/ui.js:408` | 24 | Undo stack depth |
| `ACTMAX` | `oahu/ui.js:414` | 60 | Action log depth |
| `BANDS` | `oahu/ui.js:151` | `[10,80,200,400,700]` | Terrain colour band edges, metres |
| `LITE` | `oahu/ui.js:153` | 5 | Shading steps per band |
| `LABGAP` | `oahu/ui.js:589` | 44 | Label halo, px |
| `F0`, `DLOAD`, `TAU`, `ZONE3`, `UFT`, `OFT` | `town/engine.js:2` | 60, 1.5, 20, 1.8, 57.5, 61.5 | Nominal Hz, load frequency sensitivity, thermal τ s, zone-3 pickup, under-frequency trip Hz, over-speed trip Hz |
| `UFLS` | `town/engine.js:3` | `[[59.3,.05],[58.9,.10],[58.5,.10]]` | Load shedding stages: `[Hz, fraction]` |
| `SPEEDS` | `town/ui.js:327` | `[.25,.5,1,2,4,8]` | Speed multipliers (town only; `oahu/` has no speed control) |

### Data generation constants

| Constant | File:line | Value |
| --- | --- | --- |
| `SHA` | `oahu/tools/prep.py:14` | Pinned GridKit commit |
| `Z` | `oahu/tools/mkterrain.py:13` | 11 — tile zoom |
| `BBOX` | `oahu/tools/mkterrain.py:14` | `(-158.32, 21.22, -157.60, 21.75)` |
| `CELLS` | `oahu/tools/mkterrain.py:15` | 32000 — target cell count |
| `STEP` | `oahu/tools/mkterrain.py:16` | 5 — metres per stored byte level |
| `RIDGE` | `oahu/tools/mkterrain.py:17` | 0.45 — lean from cell mean toward its tallest pixel |
| `HARBOUR` | `oahu/tools/mkterrain.py:184-188` | 14 lon/lat points tracing Pearl Harbour, carved by hand |
| `lon0`, `lat0` | `oahu/tools/mkdata.py` | Origin off Oahu that bus coordinates are measured from, in km east/north |
| `SPREAD` | `oahu/tools/mkdata.py` | 0.45 — km a substation's buses are spread around its real centre, so transformers have length to draw |
| `fuel`, `renk` | `oahu/tools/mkdata.py` | Fuel type and renewable kind, 1-indexed. **Not in the case**: see below. |
| `KEEP_OPEN_UNITS` | `oahu/tools/prep_pw.py` | `False`. Set `True` to count the six out-of-service units as available, reproducing `prep.py`'s old numbers. |
| `RENEWABLE_UNITS` | `oahu/tools/prep_pw.py` | The nine wind and solar units, by (bus, unit id) |
| `RENEWABLE_CAP` | `oahu/tools/prep_pw.py` | What those units must sum to per bus, as a guard against the list going stale |

Bus coordinates are no longer a constant: `mkdata.py` reads `lonlat` and `subnum` from
`case.json`, which carries the case's own substation latitude and longitude. The 37
hand-estimated coordinates that stood here until Dec 2026 were a median of 2.7 km out.

`fuel` is the one editorial table left in the pipeline. `FuelTypeCode` is `"UN"` on all
45 units and no fuel string appears anywhere in the `.pwb`, so there is nothing to read
and SimAuto would return `"UN"` as well. The six entries map the synthetic plants onto
the real Oahu fleet by name and size. Renewable against synchronous is **not** editorial:
the PSCAD model shipped with the case puts REGCA/REECA/REPCA inverter models on exactly
the nine units in `RENEWABLE_UNITS`.

### Environment variables

| Variable | Read by | Effect |
| --- | --- | --- |
| `DEBUG` | `oahu/build.sh` | Any non-empty value appends the `window.__gt` hook |
| `GRIDKIT_CASES` | `prep.py:20`, `dc.py:2` | Read the case from a local clone instead of the network |

## 3.8 Worked examples

All of these were run against the current tree while writing this document.

### Example 1: solve the base case from Node

```js
// save as scratch.js next to oahu/, then: node scratch.js
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, 'oahu');
eval(fs.readFileSync(path.join(dir, 'data.js'), 'utf8').replace(/^const /gm, 'var '));
eval(fs.readFileSync(path.join(dir, 'engine.js'), 'utf8').replace(/^const /gm, 'var '));

const S = newSim({ load: 1 });
console.log('total demand', TOTAL.toFixed(1), 'MW');
console.log('served', served(S).toFixed(1), 'MW');
console.log('losses', S.loss.toFixed(2), 'MW');
console.log('islands', S.isl.length);
const worst = LINES
  .map((l, i) => ({ n: l.n, L: S.line[i].mva / l.rate }))
  .sort((a, b) => b.L - a.L)[0];
console.log('busiest', worst.n, (worst.L * 100).toFixed(1) + '%');
```

The `.replace(/^const /gm, 'var ')` is not optional; see
[07-developer-guide.md](07-developer-guide.md) for why.

### Example 2: trip a branch and run the cascade to the end

```js
const S = newSim({ load: 1.1, sched: [{ t: 1, line: 55 }] });
for (let k = 0; k < 150 / 0.02; k++) step(S, 0.02);
console.log('branches out', S.line.filter(s => !s.on).length);
console.log('served', (served(S) / (TOTAL * 1.1) * 100).toFixed(1) + '%');
S.events.forEach(e => console.log(e.t.toFixed(1), e.cat, e.text));
```

150 simulated seconds is the horizon the shipped tests use. The step 7 cascade's last
event lands at about 72 s and the model is quiet after about 78 s, so 150 s is
comfortably past the end.

### Example 3: ask a planning question without disturbing the simulation

```js
const S = newSim({ load: 1.1 });

// Every single outage, and the worst loading it causes elsewhere.
nMinus1(S)
  .filter(r => r.worst > 1)
  .forEach(r => console.log(LINES[r.k].n, '->', LINES[r.wi].n, r.worst.toFixed(2)));

// Where would one branch's flow go?
const o = outage(S, 55);
console.log('splits the grid?', o.split);
o.top.forEach(t => console.log(LINES[t.i].n, t.fromS.toFixed(0), '->', t.toS.toFixed(0), 'MVA'));

// Full post-contingency flows, or null if that outage splits the grid.
const f = contFlows(S, 55);
console.log(f ? f[54].s.toFixed(1) + ' MVA' : 'split');
```

`nMinus1`, `contFlows` and `outage` each temporarily set `S.line[k].on = 0`, solve, and
restore it. They do not rebalance generation, log events or mutate `S.vm`/`S.th`. They
are safe to call mid-run — the UI calls `outage` on every panel render.

### Example 4: reproduce the step 8 fix

```js
const KAL = BUSES.findIndex(b => b.n === 'Kalaeloa');
const WAI = BUSES.findIndex(b => b.n === 'Waipahu' && b.kv === 69);

for (const mw of [0, 10, 13, 14, 15, 40, 65]) {
  const S = newSim({ load: 1.02, sched: [{ t: 1, line: 55 }] });
  S.gset[KAL] += mw; S.gset[WAI] -= mw;
  network(S);
  for (let k = 0; k < 150 / 0.02; k++) step(S, 0.02);
  console.log(String(mw).padStart(3), 'MW shift ->',
    S.line.filter(s => !s.on).length, 'out,',
    (served(S) / (TOTAL * 1.02) * 100).toFixed(0) + '% served');
}
```

Measured output of exactly this script, run 2026-12-22:

```
0 MW shift -> 16 out, 18% served
 10 MW shift -> 16 out, 18% served
 13 MW shift -> 16 out, 18% served
 14 MW shift -> 1 out, 100% served
 15 MW shift -> 1 out, 100% served
 40 MW shift -> 1 out, 100% served
 65 MW shift -> 1 out, 100% served
```

The window opens between 13 and 14 MW and has **no upper edge**: every larger shift also
holds. The slider in the page stops at 65 MW because that is Kalaeloa's entire spare
capacity, and asking for more would be asking a plant to exceed its own limit rather than
hitting anything electrical.

This is a change. Until Dec 2026 the lesson ran at 110% demand, where the window was
70–105 MW with a knife edge at 110 MW that still cascaded. That measurement was an
artifact of counting six out-of-service generators as available headroom; with the real
fleet there is no working shift at 110% at all, which is why the lesson moved to 102%.

Note that the shift must be applied to `S.gset` and followed by `network(S)`. Writing
`S.G` instead would be overwritten on the next solve, because `network()` recomputes `G`
from `gset` and `ren` (`oahu/engine.js:269`).

### Example 5: drive the page in a browser test

Playwright is deliberately kept **out of the repository**. Install it in a scratch folder
and point it at the Chrome already on the machine:

```sh
mkdir -p /tmp/gt && cd /tmp/gt && npm i playwright
```

```js
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });   // no browser download
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  await p.goto('file:///D:/Github/gridtown/oahu/index.html');

  // The welcome dialog opens by itself on a fresh profile and is modal.
  await p.evaluate(() => { const h = document.getElementById('hello'); if (h && h.open) h.close(); });

  await p.evaluate(() => window.__gt.goStep(6));            // step 7, zero-indexed
  await p.waitForTimeout(95000);                            // the cascade is ~78 s
  console.log(await p.evaluate(() => ({
    out: window.__gt.S.line.filter(s => !s.on).length,
    events: window.__gt.S.events.length,
  })));
  await b.close();
})();
```

Requires a `DEBUG=1` build for `window.__gt`. See
[06-testing.md](06-testing.md) for the full hook contents and the browser checklist.
