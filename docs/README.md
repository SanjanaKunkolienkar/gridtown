# GridTown developer documentation

A complete technical reference for this repository, written for a developer who has
never seen it before. It is derived from the implementation, not from the existing
prose documentation, and where the two disagree the disagreement is recorded in
[09-discrepancies.md](09-discrepancies.md). The one exception is
[00-file-types.md](00-file-types.md), which assumes no programming at all.

## Contents

| Document | Covers |
| --- | --- |
| [00-file-types.md](00-file-types.md) | What `.html`, `.js` and `.sh` are, for a reader who has never programmed |
| [01-architecture.md](01-architecture.md) | Architecture diagrams, directory layout, module responsibilities, data and execution flow |
| [02-setup.md](02-setup.md) | Requirements, dependencies, build, run, configuration, worked examples |
| [03-reference-oahu.md](03-reference-oahu.md) | Code reference for `oahu/`: every top-level name, parameters, units, returns, side effects |
| [04-reference-town.md](04-reference-town.md) | Code reference for `town/` |
| [05-design.md](05-design.md) | Algorithms, mathematics, data formats, design decisions, assumptions, complexity |
| [06-testing.md](06-testing.md) | How to run the checks, expected output, edge cases, coverage gaps |
| [07-developer-guide.md](07-developer-guide.md) | Extending the software, conventions, debugging, contribution workflow |
| [08-limitations.md](08-limitations.md) | Known limitations, hard-coded assumptions, suspected bugs, technical debt |
| [09-discrepancies.md](09-discrepancies.md) | Where existing docs disagree with the code, and questions for the maintainer |

## How to read this

Two conventions are used throughout.

- **Verified** statements are read directly from the source, or measured by running the
  code. File and line references are given. These are the default; anything without a
  marker is verified.
- **Inferred** statements are marked `**Inferred:**`. They are my reading of intent from
  code structure, comments and commit history, and are not asserted by any artifact in
  the repository. Treat them as hypotheses.

Measurements in these documents were taken against the working tree at commit `c79656a`
on 2026-12-22 by running the four model checks and `wc` over the sources. They will go
stale if the model changes; [06-testing.md](06-testing.md) says how to regenerate them.

---

# 1. Project overview

## 1.1 Purpose and motivation

GridTown is two browser-only interactive explainers of electric power system behaviour,
drawn as isometric dioramas. Each builds into a single self-contained `index.html` with
no package manager, no bundler and no runtime dependency other than a Google Fonts
stylesheet.

The two are independent programs that share no code:

- **`oahu/`** — a nine-step guided lesson for electrical engineering undergraduates on
  line outages and cascading failure, run live on a published synthetic model of Oahu's
  transmission grid, solved with a full AC power flow. This is the primary and more
  recent artifact.
- **`town/`** — the earlier explainer. A fictional 16-substation town with a DC power
  flow, and a richer dynamic model that `oahu/` does not have: per-island frequency with
  inertia, droop governors and AGC, under-frequency load shedding, distance-relay zone 3
  protection and generator trips. Four pre-built scenarios, no lesson.

The stated audience for `oahu/`, from `CLAUDE.md` and the page's own welcome dialog, is a
reader who knows Kirchhoff's current law and Ohm's law and nothing about power systems.

## 1.2 Problems the software solves

**For the reader.** Power system failure is counter-intuitive in a specific way: power
does not travel along a chosen route, it distributes itself over every parallel path
according to the network's impedances, so removing one element changes the loading of
every other element at once. Static diagrams cannot show this. The software lets a reader
remove an element and watch the redistribution, the subsequent overloads, and the
cascade, on a model whose numbers come from a published test case rather than from
invention.

**For the author.** The repository solves a credibility problem that the `town/` model
has and `oahu/` does not. `town/`'s network data is written inline at the top of
`town/engine.js` (`town/engine.js:5-52`) and was invented. There is nothing to validate
it against. `oahu/` runs on the Texas A&M synthetic Hawaii 37-bus case, taken from a
PowerWorld AUX export that carries the case's own solved state, so the solver can be
checked against a known answer (`oahu/tests/acref.js`).

## 1.3 Core capabilities

### `oahu/`

- Full AC power flow, Newton-Raphson in polar form, re-solved whenever anything changes
  (`oahu/engine.js:57`, `acSolve`).
