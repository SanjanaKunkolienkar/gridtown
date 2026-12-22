# 4. Code reference: `oahu/`

[← Index](README.md)

There are no classes anywhere in this repository. Everything is a top-level function,
`const` or `let` inside one shared block scope. This reference covers every top-level
name that another module or a test could reasonably use.

Units are stated explicitly because the code mixes three conventions: **per unit** on a
100 MVA base inside `acSolve`, **MW/MVAr/MVA** everywhere else, and **world units** in
the renderer.

---

## 4.1 `data.js` — generated data

### `BUSES: Array<Bus>`

37 entries, indexed 0-based. The index is the canonical bus id used by every other
structure.

| Field | Type | Unit | Meaning |
| --- | --- | --- | --- |
| `n` | string | — | Substation name, title-cased, voltage suffix stripped. **Not unique**: several buses share a name at different voltages. |
| `kv` | 138 or 69 | kV | Nominal voltage level |
| `e`, `nn` | number | km | East and north of a reference point off Oahu (`lon0 = -157.97`, `lat0 = 21.47`) |
| `load` | number | MW | Demand at the case's own peak. Scaled by `S.cfg.load`. |
| `gen` | number | MW | Dispatchable generation in the case's own solved state |
| `pmax` | number | MW | Dispatchable capability ceiling. `0` means not a dispatchable plant. |
| `ren` | number | MW | Renewable output in the solved state |
| `renCap` | number | MW | Renewable nameplate. `0` means no wind or solar here. |
| `qg` | number | MVAr | Reactive output in the solved state. Used as the scheduled Q for PQ buses. |
| `sh` | number | MVAr at 1.0 pu | Shunt capacitor. Non-zero only at Palm (32 MVAr). |
| `vs` | number | pu | Voltage setpoint; PV buses hold this |
| `qmin`, `qmax` | number | MVAr | Machine reactive limits |
| `bt` | 0, 1, 2 | — | Bus type: 0 PQ, 1 PV, 2 slack |
| `fuel` | string | — | `''`, `'oil'`, `'coal'` or `'bio'`. Display only. |
| `rk` | string | — | `''`, `'wind'` or `'solar'`. Display only, and selects the prop drawn. |

### `BR: Array<[a, b, r, x, bc, rate]>`

89 entries. Positional, not named.

| Position | Unit | Meaning |
| --- | --- | --- |
| `a`, `b` | — | Bus indices at each end |
| `r`, `x` | pu on 100 MVA | Series resistance and reactance |
| `bc` | pu | Total line charging susceptance. Half is applied at each end. 77 of 89 are non-zero. |
| `rate` | MVA | Thermal rating. **The limit everything is measured against.** |

### `REF: {vm, ang, p, q}`

the case's own solved state, carried so the engine can check itself. `vm` in pu, `ang` in
**degrees**, `p` and `q` the sending-end branch flows in MW and MVAr. Used only by
`tests/acref.js`; the page never reads it.

> The reference angles use a different angle reference bus from the solver's, so
> `acref.js` removes the mean offset before comparing (`acref.js:19`).

---

## 4.2 `terrain.js` — generated heightfield

### `TERRAIN: {nx, ny, x0, y0, dx, dy, step, d}`

| Field | Type | Meaning |
| --- | --- | --- |
| `nx`, `ny` | int | Grid dimensions. Currently 221 × 145 = 32,045 cells. |
| `x0`, `y0` | number | World-space origin of cell (0, 0) |
| `dx`, `dy` | number | Cell size in world units. One world unit is √2 × 1000 m of ground, so `dx × √2 × 1000` ≈ 327 m. |
| `step` | int | Metres per stored level. Currently 5. |
| `d` | string | base64 of `nx × ny` bytes. `0` means sea; otherwise height in metres is `(byte − 1) × step`. |

Maximum representable height is `(255 − 1) × 5 = 1270` m. Oahu's highest point, Kaala at
1,220 m, fits with room to spare, so the encoding does not clip here — but it would clip
on any island above 1,270 m without a change to `STEP`.

---

