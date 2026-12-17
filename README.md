# GridTown

Interactive, browser-only explainers of power grid behavior, drawn as isometric dioramas. Each one is a single self-contained `index.html` with no build tools or dependencies beyond Google Fonts.

## `oahu/`: one tripped line, one blackout (undergraduate lesson)

A 10-step guided lesson for ECE undergraduates on line outages and cascading failures, run live on the Texas A&M **Hawaii Synthetic Grid, 37 buses** (Oahu).

1. Meet the grid
2. Power splits like current (current-divider widget)
3. Every line has a limit
4. Trip a line: the flow has to go somewhere
5. N-1: check every outage before it happens (animated contingency sweep)
6. A hot evening (110% demand breaks N-1 security)
7. Watch the cascade (Pearl City–Waipahu, 1 outage becomes 13, 671 MW lost)
8. Stop it in time (shift generation from Waipahu to Kalaeloa)
9. Check yourself (quiz)
10. Explore on your own

The map can be rotated, tilted and switched to a top-down view.

## `town/`: GridTown, a fictional 16-substation town

The first version: a made-up town with a DC power flow, island frequency dynamics (inertia, droop governors, AGC), thermal and distance-relay trips, under-frequency load shedding, and an operator who redispatches with PTDFs. Four scenarios: calm afternoon, heat wave, big plant trip, storm at the nuclear plant.

## Working on it

Edit the parts, then rebuild the page:

```sh
oahu/build.sh            # writes oahu/index.html
DEBUG=1 oahu/build.sh    # adds a window.__gt hook for browser tests
town/build.sh            # writes town/index.html
```

Open `index.html` in a browser to run it.

Model checks (Node):

```sh
node oahu/tests/cascade.js 1.0        # N-1 scan at 100% demand (expect 0 violations)
node oahu/tests/cascade.js 1.1        # N-1 scan at 110% and the cascade each violation causes
node oahu/tests/cascade.js 1.1 55 0   # the lesson's cascade: Pearl City–Waipahu #1, no operator
node oahu/tests/cascade.js 1.1 55 1   # same, with the operator
node town/tests/t_kcl.js              # Kirchhoff check on the town model
```

## Data

`oahu/data.js` is generated from the GridKit copy of the case (`cases/OptimalPowerFlow/Hawaii` and `cases/PhasorDynamics/Hawaii` in [ORNL/GridKit](https://github.com/ORNL/GridKit)):

```sh
git clone --depth 1 https://github.com/ORNL/GridKit.git
GRIDKIT_CASES=GridKit/cases python3 oahu/tools/prep.py     # dispatch and AC flows -> tools/case.json
GRIDKIT_CASES=GridKit/cases python3 oahu/tools/mkdata.py   # -> oahu/data.js
GRIDKIT_CASES=GridKit/cases python3 oahu/tools/dc.py       # DC vs AC check and N-1 by demand level
```

Original case: [Hawaii Synthetic Grid, 37 Buses](https://electricgrids.engr.tamu.edu/hawaii40/), Texas A&M University Electric Grid Test Case Repository. The case is synthetic and does not represent the actual grid. Substation coordinates are approximate: buses named after Oahu towns sit near those towns, and the fictional names were placed in the Honolulu area by connectivity.
