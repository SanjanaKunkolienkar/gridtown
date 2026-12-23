# 6. Testing and validation

[← Index](README.md)

## 7.1 What "testing" means here

There is no test runner, no assertion library and no pass/fail exit code. Every script in
`oahu/tests/` and `town/tests/` prints numbers for a human to read against a calibration
table. A script that throws has failed; a script that completes has produced evidence,
not a verdict.

**Inferred:** the choice follows from the subject. Most of these numbers are not
"correct" or "incorrect" — they are properties of a physical model, and the useful
question is whether they moved, not whether they match a literal. The one exception,
`acref.js`, does have a right answer, and it is the test the author singles out in
`README.md` for exactly that reason.

The practical consequence is that **the calibration table below is the test oracle**. If
you change the engine, re-run everything and diff against it by eye.

## 7.2 How the tests load the engine

None of them `require` the engine. Each reads it as text, rewrites it, and `eval`s it so
the top-level names land in the test's own scope:

```js
// oahu/tests/acref.js, cascade.js, terrain.js
eval(fs.readFileSync(dir + '/engine.js', 'utf8').replace(/^const /gm, 'var '));

// town/tests/t_kcl.js, t_dyn.js
eval(fs.readFileSync(__dirname + '/../engine.js', 'utf8')
      .replace(/\bconst /g, 'var ')
      .replace(/\blet Sref/, 'var Sref'));
```

> **The two regexes are not the same and the difference matters.** `oahu/` uses
> `/^const /gm`, which is anchored to the start of a line, so only top-level declarations
> are rewritten and `const` inside a function body is left alone. `town/` uses
> `/\bconst /g`, which rewrites **every** `const` in the file including block-scoped ones
> inside loops. Both work today, but `town/`'s is the riskier form: converting a
> loop-body `const` to `var` changes its scope and would break any closure captured per
> iteration. See [08-limitations.md](08-limitations.md).

The second `town/` replacement exists because `town/engine.js:131` is a top-level `let`,
and `let` stays trapped inside the `eval` where `var` leaks out.

## 7.3 The checks, and what they produce

All output below was measured on 2026-12-22 against commit `c79656a`.

### `oahu/tests/acref.js` — the one with a right answer

`data.js` carries `REF`, the case's own solved state as PowerWorld reports it. A correct
Newton-Raphson must land back on it.

```
converged yes in 8 iterations, slack Waipahu
max |V| error   5.30e-5 pu   at Kahuku
max angle error 3.90e-3 deg  at Kahuku
max branch P error 5.74e-2 MW at Laie–Wahiawa
max branch Q error 3.98e-2 MVAr
slack injection 373.98 MW, case says 374.00 MW
angle reference offset 2.1066 deg

newSim at 100%: served 1136.3 MW of 1136.3, losses 18.38 MW (case: 18.39)
|V| range 0.9749 to 1.0034
```

**Acceptance:** |V| within 5.3e-5 pu, branch P within 0.06 MW, losses 18.38 against 18.39.
Anything materially worse means the solver or the data extraction has broken.

The angle reference offset is not an error — the reference state uses a different angle
reference bus, so the test removes the mean offset before comparing.

### `oahu/tests/cascade.js 1.0` — N-1 at design demand

```
max base loading 0.80  lowest |V| 0.9749  losses 18.4 MW
N-1 violations 2
  Haleiwa–Wahiawa #1           Haleiwa–Wahiawa #2 1.00
  Haleiwa–Wahiawa #2           Haleiwa–Wahiawa #1 1.00
Haleiwa–Wahiawa #1           out  3 served  98% lowest |V| 0.948
Haleiwa–Wahiawa #2           out  3 served  98% lowest |V| 0.948
```

Two marginal violations: losing either Haleiwa–Wahiawa circuit puts the other at 100.07%,
which rounds to 1.00. The grid is otherwise N-1 secure at 100%. Lowest post-contingency
voltage is 0.9523 pu at Mililani across the whole scan; the per-outage line reports 0.948
for the Haleiwa cases.

### `oahu/tests/cascade.js 1.02` — N-1 at 102%

