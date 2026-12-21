# GridTown

Interactive, browser-only explainers of power grid behavior, drawn as isometric dioramas. Each one is a single self-contained `index.html` with no build tools or dependencies beyond Google Fonts.

## `oahu/`: one tripped line, one blackout (undergraduate lesson)

A 9-step guided lesson for ECE undergraduates on line outages and cascading failures, run live on the Texas A&M **Hawaii Synthetic Grid, 37 buses** (Oahu), solved with a full AC power flow in the browser.

1. Meet the grid
2. Power splits like current (current-divider widget)
3. Every line has a limit
4. Trip a line: the flow has to go somewhere
5. N-1: check every outage before it happens (animated contingency sweep)
6. A hot evening (110% demand breaks N-1 security)
7. Watch the cascade (Pearl City–Waipahu, 1 outage becomes 16, about 1,040 MW lost)
8. Stop it in time (shift generation from Waipahu to Kalaeloa)
9. Explore on your own

The map can be rotated, tilted and switched to a top-down view.

Relief is exaggerated 2.4 times, as on any relief model, and the shading is computed from a blurred
copy of the heights so the slopes read as landform rather than sampling noise.

The lesson teaches the power system; a separate six-stop tour teaches the page itself. It dims
everything, cuts a hole over one control at a time and puts a card beside it. A first visit opens a
welcome card instead, saying what the page is and how long it takes; the tour is one of its two
buttons, and the **How to use** button afterwards.

## `town/`: GridTown, a fictional 16-substation town

The first version: a made-up town with a DC power flow, island frequency dynamics (inertia, droop governors, AGC), thermal and distance-relay trips, under-frequency load shedding, and an operator who redispatches with PTDFs. Four scenarios: calm afternoon, heat wave, big plant trip, storm at the nuclear plant.

## Working on it

[ARCHITECTURE.md](ARCHITECTURE.md) is a full account of how `oahu/` works, written
for someone who has never programmed: the power system ideas, every file, where the
data came from, the AC solver, the renderer, the lesson, the tests and the rules that
are easy to break.

[CHANGELOG.md](CHANGELOG.md) is the running log of what has changed and why.

Edit the parts, then rebuild the page:

```sh
oahu/build.sh            # writes oahu/index.html
DEBUG=1 oahu/build.sh    # adds a window.__gt hook for browser tests
town/build.sh            # writes town/index.html
```

Open `index.html` in a browser to run it.

Model checks (Node):

```sh
node oahu/tests/acref.js              # AC solve against the case's own solved state
node oahu/tests/cascade.js 1.0        # N-1 scan at 100% demand
node oahu/tests/cascade.js 1.1        # N-1 scan at 110% and the cascade each violation causes
node oahu/tests/cascade.js 1.1 55 0   # the lesson's cascade: Pearl City–Waipahu #1, no operator
node oahu/tests/cascade.js 1.1 55 1   # same, with the operator
node town/tests/t_kcl.js              # Kirchhoff check on the town model
```

`acref.js` is the one with a right answer. `oahu/data.js` is derived from GridKit's solved voltage state,
so a correct Newton-Raphson has to land back on it: it agrees to 5e-5 per unit on voltage and 0.06 MW on
branch flows, and reproduces the case's 18.4 MW of losses.

## Data

`oahu/data.js` is generated from the GridKit copy of the case (`cases/OptimalPowerFlow/Hawaii` and `cases/PhasorDynamics/Hawaii` in [ORNL/GridKit](https://github.com/ORNL/GridKit)):

```sh
python3 oahu/tools/prep.py     # fetches the case and solved state -> tools/case.json
python3 oahu/tools/mkdata.py   # -> oahu/data.js
```

`prep.py` needs only the standard library. It downloads the two source files from a pinned GridKit commit;
set `GRIDKIT_CASES` to the `cases/` folder of a local clone to work offline. `tools/dc.py` is the old
DC-against-AC comparison and still needs numpy, but nothing depends on it now that the engine solves AC.

What the extraction recovers that the case file alone does not: the case carries no reactive load, so every
load is unity power factor, but the solved state holds a 32 MVAr shunt capacitor at Palm that GridKit's
device list has no class for. `prep.py` recovers it from the network equations, the same way it recovers
generator output.

### Terrain

The island is real. `oahu/terrain.js` holds a 221 x 145 height grid of Oahu, about 330 m a cell, one byte
each, base64 in the page: roughly 43 KB, and the renderer paints it as a lit heightfield.

```sh
python3 oahu/tools/mkterrain.py   # -> oahu/terrain.js
node oahu/tests/terrain.js        # land share, peak, and that no substation sits in water
```

Elevation comes from [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), which need no key
and encode metres in the RGB channels of a PNG. `mkterrain.py` needs only the standard library: it decodes
the PNGs with `zlib`. Tiles are cached in `oahu/tools/.tiles`; delete it to refetch. The grid is laid out in
the renderer's own world space so it can be painted back to front without sorting, and heights are true
scale, which puts Kaala at about 0.84 world units.

Pearl Harbour is the one feature drawn by hand, and `mkterrain.py` says why: the tiles carry real bathymetry
for open ocean, but sheltered and inland water is flattened to a few metres **above** sea level, so the
harbour reads 0 to 10 m, no lower than the coastal plain around it. No threshold separates them, so a
polygon of its lochs is subtracted after sampling. Everything else about the coast and the relief is data.

Original case: [Hawaii Synthetic Grid, 37 Buses](https://electricgrids.engr.tamu.edu/hawaii40/), Texas A&M University Electric Grid Test Case Repository. The case is synthetic and does not represent the actual grid. Substation coordinates are approximate: buses named after Oahu towns sit near those towns, and the fictional names were placed in the Honolulu area by connectivity.
