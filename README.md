# GridTown

Interactive, browser-only explainers of power grid behavior. Each one is a single self-contained `index.html` with no build tools or dependencies beyond Google Fonts.

`oahu/` and `town/` are isometric dioramas about reliability: what breaks, and how fast. `carolina/` is a flat map about markets: what a megawatt costs, and why that is not one number.

**Open them in a browser:** [Oahu](https://sanjanakunkolienkar.github.io/gridtown/oahu/index.html) | [South Carolina](https://sanjanakunkolienkar.github.io/gridtown/oahu/index-sc.html) | [Carolina market map](https://sanjanakunkolienkar.github.io/gridtown/carolina/index.html) | [Open a case of your own](https://sanjanakunkolienkar.github.io/gridtown/oahu/open.html) | [Town](https://sanjanakunkolienkar.github.io/gridtown/town/index.html)

## `carolina/`: two buses, then three, then six, then five hundred (undergraduate lesson)

An 11-step guided lesson on locational marginal prices and congestion. It starts on a network small enough to work out with a pencil and ends on **ACTIVSg500**, a synthetic 500-bus grid placed on real South Carolina coordinates. A DC optimal power flow is solved in the browser, as a linear program, every time a slider moves.

**Two buses.** A coalfield at $20, a city with its own gas plant at $50, one line between them.

1. One line, one price
2. The line fills: $20 behind it, $50 in front. The city pays what its own dearest plant charges

**Three buses.** The gas plant turns out to be 80 km away, so there are two routes.

3. Power takes both paths, two thirds and one third
4. The same dispatch as step 2, and the city pays $80: more than either generator charges

**Six buses.** The same triangle with a wind farm, a junction and a second town.

5. A bus with nothing on it still has a price
6. Free power that cannot get out: the wind farm is worth $0
7. Build a bigger line: the city gets cheaper, the town gets dearer

**Five hundred buses.** South Carolina.

8. The same thing on a real case, at low demand: one price
9. One line fills, and every bus has its own price
10. The cheap plant that has to stop, and who pays what
11. Your turn

Demand and the weather are the levers throughout. Lines can be taken out of service or widened from the map.

Two tests, both with verdicts. `node carolina/tests/toy.js` checks the small networks against arithmetic done by hand before any code was written: 58 checks. `node carolina/tests/opfref.js` checks the 500-bus case against MATPOWER 7.1, agreeing on every bus price to 0.00003 dollars per megawatt hour. `node carolina/tests/sweep.js` audits 32 further cases for self-consistency.

The big network is ACTIVSg500 from the ARPA-E GRID DATA programme at Texas A&M, published under CC BY 4.0. It represents no real utility. The two small ones are invented.

## `oahu/`: one tripped line, one blackout (undergraduate lesson)

A 9-step guided lesson for ECE undergraduates on line outages and cascading failures, run live on the Texas A&M **Hawaii Synthetic Grid, 37 buses** (Oahu), solved with a full AC power flow in the browser.

1. Meet the grid
2. Power splits like current (current-divider widget)
3. Every line has a limit
4. Trip a line: the flow has to go somewhere
5. N-1: check every outage before it happens (animated contingency sweep)
6. A hot evening (102% demand breaks N-1 security)
7. Watch the cascade (Pearl City–Waipahu, 1 outage becomes 12, 503 MW lost)
8. Stop it in time (shift generation from Waipahu to Kalaeloa)
9. Explore on your own

The map can be rotated, tilted and switched to a top-down view.

### The same lesson, on South Carolina

[Open the South Carolina lesson](https://sanjanakunkolienkar.github.io/gridtown/oahu/index-sc.html)

`oahu/index-sc.html` is a second explainer with the same nine steps, on the Texas A&M
**ACTIVSg500** case: 500 buses, 208 substations, 597 branches and 7,751 MW across the
state. It is built from the same `engine.js` and `ui.js` as the Oahu page, byte for
byte; only the case, the height map, the lesson and the About box differ.

It is worth having both because the two cascades fail differently. Oahu's starts from a
branch 1% over its limit and takes 34 seconds to move; South Carolina's starts at 121%
and the next line is gone in ten. The cure differs too: on Oahu 15 MW of redispatch is
enough, and here it takes 205 MW off a nuclear plant and onto a gas one.

Relief is exaggerated 2.4 times, as on any relief model, and the shading is computed from a blurred
copy of the heights so the slopes read as landform rather than sampling noise.

The lesson teaches the power system; a separate six-stop tour teaches the page itself. It dims
everything, cuts a hole over one control at a time and puts a card beside it. A first visit opens a
welcome card instead, saying what the page is and how long it takes; the tour is one of its two
buttons, and the **How to use** button afterwards.

## `town/`: GridTown, a fictional 16-substation town

The first version: a made-up town with a DC power flow, island frequency dynamics (inertia, droop governors, AGC), thermal and distance-relay trips, under-frequency load shedding, and an operator who redispatches with PTDFs. Four scenarios: calm afternoon, heat wave, big plant trip, storm at the nuclear plant.

## `paper/`: a conference paper about `oahu/`

A six-page IEEE conference paper on the design and verification of the Oahu
explainer: what the gamification literature actually supports, the eight design
principles that follow from it, the implementation, and the model checked
against the source case's own solved state. It is a tool and design paper, not
an assessment paper: no student data has been collected, and it says so.
`sh paper/build.sh` builds `paper/main.pdf`; see [paper/README.md](paper/README.md).

## Working on it

[ARCHITECTURE.md](ARCHITECTURE.md) is a full account of how `oahu/` works, written
for someone who has never programmed: the power system ideas, every file, where the
data came from, the AC solver, the renderer, the lesson, the tests and the rules that
are easy to break.

[docs/00-file-types.md](docs/00-file-types.md) explains what `.html`, `.js` and `.sh`
are, in this project, for a reader who has never programmed. The rest of
[docs/](docs/README.md) is the technical reference.

[CHANGELOG.md](CHANGELOG.md) is the running log of what has changed and why.

Edit the parts, then rebuild the page:

```sh
oahu/build.sh            # writes oahu/index.html
oahu/build-sc.sh         # writes oahu/index-sc.html, the South Carolina lesson
oahu/build-open.sh       # writes oahu/open.html, which opens a case of your own
DEBUG=1 oahu/build.sh    # adds a window.__gt hook for browser tests
town/build.sh            # writes town/index.html
```

Open `index.html` in a browser to run it.

Model checks (Node):

```sh
node oahu/tests/acref.js              # AC solve against the case's own solved state
node oahu/tests/cascade.js 1.0        # N-1 scan at 100% demand
node oahu/tests/cascade.js 1.02       # N-1 scan at 102% and the cascade each violation causes
node oahu/tests/cascade.js 1.02 55 0  # the lesson's cascade: Pearl City–Waipahu #1, no operator
node oahu/tests/cascade.js 1.02 55 1  # same, with the operator
node town/tests/t_kcl.js              # Kirchhoff check on the town model
```

`acref.js` is the one with a right answer. `oahu/data.js` carries the case's own solved voltage state,
so a correct Newton-Raphson has to land back on it: it agrees to 5.3e-5 per unit on voltage and 0.06 MW on
branch flows, and reproduces the case's 18.4 MW of losses.

## Data

`oahu/data.js` is generated from a PowerWorld AUX export of the case:

```sh
python3 oahu/tools/prep_pw.py data/Hawaii_20261130/Hawaii_20261130.AUX   # -> tools/case.json
python3 oahu/tools/mkdata.py                                            # -> oahu/data.js
```

Get the AUX by opening the case's `.pwb` in PowerWorld and choosing File > Save Case As > PowerWorld
Auxiliary File. The free educational edition handles a case this size. `prep_pw.py` needs only the standard
library.

There is a second path. `oahu/tools/prep.py` writes the same `tools/case.json` from the
[ORNL/GridKit](https://github.com/ORNL/GridKit) copy of the case
(`cases/OptimalPowerFlow/Hawaii` and `cases/PhasorDynamics/Hawaii`), downloading from a pinned commit;
set `GRIDKIT_CASES` to the `cases/` folder of a local clone to work offline. It was the original source and
is kept as a cross-check. The two agree exactly on load, generation, reactive output, the shunt, voltages,
angles, renewable capacity, bus names and every branch's r, x, b and rating. They differ in two places,
both of them GridKit lacking information it was never given: six generators are out of service in the case
and GridKit carries no status field, and five buses are PV in the case but sit at their var limit, which
`prep.py` reads as PQ.

Fuel type is in neither. `FuelTypeCode` is "UN" on all 45 units, so the six fuels in `mkdata.py` are an
editorial mapping onto the real Oahu fleet. Renewable against synchronous *is* settled by the case: the
PSCAD model shipped with it puts inverter models on exactly the nine units the pipeline calls renewable.

`tools/dc.py` is the old DC-against-AC comparison and still needs numpy and networkx, but nothing depends
on it now that the engine solves AC.

### Terrain

The island is real. `oahu/terrain.js` holds a 221 x 145 height grid of Oahu, 327 m a cell, one byte
each, base64 in the page: roughly 43 KB, and the renderer paints it as a lit heightfield.

```sh
python3 oahu/tools/mkterrain.py   # -> oahu/terrain.js
node oahu/tests/terrain.js        # land share, peak, and that no substation sits in water
```

Elevation comes from [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), which need no key
and encode metres in the RGB channels of a PNG. `mkterrain.py` needs only the standard library: it decodes
the PNGs with `zlib`. Tiles are cached in `oahu/tools/.tiles`; delete it to refetch. The grid is laid out in
the renderer's own world space so it can be painted back to front without sorting. Heights are exaggerated
2.4 times, which puts Kaala's 1,195 m at about 4.1 world units against the island's 48.8 of width. At true
scale it would be 1.7, and the island reads as a pancake.

Pearl Harbour is the one feature drawn by hand, and `mkterrain.py` says why: the tiles carry real bathymetry
for open ocean, but sheltered and inland water is flattened to a few metres **above** sea level, so the
harbour reads 0 to 10 m, no lower than the coastal plain around it. No threshold separates them, so a
polygon of its lochs is subtracted after sampling. Everything else about the coast and the relief is data.

Original case: [Hawaii Synthetic Grid, 37 Buses](https://electricgrids.engr.tamu.edu/hawaii40/), Texas A&M University Electric Grid Test Case Repository. The case is synthetic and does not represent the actual grid. Substation coordinates are the case's own latitude and longitude. Buses sharing a substation are spread 450 m around its centre so the transformers between voltage levels have length to draw.
