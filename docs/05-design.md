# 5. Technical design

[← Index](README.md)

## 6.1 The AC power flow (`oahu/engine.js`)

### Formulation

Standard polar-form Newton-Raphson. For each bus *i* with voltage magnitude *Vi* and
angle *θi*, and bus admittance entries *Gik + jBik*:

```
Pi = Vi · Σk Vk ( Gik·cos θik + Bik·sin θik )
Qi = Vi · Σk Vk ( Gik·sin θik − Bik·cos θik )        θik = θi − θk
```

implemented at `engine.js:98-110` as `calc()`.

The admittance matrix is built at `engine.js:71-78` from the branch π model:

| Element | Contribution |
| --- | --- |
| Series, on branch *k* with *r + jx* | `gs = r/(r²+x²)`, `bs = −x/(r²+x²)`, added to both diagonals and subtracted from both off-diagonals |
| Charging, total susceptance `bc` | `bc/2` added to the B diagonal at **each** end |
| Shunt capacitor at bus *i* | `BUSES[i].sh / BASE` added to the B diagonal |

The matrix is **dense**: two `Float64Array(n²)`. At n = 37 that is 11 kB, which is
nothing; the choice avoids every sparse-storage complication and is revisited in
§6.7.

### Jacobian

The mismatch vector holds ΔP at every non-slack bus and ΔQ at every PQ bus, so the
system order is `m = (n−1) + nPQ`. The four blocks (`engine.js:129-153`) are the
textbook ones, but with one deviation worth stating plainly:

> **The voltage update is multiplicative.** Line 160 is `v[i] *= 1 + dx[iv[i]]`, so the
> unknown is ΔV/V, not ΔV. The `N` and `L` blocks therefore carry an extra factor of
> *Vk* relative to the ∂Q/∂V form found in most textbooks. If you port the Jacobian
> assembly and keep an additive update, it will converge slowly or not at all.

Diagonal terms use the identity `H_ii = −Q_i − B_ii·V_i²` and its three companions
(`engine.js:137-140`), which avoids re-summing over the row.

### Reactive limits

An outer loop, up to 8 passes (`engine.js:165-176`). After the inner loop converges, each
PV bus's required reactive output `Qcalc − Qsch` is compared against the machine's
`qmin`/`qmax`. A bus outside its band is reclassified PQ with `Qsch` pinned at the
violated limit, `ok` is cleared, and the whole inner loop runs again.

There is no logic to switch a bus **back** to PV if the next solve would allow it. This
is the simple, monotone version: once a machine hits its limit in a given `network()`
call it stays there. A fresh `network()` call rebuilds the classification from scratch,
so the restriction does not persist across solves.

### Convergence and failure

| Guard | Line | Behaviour |
| --- | --- | --- |
| Tolerance | 127 | `worst < 1e-10` pu, i.e. 1e-8 MW |
| Inner iterations | 113 | 25 |
| Outer passes | 112 | 8 |
| Singular Jacobian | 155 | `solveLin` returns `null`, loop breaks, `ok` stays 0 |
| Voltage sanity | 160 | `0.25 < V < 2.5` pu, otherwise break |

Non-convergence is **not an error path**. It is interpreted as voltage collapse, and
`network()` responds the way an under-voltage relay scheme would: shed 8%, try again, up
to six times, then declare the island dark. The retry uses a cold start rather than the
failed warm start (`engine.js:281`), because the diverged iterate is a worse starting
point than flat voltage.

### Calibration

The one check with a right answer is `tests/acref.js`: the case ships its own solved
state, so a correct solver must land back on it. Measured 2026-12-22:

| Quantity | Result |
| --- | --- |
| Convergence | yes, 8 iterations, slack Waipahu |
| max \|V\| error | 5.30e-5 pu, at Kahuku |
| max angle error | 3.77e-3 deg, at Kahuku |
| max branch P error | 5.75e-2 MW, at Laie–Wahiawa |
| max branch Q error | 1.91e-2 MVAr |
| Slack injection | 373.98 MW against the case's 374.00 |
| Losses | 18.38 MW against the case's 18.39 |

---

## 6.2 The DC power flow (`town/engine.js`)

The linearization that drops resistance, assumes all voltages at 1.0 pu, and takes
`sin θik ≈ θik`:

```
Pi = Σk  ( θi − θk ) / x_ik        (per unit)
```

written as **B·θ = P/BASE** with the first bus of the island as the angle reference, and
solved once per island per `network()` call by Gaussian elimination with partial
pivoting (`town/engine.js:108`).

`tests/t_kcl.js` verifies that the solution actually satisfies KCL. Measured:

```
max KCL mismatch MW 9.17e-13   island balance 0.000              gen total 2040.0  served 2040.0
max KCL mismatch MW 5.54e-13   island balance 0.000              gen total 2346.0  served 2346.0
max KCL mismatch MW 2.88e-13   island balance 0.000 -0.000       gen total 1517.2  served 1530.0
```

Residuals at 1e-13 are double-precision round-off, which is what a direct solve of a
16-bus system should give.

> The third line's `gen total 1517.2` against `served 1530.0` is **not** an imbalance.
> `served()` reports nominal demand, while the network draws
> `demand × (1 + DLOAD·Δf/F0)`. The island is running below 60 Hz, so the actual draw is
> 12.8 MW lower than nominal. The island balance figures, which are the real check, are
> zero.

---

## 6.3 Frequency dynamics (`town/` only)

The classical single-machine-equivalent swing equation per island:

```
2·H_total / F0 · d(Δf)/dt = Pgen − Pload
```

implemented at `town/engine.js:217` as `df += F0 / (2·hs) · (pg − pl) · dt`, with
`hs = Σ H_i · mva_i` over synchronous machines only. Explicit Euler, `dt = 0.02 s`.

Around that sit four layers, in the order they act:

| Layer | Time scale | Code |
| --- | --- | --- |
| Inertia: machines share the mismatch in proportion to stored energy | instantaneous | `network()`, `engine.js:146` |
| Droop governors: `Ptarget = Pset − (Δf/F0)/R · Pmax`, with first-order lag `tg` | seconds | `engine.js:200-202` |
| Battery: proportional with a 1% deadband equivalent, full output below −0.2 Hz, 0.3 s lag | sub-second | `engine.js:205-209` |
| AGC: integral action, `Pset −= 6·(Δf/F0)·Pmax·dt` | tens of seconds | `engine.js:199` |

Wind and solar are curtailed only above +0.5 Hz (`engine.js:211`) — they do not respond
downward, which is the realistic behaviour for non-participating inverter plant.

Every bus in an island carries the same `df` (`engine.js:218`). There is no inter-machine
oscillation, no damping term and no rotor angle: this is a frequency model, not a
transient stability model.

---

## 6.4 Islanding and balancing

Both engines use **union-find with path compression** over the in-service branches:
`p[f(l.a)] = f(l.b)` for every closed branch, then group buses by root
(`oahu/engine.js:216`, `town/engine.js:93`).

The two then diverge completely.

**`oahu/`** balances by headroom and sheds on shortfall. Target generation is
`load × (1 + lossFrac)`; each dispatchable plant takes a share of the need in proportion
to its own `pmax − gset`. If the need exceeds total headroom, everything goes to maximum
and every served fraction in the island is scaled down by the same factor. On surplus the
plants back off first and renewables are curtailed only after that. The island's slack
machine then absorbs whatever the pre-allocation got wrong, including losses, inside the
AC solve.

**`town/`** does not pre-balance at all. The mismatch is left in place, inertia shares it
out, and frequency moves. This is the more physical treatment and is what the whole
`town/` model exists to show.

### The loss feedback loop

`oahu/` has a chicken-and-egg problem: you cannot know losses until you solve, and you
cannot set generation until you know losses. The resolution is a one-step feedback:
`S.lossFrac` starts at 0.016, each solve updates it to the loss fraction it actually
produced, and the next solve uses that (`engine.js:251`, `engine.js:301`). Clamped to
`[0, 0.25]` so a pathological solve cannot run away.

**Inferred:** the clamp's upper bound of 25% is a guard against a badly islanded grid
reporting absurd losses and then over-dispatching on the next call. Nothing documents the
choice of 0.25.

---

## 6.5 Protection

### Thermal, both models

```
d(heat)/dt = ( L² − heat ) / τ        L = loading as a fraction of rating
```