```
max base loading 0.80  lowest |V| 0.9743  losses 19.0 MW
N-1 violations 8
  Aloha–Aiea                   Flower–Aiea 1.02
  Palm–Volcano                 Lychee–Waimanalo 1.00
  Pearl City–Waipahu #1        Pearl City–Waipahu #2 1.01
  Pearl City–Waipahu #2        Pearl City–Waipahu #1 1.01
  Pearl City–Waipahu #3        Pearl City–Waipahu #1 1.01
  Pearl City–Waipahu #4        Pearl City–Waipahu #1 1.01
  Haleiwa–Wahiawa #1           Haleiwa–Wahiawa #2 1.01
  Haleiwa–Wahiawa #2           Haleiwa–Wahiawa #1 1.01
```

followed by a 150 s dynamic replay of each:

```
Aloha–Aiea                   out  2 served  96% lowest |V| 0.975
Palm–Volcano                 out  2 served  96% lowest |V| 0.976
Pearl City–Waipahu #1        out 16 served  18% lowest |V| 0.986
Pearl City–Waipahu #2        out 16 served  18% lowest |V| 0.986
Pearl City–Waipahu #3        out 16 served  18% lowest |V| 0.986
Pearl City–Waipahu #4        out 16 served  18% lowest |V| 0.986
Haleiwa–Wahiawa #1           out  3 served  98% lowest |V| 0.946
Haleiwa–Wahiawa #2           out  3 served  98% lowest |V| 0.946
```

**This is the lesson's central result.** Any of the four Pearl City–Waipahu circuits
takes the grid from 8 marginal violations to 16 branches out and 18% of demand served.

Two per cent is a deliberately modest overload. The lesson ran at 110% until Dec 2026 and
had to stop: six units of the fleet are out of service in the case, which leaves 188 MW
of dispatchable headroom in total and 29 MW at Kalaeloa once 110% demand is covered, so
no redispatch of any size saves the grid and step 8's exercise has no answer at all. At
102% Kalaeloa still has 66 MW spare and the exercise works. The sharper lesson is the one
that survived: this grid stops being N-1 secure 2% above the demand it was planned for.

### `oahu/tests/cascade.js 1.02 55 0` — the lesson's cascade, no operator

23 events, 15 of them trips, ending:

```
served 18.3% out 16 lowest |V| 0.986
```

The timeline, which the lesson's text depends on:

| t (s) | What |
| --- | --- |
| 1.0 | Pearl City–Waipahu #1 tripped (scheduled) |
| **1.0 → 35.3** | **nothing at all: the three survivors sit at 101% and heat slowly** |
| 35.3, 35.3, 35.4 | The other three Pearl City–Waipahu circuits overheat |
| 44.1 – 45.4 | Aloha–Honolulu #1 and #2, Turtle transformer, Aloha–Surf, Aloha–Wave, Flower–Aiea |
| 45.4, 46.9, 47.4 | UVLS sheds, three times, as Kailua transformers #2 and #1 go |
| 50.1 | Honolulu transformer; grid splits in two; the Honolulu island goes dark |
| **50.1 → 65.9** | **a lull, 15.8 s** |
| 65.9 | Waialua–Waianae |
| **65.9 → 83.1** | **a second lull, 17.2 s** |
| 83.1 | Mililani–Wahiawa |
| 84.1 | Mililani–Hauula; splits again; 41 MW dark |

Total load lost is 947 MW of 1,159 MW.

**The quiet stretches are the most important feature of this test**, and there are three
of them: 34 s before anything happens at all, then 16 s, then 17 s. One per cent over a
limit is a slow overload, and the model is being honest about thermal time constants. It
is also what hid a crash in the event log for a long time: every `logEv` category must
have an entry in `CAT` in `ui.js`, and the category that did not appeared only after a
lull. A browser test that runs step 7 for ten seconds sees nothing whatever. **Run it to
the end.**

Step 7's `done()` requires 6 s of quiet after the last event **and** nothing still over
its limit, so the step completes at about **90.2 s**, not 84.1 s. A lull alone is not the
end, which is exactly why the second condition is there.

### `oahu/tests/cascade.js 1.02 55 1` — the same, with the operator

```
1.0 start    Pearl City–Waipahu #1 line tripped.
     3.0 op       Operator raised Kalaeloa and lowered Waipahu by 40 MW to unload Pearl City–Waipahu #2 (101%).
served 100.0% out 1 lowest |V| 0.974
```

One move, 2 s after the trip, and nothing else happens. This is the counterfactual the
lesson's step 8 is built on, and it independently confirms the manual window: the
operator picks 40 MW, comfortably inside the measured range of about 15 MW and up.

### `oahu/tests/terrain.js`

```
grid 221 x 145, 327 m a cell, 32045 bytes
land 15444 cells (48.2%), highest 1195 m (Kaala is 1220)
31 substations, 0 in water: none
middle of Pearl Harbour is water
```