## 4.3 `engine.js` — the model

### Constants

| Name | Value | Unit | Meaning |
| --- | --- | --- | --- |
| `BASE` | 100 | MVA | Per-unit power base |
| `TAU` | 11 | s | Nominal thermal time constant |
| `NB` | 37 | — | `BUSES.length` |
| `TOTAL` | 1136.3 | MW | Sum of all `BUSES[i].load` |
| `VMIN`, `VMAX` | 0.9, 1.1 | pu | **Declared at `engine.js:28` and never used anywhere.** Dead code. |

### `LINES: Array<Line>`

Built from `BR` at load (`engine.js:12-25`). 89 entries, index-aligned with `BR` and with
`S.line`.

| Field | Type | Unit | Derivation |
| --- | --- | --- | --- |
| `a`, `b`, `r`, `x`, `bc`, `rate` | | | Copied from `BR` |
| `xf` | boolean | — | True when both ends share a substation name, i.e. this branch is a transformer |
| `n` | string | — | `"A–B"`, or `"A transformer"` when `xf`, plus `" #k"` when parallel circuits exist |
| `nc` | int | — | How many circuits share these two ends |
| `ci` | int | — | This circuit's index among its siblings, 0-based. Used for drawing them side by side. |
| `kv` | 138 or 69 | kV | `min(kv at each end)` |
| `tau` | 8.8 … 12.0 | s | `TAU × (0.8 + ((i × 7919) mod 13) / 30)`. Deterministic pseudo-scatter so spans do not all trip together. |
| `gs`, `bs` | pu | — | Series admittance: `gs = r/(r²+x²)`, `bs = −x/(r²+x²)` |

### `clamp(v, lo, hi) -> number`

`engine.js:27`. Ordinary clamp. **Also used extensively by `ui.js`** (20 references), so
it is part of the cross-module contract even though it looks like a local helper.

---

### `solveLin(A, m) -> Float64Array | null`

`engine.js:31`.

Dense Gaussian elimination with partial pivoting on an augmented system.

| Parameter | Type | Meaning |
| --- | --- | --- |
| `A` | `Array<Float64Array>` | `m` rows, each of length `m + 1`. Column `m` is the right-hand side. |
| `m` | int | System order |

**Returns** the solution vector, or `null` if any pivot or diagonal falls below `1e-12`
in magnitude (singular).

**Side effects:** destroys `A` in place, including row swaps.

**Complexity:** O(m³) time, O(m²) space (caller-allocated).

---

### `acSolve(S, buses, Psch, Qsch, warm, skip) -> Result`

`engine.js:57`. The power flow. Newton-Raphson in polar form with a reactive-limit outer
loop.

| Parameter | Type | Unit | Meaning |
| --- | --- | --- | --- |
| `S` | state | — | Read only for `S.line[k].on` |
| `buses` | `int[]` | — | Global bus indices forming one island. Must be connected. |
| `Psch` | `number[]` | MW | Scheduled real injection, indexed by **global** bus index |
| `Qsch` | `number[]` | MVAr | Scheduled reactive injection, global index |
| `warm` | `{vm, th}` or null | pu, rad | Starting point. A `vm` of 0.2 or less is treated as absent. |
| `skip` | int or undefined | — | A branch index to treat as open without mutating `S` |

**Returns:**

| Field | Type | Unit | Meaning |
| --- | --- | --- | --- |
| `ok` | 0 or 1 | — | Converged |
| `vm` | `Float64Array(NB)` | pu | Voltage magnitude, global index. Zero outside `buses`. |
| `th` | `Float64Array(NB)` | **radians** | Voltage angle, global index |
| `qg` | `Float64Array(NB)` | MVAr | Reactive output attributable to machines |
| `slack` | int | — | Which bus carried the balance, or `-1` |
| `it` | int | — | Total inner iterations across all outer passes |
| `pslack` | number | MW | Real injection at the slack bus; `0` when not converged |
| `dark` | 1, optional | — | Present only when the island had no generation at all |

**Behaviour notes:**

