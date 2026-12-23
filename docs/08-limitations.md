# 8. Known limitations and technical debt

[← Index](README.md)

Items are grouped and each is marked **verified** (read from the source or measured) or
**inferred**. Severity is my judgement: *blocking* would stop a new developer, *moderate*
costs time or correctness, *minor* is tidiness.

---

## 9.1 Suspected bugs

### B1. The `oahu/` operator checks headroom against `S.G`, not `S.gset`

**Verified.** Severity: moderate.

`oahu/engine.js:417` filters candidate generation shifts with:

```js
if (G0[u] + mw > BUSES[u].pmax || S.gset[d] < mw) continue;
```

`G0` is `S.G.slice()` and `S.G` is `gset + ren`, so the up-side test includes renewable
output while the down-side test correctly uses `S.gset`. The move that is eventually
applied writes `S.gset[best.u] += best.mw` (`engine.js:439`).

This is exactly the anti-pattern `CLAUDE.md` warns against in prose
("never `pmax − S.G`"), present in the engine. Waipahu is the only bus with both
dispatchable and renewable generation, and it carries 61 MW of renewables, so the
operator sees 61 MW less headroom there than exists.

The error is **conservative** — it suppresses legal moves rather than producing illegal
ones — which is presumably why it has gone unnoticed. The operator still saves the step 7
cascade (`cascade.js 1.02 55 1` shifts 40 MW and holds everything).

*Suggested fix:* use `S.gset[u] + mw > BUSES[u].pmax`. This changes operator behaviour, so
re-run the full calibration afterwards.

### B2. `town/ui.js` crashes on an unknown event category

**Verified.** Severity: moderate.

`town/ui.js:638` indexes `CAT[e.cat][1]` with no guard. `oahu/ui.js:698` has `catOf`
falling back to `['Event', '#46555a']`. The fallback was added to `oahu/` after a crash
that hid in the step 7 cascade's 25-second lull; it was never ported to `town/`.

### B3. `town/engine.js`: an island with no synchronous inertia reports zero flows

**Verified.** Severity: moderate, possibly intentional.

`town/engine.js:150` is `if (!hs) continue;`, which skips the angle solve for an island
with no synchronous machine. Since `th` was freshly zeroed at the top of `network()`,
every branch in that island then computes a flow of exactly zero.

The island is usually killed by `step()` on the same tick (`engine.js:181-194`), so the
state is transient. But `network()` is also callable directly — `town/ui.js:593` does
exactly that after a user trip — and in that window an island with only wind, solar and
battery shows no flows at all.

**Inferred:** the guard exists because the inertia-sharing formula on line 146 divides by
`hs`. A cleaner fix would be to solve the angles anyway and only skip the sharing.

### B4. `nMinus1`, `contFlows` and `outage` leave a branch open if they throw

**Verified.** Severity: minor.

All three use the pattern `S.line[k].on = 0; ... ; S.line[k].on = was;` with no
`try`/`finally`. An exception from `acSolve` or `islandOf` mid-loop would leave the
simulation with a phantom outage. No exception path is currently reachable, so this is
latent.

### B5. `dispatch()` divides by zero if nothing has headroom

**Verified.** Severity: minor, not reachable with shipped data.

`oahu/engine.js:209-210`: `const H = head.reduce(...)` then
`S.gset = BUSES.map((b, i) => b.gen + head[i] / H * extra)`.
With every plant at `pmax`, `H` is 0 and every `gset` becomes `NaN`, which propagates
silently through the entire solve. The shipped case has 1,136 MW of load against
substantially more `pmax`, and the UI caps demand at 106%, so it cannot happen today.
Dispatchable headroom first reaches zero at about 118% demand, which the slider no
longer reaches.

### B6. The `structuredClone` fallback would silently corrupt undo

**Verified.** Severity: minor today, latent.