Four properties: the grid is the expected size, roughly half of it is land, the peak is
near Kaala's real height, no substation has ended up in the sea, and the hand-carved
harbour actually registers as water.

The substation check has already earned its keep. When the hand-estimated coordinates
were replaced with the case's own latitude and longitude, it failed immediately: the real
Ewa Beach sits about a kilometre inside where the hand-drawn harbour outline had put
water. The coordinate is data and the outline is an approximation, so `mkterrain.py`'s
polygon moved, not the substation.

### `town/tests/t_kcl.js`

```
max KCL mismatch MW 9.17e-13 island balance 0.000 gen total 2040.0 served 2040.0
max KCL mismatch MW 5.54e-13 island balance 0.000 gen total 2346.0 served 2346.0
max KCL mismatch MW 2.88e-13 island balance 0.000 -0.000 gen total 1517.2 served 1530.0
```

Three configurations: base, heat wave with one line out, and a double outage that splits
the grid. Residuals at 1e-13 are double-precision round-off, which is the right answer
for a direct solve at this size.

The third row's 12.8 MW gap between `gen total` and `served` is the frequency-dependent
load term, not an imbalance — see [05-design.md §6.2](05-design.md#62-the-dc-power-flow-townenginejs).

### `town/tests/t_dyn.js`

Every single-line outage at two load levels, 150 s each. Calm (90% load, 25% renewable)
is completely uneventful: all 24 outages end `out 1 served 100% fmin 60.00 fmax 60.00`.

Heat (115% load, 15% renewable) produces six consequential outages:

| Line | Name | Branches out | Served | f min | f max |
| --- | --- | --- | --- | --- | --- |
| 1 | Nuclear–Northside | 2 | 100% | 60.00 | 60.00 |
| 2 | North–Data center | **7** | **43%** | 59.10 | **62.06** |
| 8 | Dam–Southside | **9** | **54%** | 59.72 | 60.57 |
| 13 | Central–Downtown | 3 | 76% | 59.55 | 61.24 |
| 20 | Industrial–Steam | 3 | 75% | **58.50** | 60.00 |
| 22 | Peakers–South | 3 | 75% | 58.50 | 60.00 |
| 23 | East–Steam | 3 | 75% | 58.50 | 60.00 |

Line 2 is the one that exercises the most machinery: it drives frequency to 62.06 Hz,
above the 61.5 Hz over-speed threshold, so generator trips fire. Lines 20, 22 and 23
bottom out at exactly 58.50 Hz, which is UFLS stage 3's threshold — shedding catches
them there by construction.

### `town/tests/t_sc.js`

Eight named scenarios. The pair named in `CLAUDE.md` and `README.md`:

```
### heat
     2.0 start  Campus–South line tripped.
served 100% fmin 60.00 fmax 60.00 out 1
### heatop
     2.0 start  Campus–South line tripped.
served 100% fmin 60.00 fmax 60.00 out 1
```

> **These two produce identical output.** `heat` trips line 17 (Campus–South), which
> `t_dyn.js` independently shows is a benign outage at that load — nothing overloads, so
> the operator in `heatop` has nothing to do and never acts. The pair was presumably
> chosen to contrast operator-off against operator-on, and as currently configured it
> demonstrates nothing. A scenario built on line 2, 8 or 13 would. Flagged in
> [09-discrepancies.md](09-discrepancies.md).

## 7.4 Edge cases the tests do reach

| Case | Where |
| --- | --- |
| Radial outage that disconnects a bus | `nMinus1` `split` flag; two such outages at 100% demand |
| Island with no dispatchable generation | `cascade.js 1.02 55 0`, the `dark` events at 50.1 s and 84.1 s |
| Power flow non-convergence | the three `uvls` events in the same run |
| Multiple simultaneous islands | `t_kcl.js` third configuration |
| Island with no synchronous inertia | `t_dyn.js` heat/line 2, where generator trips strip an island |
| UFLS at every stage | `t_dyn.js` lines 20, 22, 23 reach exactly 58.50 Hz |
| Over-speed trip | `t_dyn.js` line 2 reaches 62.06 Hz |
| Operator succeeding | `cascade.js 1.02 55 1` |
| Hand-carved terrain registering as water | `terrain.js` |

## 7.5 Known gaps in coverage

**No automated coverage at all of:**

- **Everything in `ui.js` and `town/ui.js`.** 1,953 lines of rendering, projection,
  hit testing, panels, lesson logic, tour, undo and persistence, with no test of any
  kind. The only checks are manual and in a browser.
- **The data generation tools.** `prep_pw.py`, `prep.py`, `mkdata.py` and `mkterrain.py`
  have no tests of their own. Running both extraction paths and diffing the resulting
  `case.json` is the check that exists in practice, and it is a good one: it is what
  caught the six out-of-service generators and the five misread bus types.
  `terrain.js`'s output is checked by `tests/terrain.js`, but nothing checks `data.js`
  beyond `acref.js` succeeding, and nothing at all checks `prep.py`'s shunt recovery or
  renewable classification logic in isolation.
- **Undo.** The single most intricate piece of UI state logic, and the one whose failure
  mode (a `Float64Array` silently becoming a plain object) would be invisible until
  something read `S.vm[i]` and got `undefined`.
- **`closeLine`.** No test closes a branch. The restoration logic — clearing `dead`,
  resetting `served` to 1 across a whole island, and letting `network()` decide — is
  exercised only by hand.
- **`oahu/`'s operator beyond one scenario.** Only `1.1 / 55 / op=1` is ever run. The
  load-shedding branch of `operator()` (`engine.js:424-436`) may never execute in any
  test.
- **Any load factor other than 1.0, 1.02 and the two `town/` levels.** The demand slider
  ranges 0.80–1.06.
- **The `quiet` parameter of `network()`.** Nothing passes it.
- **`town/`'s battery, AGC and hydro paths individually.** They run inside `t_dyn.js` but
  nothing isolates or asserts their behaviour.

**Structural gaps:**

- No test fails. A regression that changes a number is only caught if a human notices,
  and the numbers are not stored in the repository in machine-readable form — they live
  in prose in `CLAUDE.md` and in this file.
- `cascade.js` has no argument validation. An out-of-range line index throws from inside
  `tripLine` with no useful message.
- `t_sc.js` has no scenario-name validation. A typo throws `TypeError: Cannot read
  properties of undefined`.
- Nothing checks that `index.html` is in sync with its parts. A committed `index.html`
  built from stale sources would go unnoticed.

## 7.6 Browser checks

There is no automated browser suite in the repository, by design — `CLAUDE.md` says to
keep Playwright **out of the repo** (there is no `package.json`), install it in a scratch
folder, and drive the Chrome already on the machine with
`chromium.launch({ channel: 'chrome' })`.

Build with `DEBUG=1 sh oahu/build.sh` to get `window.__gt`, then load
`file:///.../oahu/index.html`.

The checklist, assembled from `CLAUDE.md` and from what the code actually requires:

1. **Close the welcome dialog first.** It opens by itself on a fresh profile and is
   modal, so every test needs
   `const h = document.getElementById('hello'); if (h && h.open) h.close();`
   A test that wants the tour clicks `#helloTour` instead; the tour no longer opens on
   its own.
2. **Check light and dark.** `document.documentElement.dataset.theme = 'dark'`; a
   `MutationObserver` repaints.
3. **Check a 420 px wide phone layout.** Below 900 px the side panel moves under the map
   and the two-part split turns off.
4. **To select something on the map,** click the canvas at
   `toScr(iso(x, y))` plus the canvas origin. Selection happens on `pointerup` and only
   if the pointer moved 4 px or less. `hit()` answers lines before substations, so a
   click at a substation centre usually lands on a line that terminates there — try a
   ring of offsets around it.
5. **Run the step 7 cascade to the end, not a few seconds.** See §7.3.
6. **Watch for page errors.** The page has no error boundary; an exception inside
   `frame()` stops the animation loop permanently and the page simply freezes with no
   message.

## 7.7 Regenerating the calibration

```sh
node oahu/tests/acref.js
node oahu/tests/cascade.js 1.0
node oahu/tests/cascade.js 1.02
node oahu/tests/cascade.js 1.02 55 0
node oahu/tests/cascade.js 1.02 55 1
node oahu/tests/terrain.js
node town/tests/t_kcl.js
node town/tests/t_dyn.js
node town/tests/t_sc.js calmSteam normSteam windySteam normNuc1 windyNuc1 storm heat heatop
```

Expect `cascade.js 1.02` to take the longest — it runs 89 contingency solves and then a
150 s dynamic replay for each of the 11 violations.

If any figure moves, update this file, the calibration list in `CLAUDE.md`, and any
figure `ARCHITECTURE.md` quotes.