- **Slack selection.** The case's own slack (`bt === 2`) if it is in this island,
  otherwise the bus with the largest `pmax`. With no generation at all, returns
  `{ok: 0, dark: 1}`.
- **Trivial island.** Fewer than two buses returns `ok: 1` immediately with flat voltage.
- **PV classification** (`engine.js:94`) requires all three of: not the slack, `bt >= 1`,
  and `pmax > 0`. A bus with `bt === 1` but no dispatchable capability is therefore
  treated as PQ.
- **Convergence tolerance** is `1e-10` pu on the worst mismatch (`engine.js:127`), i.e. 1e-8 MW.
- **Divergence guards:** the inner loop aborts if `solveLin` returns null, or if any
  voltage leaves `(0.25, 2.5)` pu.
- **Iteration caps:** 25 inner (`engine.js:113`), 8 outer (`engine.js:112`).
- **Shunts** are added to the diagonal of B as `BUSES[i].sh / BASE` (`engine.js:75`).

**Side effects:** none on `S`. Allocates `O(n²)` for the admittance arrays and
`O(m²)` for the Jacobian on every inner iteration — see
[05-design.md](05-design.md) on allocation pressure.

---

### `branchFlow(vm, th, k) -> {p, q, s}`

`engine.js:184`. Sending-end complex power on branch `k`, from the `a` end.

| Returns | Unit | Meaning |
| --- | --- | --- |
| `p` | MW | Real power, signed. Positive means flowing from `a` to `b`. |
| `q` | MVAr | Reactive power, signed |
| `s` | MVA | `hypot(p, q)`, always positive |

Returns all zeros when either end has `vm <= 0.2`, which is how de-energized branches are
detected.

> **`s` is the only correct quantity for loading.** `S.line[i].mva / LINES[i].rate` is
> the loading; `S.line[i].flow` is `p` and is for display only. `CLAUDE.md` states this
> as a rule and it is easy to get wrong because `flow` is the more natural-looking field.

---

### `newSim(cfg) -> S`

`engine.js:193`. Builds a fresh simulation state and solves it once.