`oahu/ui.js:434` falls back to `JSON.parse(JSON.stringify(S))` where `structuredClone` is
unavailable. `S.vm`, `S.th` and `S.qg` are `Float64Array`s, which JSON round-trips into
plain objects with string keys. Indexing still *appears* to work (`obj[3]` finds `"3"`),
but `.fill()`, `.slice()` and anything type-aware would break, and the arrays would no
longer be the right length-bearing type.

Every current target has `structuredClone`, so the branch is dead. It is worse than no
fallback, because it fails quietly.

---

## 9.2 Hard-coded assumptions

### H1. Substation coordinates — **resolved in 1.7**

Until Dec 2026 this was a 37-entry `LL` dictionary of lat/lon pairs in `mkdata.py`,
written by hand, with some positions invented outright. Measured against the case's real
coordinates it was a median of 2.7 km out, a mean of 3.2, and 9.0 km at Wahiawa.

`mkdata.py` now reads `lonlat` and `subnum` from `case.json`, which carries the case's
own substation latitude and longitude. One assumption remains, and it is small: every bus
of a substation shares one coordinate, so the transformer between two voltage levels
would have zero length and draw as a dot. `SPREAD` puts a substation's buses on a 450 m
circle around its real centre, highest voltage first, leaving the centre itself exactly
where the case puts it.

### H2. Fuel type (`oahu/tools/mkdata.py`)

`fuel` is a hand-written dict of six entries keyed by 1-based bus number, and it is the
one piece of invented data left in the pipeline. The case genuinely carries no fuel
information: `FuelTypeCode` and `UnitTypeCode` are `"UN"` on all 45 units and no fuel
string appears anywhere in the `.pwb`, so SimAuto would return `"UN"` as well. The six
entries map the synthetic plants onto the real Oahu fleet by name and size. It drives
both the display label and which prop `ui.js` draws.

`renk`, which marks wind against solar, is **not** invented. The PSCAD model shipped with
the case puts REGCA/REECA/REPCA inverter models on exactly the nine units the pipeline
classifies as renewable, which is independent confirmation of the split; only the choice
between wind and solar at a given site is annotation.

### H3. Pearl Harbour (`oahu/tools/mkterrain.py:184-188`)

A 14-point polygon of lon/lat, carved by hand, subtracted after sampling. This is the
only hand-drawn thing about the island, and `mkterrain.py` explains why: the tiles carry
real bathymetry for open ocean but flatten sheltered water to a few metres **above** sea
level, so the harbour reads 0–10 m, no lower than the plain around it, and no threshold
can separate them. Unavoidable given the data source, but it does not generalise to
another island.

### H4. The entire `town/` network

`town/engine.js:5-52`. 16 buses, 24 branches, 8 generators and 6 loads, all literals.
Branch reactance is `0.0016 × drawn distance`, which ties the electrical model to where
the icons were placed on the map. There is no source and nothing to validate against.

### H5. Name-based lookups in `oahu/ui.js`

Several places find things by string:

- `URBAN = ['Honolulu', 'Surf', 'Mahalo', 'Flower']` selects which districts get dense
  buildings.
- `plant(s)` switches geometry on the substation name.
- `KAL`, `WAI` and `PCW` are resolved with `BUSES.findIndex(b => b.n === '...')`.

Renaming a bus in `mkdata.py` breaks these with no error — the `findIndex` returns `-1`
and `S.gset[-1]` silently does nothing.

### H6. Lesson step 8 hard-codes `line: 55`

`oahu/ui.js:888`. If the case's branch ordering ever changes, step 8 trips the wrong line
and the lesson's text becomes false.

### H7. Legend geometry

`oahu/body.html:47` and `:77` hard-code the five `loadColor` stop positions as 0, 48, 68,
80 and 100 per cent, in two places, with no reference back to the function.

### H8. Terrain encoding ceiling

`STEP = 5` metres with one byte gives a maximum representable height of 1,270 m. Kaala at
1,220 m fits. Any terrain above 1,270 m would clip silently.

---

## 9.3 Dead code and unused state

All **verified** by grep across both source files. All **minor**.