A first-order lag toward the square of loading. The square is the physically right
quantity because heating is I²R; the lag stands in for the conductor's thermal mass. Trip
at `heat >= 1`, which is exactly the steady state of a line sitting at 100%.

Consequences that are easy to miss:

- A line at 100% **asymptotically approaches** the trip point and never quite reaches it
  in finite time. In practice floating-point and the one-trip-per-step rule mean it does
  eventually trip, but slowly. This is why the 100% demand case shows "2 marginal N-1
  violations at 100.07%" rather than trips.
- A line briefly at 200% reaches `heat = 1` in about `τ·ln(4/3) ≈ 0.29·τ`, so roughly 3 s
  in `oahu/` and 6 s in `town/`.
- `newSim` seeds `heat` to the steady-state `L²` so a line already near its limit does
  not get a free warm-up period.

`oahu/` scatters τ per span: `TAU × (0.8 + ((i × 7919) mod 13)/30)`, giving 8.8 to 12.0 s
in 13 deterministic steps. 7919 is prime and coprime to 13, so successive indices land on
different residues and physically adjacent circuits get different constants. Without it,
parallel circuits at identical loading would reach `heat = 1` on the same step and the
one-trip-per-step rule would make the order depend on array index. `town/` has no
scatter.

### Distance zone 3 (`town/` only)

A branch above `ZONE3 = 1.8 ×` rating trips immediately, before the thermal check, on the
reasoning that a distance relay reading a very heavy flow cannot distinguish it from a
remote fault. This is a real and well-documented cascade mechanism; it is the one piece
of protection `oahu/` does not model.

### Under-frequency load shedding (`town/` only)

Three latching stages at 59.3, 58.9 and 58.5 Hz, shedding 5%, 10% and 10%. Latched per
bus in `S.bus[b].uf[k]`, so a frequency that oscillates across a threshold sheds once.
There is no restoration path: shed load stays shed for the rest of the run.

### Under-voltage load shedding (`oahu/` only)

Not threshold-based. It fires when the Newton-Raphson fails to converge, which is the
numerical signature of operating past the nose of the P-V curve. Sheds 8% per attempt, up
to 6 attempts.

**Inferred:** using non-convergence as the detector rather than a voltage threshold is
deliberate — a real UVLS scheme trips on measured volts, but a model that has no solution
has no volts to measure, so the failure itself is the signal.

---

## 6.6 Sensitivities and the operator

### `oahu/`: finite-difference AC

`ptdf(S, I, k, u, d)` perturbs the injection by 5 MW at `u` and −5 MW at `d`, re-solves
the island warm-started from the present state, and divides the change in branch *k*'s
real flow by 5. Despite the name this is not a DC PTDF: it carries the effect of
voltage and reactive flow, which matters here because loading is measured in MVA.

The 5 MW step is a compromise. Too small and round-off dominates; too large and the
nonlinearity shows. Nothing documents how 5 was chosen.

### `town/`: exact DC PTDF

One linear solve with a unit injection pair. Exact for the DC model, and about a hundred
times cheaper, which is why `town/`'s operator can afford to enumerate every pair and
`oahu/`'s cannot.

### The search

| | `oahu/` | `town/` |
| --- | --- | --- |
| Reaction delay | 3 s | 4 s |
| Target | worst loading < 0.98 | worst line to 0.92 of rating |
| Shift sizes | fixed menu `[20,40,80,120,160]` MW | continuous `min(room, need/e)` |
| Selection | score by `gain × mw`, then **trial the top 10 with full re-solves** | take the single best pair by sensitivity |
| Effectiveness floor | none explicit | `e > 0.08` |
| Shedding | 10%, 20% or 35% per bus, penalised `0.05·f` so it is chosen last | up to 25% of one load's remaining served fraction |

`oahu/` has to trial because its sensitivities are local linearizations of a nonlinear
system and a 160 MW shift is far from local. `town/` does not, because within the DC
model the sensitivity is exact at any magnitude.

---

## 6.7 Data structures and storage formats

### `data.js`

Plain JavaScript literals. `BUSES` is an array of objects (self-describing, 37 entries,
readable); `BR` is an array of 6-element arrays (positional, 89 entries, compact). The
split is a size/readability trade: naming every branch field would roughly triple that
block for no benefit, since `engine.js:12` immediately expands it into named objects
anyway.