**Parameters:** see [02-setup.md §3.7](02-setup.md#37-configuration-options).

**Returns** the state object `S`:

| Field | Type | Unit | Meaning |
| --- | --- | --- | --- |
| `t` | number | s | Simulated time |
| `cfg` | object | — | The config as passed. `cfg.op` is mutated live by the UI. |
| `events` | `Event[]` | — | Append-only model log |
| `nEv` | int | — | Event counter. **Incremented and never read in `oahu/`.** |
| `lastEv` | number | s | Time of the most recent event; `-99` initially |
| `opT` | number | s | Operator cooldown accumulator |
| `nIsl` | int | — | Island count at the last check, for detecting splits |
| `lossFrac` | number | fraction | Loss allowance fed forward between solves. Starts 0.016, clamped `[0, 0.25]`. |
| `sched` | array | — | Shallow copies of `cfg.sched`, each gaining a `done` flag |
| `bus[i]` | object | — | `{dead, served, short}` — see below |
| `line[i]` | object | — | `{on, heat, flow, q, mva, why, tt}` — see below |
| `gset[i]` | number | MW | Dispatchable setpoint. Set by `dispatch()`, edited by the step 8 slider and the operator. |
| `ren[i]` | number | MW | Renewable output. Curtailed only on surplus. |
| `G[i]` | number | MW | Total generation actually injected: `gset + ren`, plus the slack correction |
| `P[i]`, `Q[i]` | number | MW, MVAr | Scheduled injections from the last solve |
| `vm[i]`, `th[i]` | number | pu, rad | Solved voltage |
| `qg[i]` | number | MVAr | Solved machine reactive output |
| `isl` | array | — | Islands from the last solve, each `{buses, set, load, slack, it, loss}` |
| `loss` | number | MW | Total losses across all islands |
| `base` | `number[]` | MW | Branch flows at t = 0. **Written and never read.** |

`S.bus[i]`:

| Field | Meaning |
| --- | --- |
| `dead` | 0 or 1. The bus is de-energized; its load contributes nothing and it is excluded from solves. |
| `served` | 0…1. Fraction of this bus's demand still connected. Reduced by shedding, restored to 1 by `closeLine`. |
| `short` | **Initialised to 0 and never read or written again.** Dead field. |

`S.line[i]`:

| Field | Unit | Meaning |
| --- | --- | --- |
| `on` | — | 1 in service, 0 open |
| `heat` | — | 0…∞. Trips at ≥ 1. Reset to 0 on both trip and close. |
| `flow` | MW | Real power, signed, display only |
| `q` | MVAr | Reactive power, signed |
| `mva` | MVA | Apparent power. **Divide by `rate` for loading.** |
| `why` | string | Human-readable trip reason |
| `tt` | s | Time of the last trip or close. **Written and never read.** |
| `before` | `number[]` or null | Branch flows immediately before this branch opened. Used by the panel. |
| `lost` | MW | What this branch was carrying when it opened |

**Side effects:** calls `dispatch(S)` then `network(S)`, which logs events; then seeds
`heat` to the steady-state value `L²` so a line already at its limit does not need to
warm up from cold.

---

### `dispatch(S) -> void`

`engine.js:206`. Sets `S.gset` and `S.ren` from the case plus the load multiplier.

Extra demand above the case's own peak, `TOTAL × (λ − 1)`, is allocated to dispatchable
plants **in proportion to their remaining headroom** `max(0, pmax − gen)`.

**Side effects:** overwrites `S.gset` and `S.ren` wholesale. Any manual shift applied to
`S.gset` is lost. This is why the lesson's step 8 slider edits `S.gset` and calls
`network(S)` rather than `reset()`.

> Division by zero: if no bus has headroom, `H` is 0 and every `gset` becomes `NaN`. Not
> reachable with the shipped data.

---

### `demand(S, i) -> number`

`engine.js:213`. `BUSES[i].load × S.cfg.load`, in MW. Gross demand before shedding. For
served demand multiply by `S.bus[i].served` and check `S.bus[i].dead`.

---

### `islandOf(S) -> Island[]`

`engine.js:215`. Union-find over the in-service branches, with path compression.

**Returns** one entry per connected component: `{buses: int[], set: Set<int>}`. Islands
containing only dead buses are still returned.

**Complexity:** near-linear, O((NB + nBranches)·α). Called very often — `network`,
`tripLine`, `closeLine`, `operator`, `trial`, `nMinus1`, `contFlows`, `outage` and
`siteBeyond` each call it at least once — so it allocates a fresh array and `Set` per
call. See [08-limitations.md](08-limitations.md).

---

### `schedule(S, live, P, Q) -> void`

`engine.js:224`. Fills the scheduled injection arrays for one island, in place.

- `P[b] = S.G[b] − demand(S, b) × S.bus[b].served`
- `Q[b] = 0` for a PV machine bus, else `BUSES[b].qg`

The Q rule is the one that encodes "the case has no reactive load": at a load-only bus,
`BUSES[b].qg` is the solved-state reactive injection, which for a unity-power-factor load
with no device is zero, or at Palm is handled by the shunt instead.

---

### `network(S, quiet) -> void`

`engine.js:232`. Balance every island and solve it. The flow chart is in
[01-architecture.md §2.7](01-architecture.md#27-network-balance-then-solve).

| Parameter | Meaning |
| --- | --- |
| `S` | State, mutated in place |
| `quiet` | Truthy suppresses all event logging. Nothing in the shipped code passes it. |

**Side effects, all on `S`:** sets `isl`, `G`, `P`, `Q`, `vm`, `th`, `qg`, `loss`,
`lossFrac`, and every `line[i].flow/q/mva`. May set `bus[i].dead`, reduce
`bus[i].served`, and append `dark`, `shed`, `uvls` or `collapse` events.

**Error handling.** Non-convergence is treated as physics, not failure:

1. Shed 8% of every served fraction in the island.
2. Re-solve **from a cold start** (`warm` is `null` on retry, `engine.js:281`).
3. Up to 6 attempts; log a `uvls` event if one of them works.
4. Otherwise mark every bus in the island dead and log `collapse`.

An island whose total `pmax` is below 1 MW goes dark immediately without attempting a
solve — this is the "wind and solar alone cannot hold an island up" rule, since
`pmax` counts only dispatchable capability.

---

### `logEv(S, cat, text, ref) -> void`

`engine.js:313`. Appends `{t, cat, text, ref}` to `S.events`, increments `S.nEv`, sets
`S.lastEv`.

`cat` must be one of the ten keys in `CAT` (`ui.js:697`) or the log row renders with the
fallback label. The categories are:

`start`, `you`, `trip`, `island`, `shed`, `dark`, `op`, `uvls`, `collapse`, `join`.

> **This is a real trap.** Adding a new category without adding it to `CAT` used to crash
> the event log. `catOf` now falls back to `['Event', '#46555a']` (`ui.js:698`), so the
> crash is fixed, but the label would be wrong. The category that exposed it only appears
> deep in the step 7 cascade, after a 25 s lull, which is past where a short test looks.

`ref` is `{line: i}` or `{bus: i}` or `{}`; the log makes rows clickable from it.

---

### `tripLine(S, i, why, cat = 'trip') -> void`

`engine.js:314`. Open a branch.

No-op if the branch is already open. Otherwise: snapshots all flows into
`s.before`, records `s.lost`, clears `on`, `heat`, `flow`, `q`, `mva`, logs an event in
category `cat`, logs an `island` event if the live island count rose, and calls
`network(S)`.

`why` is interpolated into the message as
`` `${LINES[i].n} ${xf ? '' : 'line '}${why}.` `` so it should be a verb phrase:
`'was opened by you'`, `'overheated, sagged into a tree and tripped'`.

---

### `closeLine(S, i, why = 'was put back in service by you', cat = 'you') -> void`

`engine.js:334`. The inverse. No-op if already closed.

Two behaviours worth knowing:

1. **The line comes back cold** (`heat = 0`). Closing onto a standing overload heats up
   and trips straight back out, which is deliberate.
2. **Closing attempts restoration.** Every bus in any island touching either end gets
   `dead = 0` and `served = 1`, and `network()` then decides whether the grid can hold
   them. After the step 7 cascade it usually cannot, so one close can collapse the lot.
   `CLAUDE.md` notes that if this wants softening, the lever is how much load the close
   offers back, not the close itself.

---

### `step(S, dt) -> void`

`engine.js:346`. Advance the model by `dt` seconds.

1. `S.t += dt`.
2. Fire any scheduled outage whose time has arrived, as category `start`.
3. Integrate conductor heat for every in-service branch:
   `heat += (L² − heat) × dt / tau`, where `L = mva / rate`.
4. Trip **at most one** branch per call: the hottest with `heat >= 1`.
5. If `S.cfg.op`, run `operator(S, dt)`.

**One trip per step is load-bearing.** It lets each trip reshape the flows before the
next is chosen, which is what makes the cascade unfold in sequence rather than all at
once.

The UI calls this with a fixed `dt` of 0.02 s. Larger steps change the cascade: the
thermal integration is explicit Euler and the one-trip-per-step rule means the trip rate
is bounded by `1/dt`.

---

### `ptdf(S, I, k, u, d) -> number`

`engine.js:363`. Sensitivity of branch `k`'s real flow to a 1 MW transfer from bus `u` to
bus `d`, in MW/MW.

Computed **from the AC solution**, not from a linear model: it perturbs by `h = 5` MW,
re-solves the island warm-started from the current state, and divides the flow change by
`h`. Returns `0` if the perturbed solve fails.

Despite the name this is a finite-difference AC sensitivity, not a DC PTDF.

**Side effects:** none — it copies `S.P` and `S.Q` before perturbing.

**Cost:** one full `acSolve` per call.

---

### `trial(S) -> number`

`engine.js:374`. Worst loading anywhere, as a fraction of rating, for whatever trial
dispatch is currently sitting in `S.G` and `S.bus[].served`.

Returns `9` as a sentinel if any island fails to converge.

**Side effects:** none directly, but it reads mutated `S.G`, so callers must save and
restore it themselves. `operator()` does this with `G0` and `restore()`.

---

### `operator(S, dt) -> void`

`engine.js:392`. The automatic operator.

Gated by a 3-second cooldown in `S.opT`. On each activation:

1. Find the worst-loaded in-service branch above 100%. Return if none.
2. Compute `ptdf` of that branch to each dispatchable plant in its island, against the
   island slack.
3. Enumerate candidate shifts over fixed step sizes `[20, 40, 80, 120, 160]` MW for every
   ordered plant pair whose sensitivity difference helps. Score by `gain × mw`.
4. Trial the top 10 candidates with a full `trial()` re-solve each; keep the best.
5. If nothing gets the worst loading below 0.98, also consider shedding 10%, 20% or 35%
   of each bus's served load, with a 0.05·f penalty per unit of shed fraction so that
   shedding is preferred last.
6. Apply the best move if it beats the current worst loading, log an `op` event, and call
   `network(S)`.

**Cost:** up to about 16 AC solves per activation, bounded by the 3 s cooldown.

> **Suspected inconsistency.** The feasibility filter at `engine.js:417` checks
> `G0[u] + mw > BUSES[u].pmax`, where `G0` is a copy of `S.G` and therefore **includes
> renewable output**, while the move it eventually applies writes `S.gset`
> (`engine.js:439`). The down-side of the same filter correctly uses `S.gset[d]`. At a
> bus with both kinds of generation — Waipahu is the only one — this understates
> available headroom. The error is conservative, so it suppresses moves rather than
> producing illegal ones. See [08-limitations.md](08-limitations.md).

---

### `nMinus1(S) -> Array<Row>`

`engine.js:449`. Static N-1 over every in-service branch.

For each branch `k`: open it, find the island containing its `a` end, and if the `b` end
is still in that island, re-solve with the **same injections** and record the worst
loading elsewhere.

| Row field | Type | Meaning |
| --- | --- | --- |
| `k` | int | The outaged branch |
| `split` | boolean | Opening it disconnects the two ends |
| `worst` | number | Highest loading on any other branch in that island, as a fraction of rating. `0` if split or non-convergent. |
| `wi` | int | Which branch reached `worst`; `-1` if none |
| `ok` | 0 or 1 | The contingency solve converged |
| `lowV` | number | Lowest bus voltage in the island, pu; `1` if split |
| `lowB` | int | Which bus; `-1` if none |

**No generation rebalancing.** This is a deliberate choice: it answers "what would
happen in the next instant", not "what would happen after the operators respond".

**Side effects:** temporarily sets `S.line[k].on = 0` and restores it. If an exception
escaped mid-loop, the branch would be left open — nothing wraps this in `try`/`finally`.

**Cost:** one `acSolve` per in-service branch. 89 solves on the intact grid.

---

### `contFlows(S, k) -> Array<{p, s}> | null`

`engine.js:476`. All branch flows with branch `k` out, same injections.

Returns `null` if the outage splits the grid. Otherwise an array parallel to `LINES`:
branches inside the affected island get their recomputed `{p, s}`; branches elsewhere
keep their present values; the outaged branch and any already-open branch get
`{p: 0, s: 0}`.

Used for the N-1 preview overlay and the animated sweep.

---

### `outage(S, k, n = 4) -> {split, top}`

`engine.js:489`. Where the flow goes if branch `k` opens.

`top` is up to `n` branches sorted by the largest increase in apparent power, each
`{i, from, to, fromS, toS}` — real power before and after in MW, apparent power before
and after in MVA.

Called on every side-panel render, so it is on the interactive path: one AC solve each
time the selection changes.

---

### `served(S) -> number`

`engine.js:507`. Total demand still connected, MW. Sums `demand(S,i) × served` over buses
that are not dead.

---

## 4.4 `ui.js` — renderer, lesson, page

Only the names a developer is likely to need are listed. The file is 1,222 lines; the
section banners inside it (`===== Map of Oahu =====`, `===== Simulation driver =====`,
`===== Camera and drawing =====`, `===== Interaction =====`, `===== Panel =====`,
`===== Lesson =====`, `===== HUD, log, controls =====`, `===== Tour =====`,
`===== Loop =====`) are the practical table of contents.

### Projection and world space

| Name | Line | Signature | Meaning |
| --- | --- | --- | --- |
| `iso` | 9 | `(x, y, z=0) -> [X, Y]` | World to screen-space-before-camera. Applies `YAW`, `PITCH` and **adds the module-level `GZ`** to `z`. |
| `groundAt` | 10 | `(X, Y) -> [x, y]` | Inverse of `iso` at z = 0 |
| `depth` | 11 | `(x, y) -> number` | Painter's-algorithm sort key |
| `toT` | 13 | `(e, n) -> [x, y]` | km east/north to world: `((e−n)/2, (−e−n)/2)` |
| `LL` | 14 | `([lon, lat]) -> [x, y]` | Longitude/latitude to world |
| `toScr` | 485 | `([X, Y]) -> [sx, sy]` | Apply camera pan and zoom |
| `toIso` | 486 | `(sx, sy) -> [X, Y]` | Inverse |
| `gz` | 135 | `(x, y) -> number` | Ground height in world units, bilinear, 0 off-grid |
| `W2M` | 86 | constant | World height back to metres, for the colour bands |

> **`GZ` is the single most dangerous thing in this file.** It is a module-level offset
> that `iso()` adds to every `z`, and the draw loop sets it per object
> (`ui.js:506`). Anything drawn **inside** an object's closure must not add `gz` itself
> or the ground counts twice. The tower closure at `ui.js:308-314` has to subtract its
> own `gc = gz(x, y)` because `buildLP` stores **absolute** heights in `tw`. Getting this
> wrong made every tower in the mountains float a hillside above its conductor, with its
> shadow left on the ridge below, and the 2.4× exaggeration made it 2.4× worse.

### Terrain

| Name | Line | Meaning |
| --- | --- | --- |
| `EXAG` | 85 | 2.4, vertical exaggeration |
| `TG` | 87 | `{h, hs, wet, sea}`, all `nx×ny` typed arrays. `h` is true height in world units; `hs` is a blurred copy used **only** for shading and colour bands; `wet` marks sea or inland water; `sea` marks water reachable from the grid edge by flood fill. |
| `OUTLINE` | 122 | Leftmost and rightmost land per row, used to frame the camera |
| `land(x, y)` | 144 | Is this world point on land? |
| `onHill(x, y)` | 146 | Is the local slope steeper than `0.085 × EXAG`? Keeps props off steep ground. |
| `terrain()` | 343 | Paints the heightfield back to front, merging same-coloured runs into single polygons |
| `ground()` | 390 | `terrain()` plus substation pads plus prop shadows |

The blur is two separable 1-2-1 passes over the rows then the columns (`ui.js:96-106`).
`CLAUDE.md` explains why: at 327 m a cell the sampling noise in the gradient is as large
as the landform, so shading cell by cell speckles every slope. Blurring the normals and
not the geometry is what makes the flat shading read as terrain.

### Scene

| Name | Line | Meaning |
| --- | --- | --- |
| `SITES` | 157 | Buses grouped by name — 31 substations over 37 buses. Each has `x, y, z, buses[], load, pmax, renCap, fuel, rk, kv[]`. |
| `LP` | 169 | Per-branch drawing geometry: `{pts, mid, tw, len, wm}`. Rebuilt by `buildLP()` whenever the view angle changes. |
| `OBJ` | 195 | The scene graph: `{cx, cy, gz, f}`. `f` is a closure that draws. Sorted by `depth()`. |
| `SHADOWS` | 195 | Parallelogram shadows, drawn by `ground()` before anything else |
| `loadColor(L)` | 487 | The five-stop ramp. Stops at 0, 0.6, 0.85, 1.0, 1.25 of rating. |

> **The legend has to track `loadColor` by hand.** The stops are not evenly spaced, so on
> a 0–125% bar they sit at 0, 48, 68, 80 and 100 per cent of the width. Both the CSS
> gradient's stops (`body.html:47`) and the tick positions (`body.html:77`) hard-code
> those figures. Change `loadColor` and you must change both.

### Interaction

| Name | Line | Meaning |
| --- | --- | --- |
| `hit(sx, sy)` | 676 | What is under the pointer. **Tries lines before substations.** |
| `siteNear(sx, sy)` | 688 | Substations only. Called first for hover naming, because a pointer resting on a substation also lands on a line terminating there. |
| `sel` | 399 | `{line: i}` or `{site: name}` or null |
| `hov` | 626 | Same shape, driven by `pointermove` with no button down |
| `view` | 399 | A planning preview: `{k, f, pin?}`. While `pin` is set the model does not advance. |
| `sweep` | 399 | An in-progress animated N-1 scan |

Selection and right-click trip both fire on `pointerup` and only if the pointer moved 4
px or less (`ui.js:644`), which is what keeps them clear of drag-to-pan and
right-drag-to-rotate.

### Undo and the action log

| Name | Line | Meaning |
| --- | --- | --- |
| `UNDO` | 408 | Stack of `{S, a}`, depth 24 |
| `mark(text)` | 432 | Push a `structuredClone(S)` snapshot and append an action entry |
| `undo()` | 437 | Pop, restore, clear `view`/`sweep`/`bursts`, set `logN = -1` and `seen = S.events.length` |
| `ACTS` | 414 | The reader's own moves, depth 60 |
| `act(text, key)` | 416 | Append, or coalesce with the newest entry when `key` matches |

**Why whole snapshots.** A trip starts a cascade, so there is no undoing one branch in
isolation: one undo after the step 7 cascade must return all 16 branches, the 23 events
and the shed load. `S` holds nothing but plain objects, arrays and typed arrays, so a
structured clone is the whole state. The fallback for environments without
`structuredClone` is `JSON.parse(JSON.stringify(S))`, which would **not** round-trip the
`Float64Array`s in `vm`, `th` and `qg` — they would become plain objects. All current
targets have `structuredClone`.

`seen = S.events.length` after an undo is what stops restored events firing their burst
animations a second time.

### Lesson

| Name | Line | Meaning |
| --- | --- | --- |
| `STEPS` | 840 | Nine steps. Each has `t`, `set`, `body()`, and usually `task`, `done()`, `ok()`, sometimes `help`. |
| `goStep(i)` | 917 | Clamp, clear `ACTS`, apply `set` to `st`, clear `n1`/`sel`, `reset()`, re-render, move the camera, persist, snapshot |
| `renderLesson()` | 930 | Rebuild the lesson panel HTML and rewire its controls |
| `wire()` | 939 | Attach handlers to whatever controls the current step's body produced |
| `VERSION` | 837 | `'1.6'`, filled into `#ver` |

A step's `set` is `{load, op?, sched?, view?}`. `goStep` rebuilds the simulation from it,
so **a step's text may assume only what its own config produces**.

`done()` is polled from `ui()` (`ui.js:1047`), i.e. at most every 200 ms.

### Frame loop

`frame(now)` at `ui.js:1178`. Covered in
[01-architecture.md §2.5](01-architecture.md#25-runtime-execution-flow-oahu).

There is no `running`, `stepping` or `SPEEDS` in this file. `CLAUDE.md` states that
nothing may reintroduce a paused state, because no control exists to resume from one;
`undo()` used to pause and must not.

### Debug hook

A `DEBUG=1` build appends `window.__gt` exposing, verbatim from `build.sh`:

`S`, `LP`, `LINES`, `BUSES`, `SITES`, `lit`, `toScr`, `iso`, `cam`, `sel`, `cur`,
`goStep`, `PCW`, `tourOpen`, `tourGo`, `tcur`, `labN`, `shown`, `terrain`, `ground`,
`draw`, `TG`, `TERRAIN`, `OBJ`, `gzw` (which is `gz`), `UNDO`, `undo`, `ACTS`.

Mutable values are exposed through getters so they track reassignment.