- PQ, PV and slack bus types, with a reactive-limit outer loop that converts a PV bus to
  PQ at its var limit and re-solves (`oahu/engine.js:165-176`).
- Connectivity tracking by union-find; each electrical island picks its own slack and is
  balanced independently (`oahu/engine.js:215`, `islandOf`; `oahu/engine.js:232`,
  `network`).
- Thermal protection: conductor heat relaxes toward the square of loading with a
  per-span time constant, and the branch trips at heat ≥ 1 (`oahu/engine.js:346-357`).
- Undervoltage load shedding when the power flow will not converge, then island blackout
  (`oahu/engine.js:274-290`).
- Static N-1 contingency analysis over all in-service branches (`oahu/engine.js:449`,
  `nMinus1`), with an animated on-map sweep.
- An automatic operator that computes AC sensitivities, ranks generation shifts and load
  shedding, trials the best candidates with full re-solves, and applies the best
  (`oahu/engine.js:392`, `operator`).
- A real 221 × 145 elevation grid of Oahu embedded in the page (`oahu/terrain.js`).
- Isometric canvas renderer with yaw/pitch camera, flat-shaded terrain, props, animated
  conductors, hover readouts and a nine-step lesson (`oahu/ui.js`).
- Snapshot-based undo, a user action log, a model event log, a controls tour and a
  welcome dialog.

### `town/`

- DC power flow (B·θ = P) per island (`town/engine.js:108`, `angles`).
- Per-island frequency dynamics: swing equation on aggregate inertia, 5% droop
  governors, AGC integral action, battery fast response, wind/solar curtailment above
  60.5 Hz (`town/engine.js:196-218`).
- Three-stage under-frequency load shedding, under-frequency and over-speed generator
  trips (`town/engine.js:233-255`).
- Distance-relay zone 3 trip at 1.8× rating, in addition to thermal
  (`town/engine.js:222-231`).
- A DC-sensitivity operator (`town/engine.js:272`).
- Four scenarios, a frequency chart and a bus-angle strip (`town/ui.js:317-326`,
  `town/ui.js:600`).

## 1.4 Scope and limitations

Stated by the implementation and by the `oahu/` About dialog
(`oahu/body.html:283-291`):

- **No frequency model in `oahu/`.** Islands rebalance instantaneously. `town/` has the
  frequency model; `oahu/` does not.
- **No reactive load in `oahu/`.** The source case has unity power factor loads
  throughout. The only reactive sources are generator vars,
  line charging on 77 of 89 branches, and a single 32 MVAr shunt capacitor at the bus
  named Palm. Adding reactive load is explicitly prohibited by `CLAUDE.md` because it
  would destroy the one check that can falsify the solver.
- **Simplified protection.** Thermal only in `oahu/`; thermal plus zone 3 in `town/`. No
  breaker failure, no autoreclosing, no differential or zone 1/2 protection.
- **Compressed time.** Real conductors take minutes to overheat; here it takes seconds
  (`TAU = 11` s in `oahu/engine.js:10`, `TAU = 20` s in `town/engine.js:2`).
- **Substation geography is the case's own.** Since 1.7 the coordinates are the real
  latitudes and longitudes in the AUX's `Substation` block, carried through
  `case.json` and projected by `oahu/tools/mkdata.py:12`. The hand-estimated table
  they replaced was out by a median of 2.7 km and by 9.0 km at Wahiawa. Buses sharing
  a substation are spread 0.45 km around its centre so a transformer between two
  voltage levels has a visible length.
- **Single-machine, single-user.** No server, no persistence beyond `localStorage`, no
  accounts, no multi-user state.
- **Not the real grid.** The case is synthetic: realistic in size and structure, built on
  Oahu's footprint, but not a model of Hawaiian Electric's actual network.

## 1.5 What this software is not

- Not a planning or operations tool. There is no contingency ranking by severity-weighted
  risk, no optimal power flow, no unit commitment, no economic dispatch beyond
  proportional-to-headroom allocation.
- Not a library. Nothing is exported; see [07-developer-guide.md](07-developer-guide.md)
  for why `oahu/engine.js` deliberately contains no module syntax.
- Not tested in the sense of pass/fail assertions. The checks in `tests/` print numbers
  for a human to compare against a calibration table. See
  [06-testing.md](06-testing.md).