`REF` holds four parallel arrays rather than one array of records, which keeps it to four
lines in the generated file.

### `terrain.js`

One byte per cell, base64 in the page.

| Design choice | Cost | Alternative rejected |
| --- | --- | --- |
| 1 byte, 5 m steps | 5 m quantization | 2 bytes doubles the size for precision the 327 m horizontal sampling makes meaningless |
| base64 | 33% overhead over raw bytes | Raw bytes cannot be embedded in a JavaScript string literal safely |
| Grid laid out in **renderer world space** | Couples the data file to `ui.js`'s projection | A lat/lon grid would need re-projection and a depth sort every frame |

That last one is the important one. Because the grid rows are already screen rows under
the fixed isometric basis, `terrain()` can paint back to front with no sorting at all.

Resolution is capped by frame time, not bytes. Documented measurements in `CLAUDE.md`:

| Cells | `terrain()` cost | Page size |
| --- | --- | --- |
| 32,000 (current) | ~8 ms of a 27 ms frame | 43 KB |
| 64,000 | 19 ms | 86 KB |
| 128,000 | 38 ms | 171 KB |

The source tiles are z11, so about 71 m a cell is available if frame time ever allows it.

### `S`, the simulation state

Deliberately **plain data**: objects, arrays and `Float64Array`. No classes, no closures,
no `Map`, no `Date`. This is what makes `structuredClone(S)` a complete snapshot and
therefore what makes undo a four-line function. Introducing any non-cloneable value into
`S` would silently break undo.

### Scene graph

`OBJ` is a flat array of `{cx, cy, gz, f}` where `f` is a drawing closure. Sorted once by
`depth()` and re-sorted only when the view angle changes. Painter's algorithm — no
z-buffer, no occlusion culling.

---

## 6.8 Design decisions and their rationale

Decisions marked **stated** are explained in `CLAUDE.md`, `ARCHITECTURE.md` or a source
comment. Decisions marked **inferred** are my reading.

| Decision | Rationale | Source |
| --- | --- | --- |
| No build tooling, single HTML file | The artifact must be openable from a file path and survive being emailed | stated, `README.md` |
| Real published case for `oahu/` | Gives the solver something to be checked against | stated, `ARCHITECTURE.md` |
| Loading measured in MVA, never MW | A thermal limit covers real and reactive current alike | stated, `CLAUDE.md`, and in the lesson text at `ui.js:859` |
| One trip per `step()` | Each trip reshapes the flows before the next is chosen, so the cascade unfolds in sequence | stated, source comment `engine.js:353` |
| Per-span τ scatter | Otherwise identical parallel circuits trip on the same step and the order is an array artifact | inferred from the constant's construction |
| Snapshot undo, not inverse operations | A trip starts a cascade; there is no undoing one branch alone | stated, `CLAUDE.md` |
| No pause, no speed control in `oahu/` | Two more things to understand before anything can be learned; "step to next event" mostly just stopped a clock in a model where almost every second is uneventful | stated, `CLAUDE.md` |
| Nothing on the map is named by default | 31 names bury the lines; thinning by screen room still left about a dozen | stated, `CLAUDE.md` |
| Welcome card before the tour | Mechanics before motivation, and three competing calls to action on screen at once | stated, `CLAUDE.md` |
| Side panel split above 900 px | Step 7 asks the reader to follow the event log, which sat 183 px below the fold behind 545 px of scroll | stated, `CLAUDE.md` |
| Vertical exaggeration 2.4 | At true scale the island reads as a pancake | stated, `ARCHITECTURE.md`; but see [09-discrepancies.md](09-discrepancies.md) on the figures quoted |
| Blur the shading normals, not the mesh | At 327 m a cell the gradient's sampling noise is as large as the landform | stated, `CLAUDE.md` |
| Pearl Harbour carved by hand | The tiles flatten sheltered water to a few metres **above** sea level; no threshold separates it from the plain | stated, `mkterrain.py` and `ARCHITECTURE.md` |
| `engine.js` contains no module syntax | The tests `eval` it; `import`/`export` would be a syntax error in that context | stated, `CLAUDE.md` |

---

## 6.9 Assumptions

**Physical and modelling**

1. Balanced three-phase, positive sequence. No unbalance, no harmonics, no negative
   sequence.