| Item | Where | Status |
| --- | --- | --- |
| `VMIN`, `VMAX` | `oahu/engine.js:28` | Declared, never used |
| `S.bus[i].short` | `oahu/engine.js:197` | Initialised to 0, never read or written again |
| `S.line[i].tt` | `oahu/engine.js` | Written by `tripLine` and `closeLine`, never read |
| `S.base` | `oahu/engine.js:202` | Written, never read |
| `S.nEv` | `oahu/engine.js:313` | Incremented, never read in `oahu/` (it *is* read in `town/`) |
| `I.it` | `oahu/engine.js` | Set on each island, never read |
| `gridtown-oahu-tour` | `oahu/ui.js:1148` | Written to `localStorage`, never read back |
| `S.short`, `S.base`, `S.ofT` | `town/engine.js` | Written, never read |
| `line[i].tt`, `gen[i].tt` | `town/engine.js` | Written, never read |
| `S.bus[i].th` | `town/engine.js:61` | Initialised, never used; angles live in `S.th` |
| `oahu/tools/dc.py` | | Superseded by the AC engine; nothing depends on it |

---

## 9.4 Technical debt

### D1. `angles()` reads a module-level global (`town/engine.js:114`)

**Verified.** Severity: moderate. The single worst piece of coupling in the repository.

`angles(buses, P)` tests `Sref.line[i].on` rather than taking the simulation as a
parameter. Every caller must set `Sref = S` first. Two engine functions do it; so does
`town/ui.js:580`, by hand, inside a UI helper. Forget it and `angles()` either throws on
`null` or silently solves against a stale network.

It also makes `angles()` untestable in isolation and makes the function's signature a
lie.

*Fix:* take `S` as a parameter. Three call sites, mechanical change — but `Sref` is also
the `let` that forces the second `.replace()` in every town test, so removing it would
simplify the test harness too.

### D2. The two test harnesses rewrite `const` differently

**Verified.** Severity: minor, latent.

`oahu/` uses `/^const /gm` — line-anchored, so only top-level declarations change.
`town/` uses `/\bconst /g` — every `const` in the file, including block-scoped ones inside
loops. Converting a loop-body `const` to `var` changes its scope; if a town engine
function ever captures a loop variable in a closure, the test build and the browser build
would behave differently. Align `town/` on the `oahu/` form.

### D3. Per-iteration allocation in `acSolve`

**Verified.** Severity: minor at 37 buses, blocking at scale.

`oahu/engine.js:128` allocates a fresh `Array.from({length: m}, () => new Float64Array(m+1))`
on every inner Newton iteration. A single `nMinus1` is 89 solves × ~8 iterations × 8
possible outer passes of short-lived typed arrays. Hoisting the buffer out of the loop is
contained and would be the easiest performance win.

### D4. Dense O(m³) linear algebra

**Verified.** Severity: fine today, blocking beyond ~100 buses.