2. Branch ratings are a single fixed MVA number. No seasonal, emergency or dynamic
   ratings.
3. Transformers are modelled as ordinary branches with their own `r`, `x` and rating. No
   tap changers, no phase shifters.
4. `oahu/`: loads are constant power with no frequency or voltage dependence. `town/`:
   loads are frequency-dependent but not voltage-dependent.
5. `oahu/`: no reactive load anywhere, because the source case has none.
6. `oahu/`: renewables run at nameplate. The four renewable sites therefore read near
   100% output always.
7. Protection operates instantly once its criterion is met. No breaker operating time, no
   relay coordination margin, no breaker failure.
8. There is exactly one slack per island, and it has unlimited real power.

**Data**

9. Substation coordinates are approximate and partly invented.
10. Fuel types and renewable kinds are a hand-written lookup, not from the case.
11. `town/` reactance is proportional to drawn distance.
12. Terrain cells are 327 m, so anything narrower than that is unresolved — which is
    exactly why Pearl Harbour had to be drawn by hand.

**Environmental**

13. `structuredClone` exists. The `JSON` fallback at `ui.js:411` would not round-trip the
    `Float64Array`s in `S`.
14. `localStorage` may be blocked; every access is wrapped in `try`/`catch`.
15. The canvas keeps its 2D state between strokes — see the dash-offset trap in
    [07-developer-guide.md](07-developer-guide.md).

---

## 6.10 Complexity and performance

Let *n* = 37 buses, *b* = 89 branches, *m* ≈ 2n = 70 the Newton system order, *c* =
32,045 terrain cells.

| Operation | Complexity | Measured or estimated |
| --- | --- | --- |
| `islandOf` | O((n + b)·α) | microseconds |
| `acSolve`, one inner iteration | O(n²) to assemble + **O(m³)** to solve | m³ ≈ 343,000 flops |
| `acSolve`, full | ~8 iterations typical | sub-millisecond |
| `network` | one `acSolve` per island, plus O(b) | sub-millisecond |
| `step` with nothing happening | **O(b)** — no solve at all | negligible |
| `step` with a trip | one `network` | sub-millisecond |
| `ptdf` | one `acSolve` | sub-millisecond |
| `operator` activation | ~6 `ptdf` + ~10 `trial`, each a full solve | ~16 solves, bounded by a 3 s cooldown |
| `nMinus1` | **b `acSolve` calls** | 89 solves |
| `outage` | one `acSolve` | called on every panel render |
| `terrain()` | O(c) fills, run-merged | **~8 ms of a 27 ms frame** |
| `draw()` | O(c + \|OBJ\| + b) | dominated by `terrain()` |
| `structuredClone(S)` | O(n + b) | a few kB |

### Where the time actually goes

**The renderer, not the solver.** Terrain repaints every frame — about 19,000 fills, no
caching, nothing to invalidate on a camera move — and that is roughly a third of the
frame budget. The AC solve runs only when something changes, and when it does it costs
less than a millisecond.

### The three genuine bottlenecks

1. **`nMinus1` blocks.** 89 synchronous AC solves on the main thread. The UI works around
   this by animating the sweep one contingency per frame rather than calling `nMinus1`
   outright, but the function itself is a single blocking call if invoked directly.
2. **Dense O(m³) linear algebra.** Fine at 37 buses. A 300-bus case would be
   `m ≈ 600`, so `m³ ≈ 2.2e8` flops per iteration — roughly 600× the current cost, which
   would put a single solve into the tens of milliseconds and make `nMinus1` take
   seconds. Sparse LU with an ordering is the standard answer and would be the first
   thing to change.
3. **Per-iteration allocation.** `acSolve` allocates a fresh `Array.from({length: m})` of
   `Float64Array(m+1)` on every inner iteration (`engine.js:122`). At 8 iterations × 8
   possible outer passes × 89 contingencies that is thousands of short-lived typed
   arrays per `nMinus1`, all of which the garbage collector has to deal with. Hoisting
   the Jacobian buffer out of the loop is a contained change.

`islandOf` is a fourth, milder one: it allocates an array and a `Set` per island on every
call, and it is called from nine places including inside loops in `nMinus1`,
`contFlows` and `operator`.