See [05-design.md §6.10](05-design.md#610-complexity-and-performance). At 37 buses a solve
is sub-millisecond. At 300 buses the same code would be roughly 600× slower per
iteration, which would make `nMinus1` take seconds and the N-1 sweep unusable. Sparse LU
with a fill-reducing ordering is the standard answer.

### D5. `islandOf` allocates on every call

**Verified.** Severity: minor.

Nine call sites, several inside loops. Each call builds a fresh array of arrays plus a
`Set` per island. Could be cached and invalidated on a topology change; nothing currently
does.

### D6. Two independent copies of `loadColor`

**Verified.** Severity: minor.

`oahu/ui.js:487` and `town/ui.js:378` are byte-identical in their stops. There is no
shared file and the repository is explicit that the two explainers share no code, so this
is accepted duplication rather than an oversight — but a change to one will not reach
the other.

### D7. `town/` was not kept in step with `oahu/`

**Verified.** Severity: moderate, and the largest single body of debt.

Improvements made in `oahu/` and never ported:

| In `oahu/` | In `town/` |
| --- | --- |
| Event-category fallback (`catOf`) | Still crashes (B2) |
| Run/Pause/Speed removed as pedagogically harmful | Still present (`SPEEDS`, `running`, `stepping`) |
| Undo with snapshots, Ctrl+Z | None |
| An action log distinct from the event log | One log only |
| `DEBUG=1` hook in `build.sh` | No hook, so no browser testing |
| `closeLine` — put a branch back in service | Trip only, no restore |
| Guided lesson, tour, welcome card | Scenario chips only |
| Per-span τ scatter | One τ for all spans |

`town/` is still shipped and still linked from `README.md`. Either it is maintained or it
is archived; at present it is neither.

### D8. No test touches any UI code

**Verified.** Severity: moderate. 1,953 lines of `ui.js` across the two explainers with no
automated check of any kind. See [06-testing.md §7.5](06-testing.md#75-known-gaps-in-coverage).

### D9. `oahu/tools/mkterrain.py` binds the name `cell` twice

**Verified.** Severity: minor.

Line 132 computes `cell = math.sqrt(span_x * span_y / CELLS)`, a float. Line 139 defines
`def cell(x, y)`, shadowing it. The float is fully consumed before the function is
defined, so the script is correct, but reading it is needlessly confusing.

### D10. `.gitignore` has a bare `*.png`

**Verified.** Severity: minor.

Combined with the explicit `oahu/tools/.tiles/` entry, the global `*.png` means any PNG
anywhere — a screenshot, a diagram, a future asset — is silently ignored. Narrowing it to
`oahu/tools/.tiles/*.png` would be safer.

### D11. No error boundary in the page

**Verified.** Severity: moderate for a published artifact.

An exception inside `frame()` stops `requestAnimationFrame` permanently. The page freezes
with the last rendered frame on screen and no message. A `try`/`catch` around the frame
body that surfaced a banner would turn a silent freeze into a reportable failure.

### D12. No `CONTRIBUTING.md`, no CI, no automated anything

**Verified.** Severity: minor for a single-author project, blocking for a second
contributor. There is no check that `index.html` matches its parts, no check that the
calibration still holds, and no machine-readable record of expected test output.

---

## 9.5 Scalability

| Dimension | Current | Where it breaks |
| --- | --- | --- |
| Buses | 37 | ~100–300, on dense O(m³) solves (D4) |
| Branches | 89 | `nMinus1` is O(b) solves, so it scales as b × m³ |
| Terrain cells | 32,045 | Frame time, not bytes: 64,000 costs 19 ms of a 27 ms frame |
| Page size | 189 KB | No hard limit, but terrain is 43 KB of it and scales linearly with cells |
| Undo depth | 24 snapshots | Each is a full clone of `S`; a few kB each, so not a constraint |
| Event log | Unbounded | `S.events` never truncates. A very long session grows without limit; `logView` re-renders the whole list whenever the count changes. |
| Action log | 60 entries | Capped by `ACTMAX` |
| `town/` history | 2,000 points | Trimmed 500 at a time in the frame loop |

The event log is the only genuinely unbounded structure. It is not a practical problem
for a lesson that takes 20 minutes, but a kiosk left running would grow it indefinitely,
and `logView` rebuilds `innerHTML` for the entire list on every change.

---

## 9.6 Incomplete features

Nothing in the repository is half-built. The gaps are all *absent* features rather than
unfinished ones:

- `town/` has no lesson and no undo.
- `oahu/` has no frequency model, no generator trips and no distance protection — all of
  which `town/` has. Neither is a superset of the other.
- There is no way to restore shed load in either model short of resetting.
- `closeLine` exists in `oahu/` but has no counterpart for generators, because `oahu/`
  has no generator trip.

---

## 9.7 Open items already tracked in `CHANGELOG.md`

`CHANGELOG.md` carries two **Known gaps** lists, under version 1.3 (line 90) and version
1.2 (line 193). Their contents are not repeated here, but note that the repository's own
convention is to take an item out when it is fixed and fold it into the entry that fixed
it — so items still present in either list are still open. Having two separate lists at
two versions makes it easy to read only the newer one and miss five open pedagogical
gaps recorded under 1.2.
