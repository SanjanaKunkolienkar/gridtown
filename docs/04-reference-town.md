# 4b. Code reference: `town/`

[← Index](README.md)

`town/` is the earlier explainer. It shares no code with `oahu/`, and its API is
deliberately parallel but not identical. Read
[03-reference-oahu.md](03-reference-oahu.md) first; this document concentrates on what
differs.

| | `oahu/` | `town/` |
| --- | --- | --- |
| Power flow | Full AC, Newton-Raphson, polar | DC, one linear solve per island |
| Voltage | Solved, PQ/PV/slack, Q limits | Not modelled at all |
| Frequency | Not modelled; islands rebalance instantly | Swing equation, droop, AGC, per island |
| Protection | Thermal only | Thermal, distance zone 3, under-frequency, over-speed |
| Load shedding | Proportional on shortfall, plus UVLS | Three-stage UFLS by frequency, plus operator shedding |
| Generators | Buses with `pmax`; no unit model | Eight explicit units with `H`, `R`, `tg`, `agc` |
| Network data | Generated from a published case | Written inline, invented |
| Run control | None; always runs | Run/Pause, Step to next event, six speeds |
| Lesson | Nine steps | None; four scenarios |

---

## 5.1 Constants

`town/engine.js:2-3`

| Name | Value | Unit | Meaning |
| --- | --- | --- | --- |
| `F0` | 60 | Hz | Nominal frequency |
| `BASE` | 100 | MVA | Per-unit base |
| `DLOAD` | 1.5 | — | Load frequency sensitivity. Demand scales by `1 + DLOAD·Δf/F0`. |
| `TAU` | 20 | s | Thermal time constant, the same for every span |
| `ZONE3` | 1.8 | × rating | Distance-relay pickup |
| `UFT` | 57.5 | Hz | Generator under-frequency trip |
| `OFT` | 61.5 | Hz | Generator over-speed trip |
| `UFLS` | `[[59.3,.05],[58.9,.10],[58.5,.10]]` | Hz, fraction | Load shedding stages |
| `TOTAL` | 2040 | MW | Sum of `LOADS[i].p` |

Unlike `oahu/`, every span shares one `TAU`. There is no per-span scatter, so spans at
equal loading trip in index order rather than spread out in time.

## 5.2 Inline network data

All four tables are literals at the top of `town/engine.js`. There is no generator and no
external source; see [08-limitations.md](08-limitations.md).

### `BUSES` — 16 entries (`engine.js:5`)

`{n, s, x, y}` — bus name, substation/district name, and world coordinates in tile units.
No voltage level, no load, no generation: those live in `GENS` and `LOADS` and point back
by bus index.

### `LINES` — 24 entries (`engine.js:25`)

Written as `[from, to, rating]` and expanded to `{a, b, rate, n, x}`. **Reactance is
derived from drawn distance**: `x = 0.0016 × hypot(dx, dy)` in per unit. This is the
clearest marker that the data is illustrative — in a real network reactance comes from
conductor geometry, not from where the icon was placed on the map.

### `GENS` — 8 entries (`engine.js:35`)

| Field | Unit | Meaning |
| --- | --- | --- |
| `n` | — | Display name |
| `bus` | — | Bus index |
| `type` | — | `nuclear`, `wind`, `solar`, `hydro`, `steam`, `peaker`, `battery` |
| `pmax`, `pmin` | MW | Output limits |
| `H` | s | Inertia constant on the machine's own MVA base. `0` for inverter-coupled units. |
| `R` | pu | Droop. `0.05` means 5%: a 5% frequency drop calls for full output. `0` means no governor. |
| `tg` | s | Governor/turbine lag |
| `agc` | 0 or 1 | Follows automatic generation control |

`isSync(g)` (`engine.js:54`) is true for everything except wind, solar and battery.
`mva(g)` (`engine.js:55`) is `pmax / 0.9`, i.e. an assumed 0.9 power factor rating.

### `LOADS` — 6 entries (`engine.js:45`)

`{n, bus, p}` — name, bus index, MW at `cfg.load = 1`.

---

## 5.3 `newSim(cfg) -> S`

`engine.js:58`.

`cfg` is `{load, ren, op, sched}`; see
[02-setup.md §3.7](02-setup.md#37-configuration-options).

`S` fields that differ from `oahu/`:

| Field | Type | Unit | Meaning |
| --- | --- | --- | --- |
| `bus[i].df` | number | Hz | Frequency deviation from 60. Shared by every bus in an island. |
| `bus[i].uf` | `[0,0,0]` | — | Which UFLS stages have already fired at this bus. Latching: a stage never re-arms. |
| `bus[i].th` | number | rad | Present but **unused**; angles live in `S.th`. |
| `gen[i].pm` | number | MW | Mechanical power |
| `gen[i].pset` | number | MW | Governor setpoint, moved by droop, AGC and the operator |
| `gen[i].pe` | number | MW | Electrical output after inertial sharing of the mismatch |
| `gen[i].avail` | number | MW | Available renewable output |
| `gen[i].of` | number | s | How long this unit has been over `OFT` |
| `load[i].served` | 0…1 | — | Fraction still connected |
| `hist` | array | — | Frequency trace for the chart, filled by `ui.js`, capped at 2000 points |
| `short` | number | MW | Dispatch shortfall. **Written and never read.** |
| `base` | `number[]` | MW | Initial flows. **Written and never read.** |

Also written and never read: `S.ofT`, `line[i].tt`, `gen[i].tt`.

---

## 5.4 `dispatch(S) -> void`

`engine.js:75`. A hand-written merit order, not an optimization.

1. Renewable target is `cfg.ren × cfg.load × TOTAL`, split 60/40 wind/solar and capped at
   700 MW wind and 500 MW solar.
2. Nuclear picks up `clamp(remaining − 250, 0, 900)`, split across its two units.
3. A 250 MW reserve margin is held back (`rem -= 250`) before steam, hydro and peakers
   are loaded to soft caps of 595, 300 and 330 MW.
4. A second pass fills to each unit's true `pmax`.
5. The battery starts at zero. Anything still unserved lands in `S.short`.

The soft caps in step 3 are the reserve: they leave governor headroom so a trip has
something to respond with. **Inferred:** the two-pass structure exists so that a normal
day keeps reserve but a very heavy day still dispatches everything rather than declaring
a shortfall.

> `for (const i in d)` at `engine.js:87` iterates string keys. `G[i]` works by coercion,
> but the loop order is the object's insertion order rather than numeric order. Harmless
> here because the body is order-independent.

---

## 5.5 `islandOf(S) -> Island[]`

`engine.js:92`. Union-find, as in `oahu/`, but each island also carries:

- `gens` — indices of **in-service** generators at buses in this island
- `loads` — indices of loads in this island

`network()` additionally attaches `pg`, `pl`, `hs`, `df` to each island after balancing.

---

## 5.6 `angles(buses, P) -> number[]`

`engine.js:108`. The DC power flow for one island.

Builds the reduced susceptance matrix **B** for the island with its first bus as the
angle reference, and solves **B·θ = P/BASE** by Gaussian elimination with partial
pivoting. Returns angles in radians, indexed by **global** bus index, zero outside the
island and at the reference.

| Parameter | Unit | Meaning |
| --- | --- | --- |
| `buses` | — | Global bus indices forming one island. `buses[0]` becomes the reference. |
| `P` | MW | Injection by global bus index |

> **`angles()` reads the module-level `Sref`, not a parameter.** Line 114 tests
> `Sref.line[i].on` to decide which branches are in the matrix. Every caller must set
> `Sref = S` first. `network()` does (`engine.js:135`), `ptdf()` does
> (`engine.js:265`), and `town/ui.js:580` has to do it by hand inside its own `outage()`
> helper. This is the single worst piece of coupling in the repository; see
> [08-limitations.md](08-limitations.md).

A singular pivot is skipped rather than raised: `if (Math.abs(v) < 1e-12) continue` in the
elimination, and `x[r] = 0` in the back substitution. A disconnected or degenerate island
therefore yields zero angles rather than `NaN`.

---

## 5.7 `network(S) -> void`

`engine.js:134`. Balance and solve every island. This is a much smaller function than
`oahu/`'s because the DC solve cannot fail to converge and there is no voltage to collapse.

For each island:

1. Sum mechanical power `pg`, frequency-adjusted demand `pl`, and total inertia
   `hs = Σ H·mva`.
2. Share the mismatch by inertia:
   `pe = pm − (H·mva / hs) × (pg − pl)` for synchronous units, `pe = pm` otherwise.
   This is the electrical consequence of the swing equation — the machines with the most
   stored energy absorb most of the imbalance in the first instant.
3. Build the injection vector `P` from `pe` at generator buses and frequency-adjusted
   demand at load buses.
4. **If `hs` is zero, skip the solve entirely** (`engine.js:150`). The island keeps the
   zero angles the function started with, so every branch inside it reports zero flow.
   An island with only inverter-coupled generation therefore shows no flows at all.
5. Compute every branch flow as `(θa − θb)/x × BASE`.

**Side effects:** sets `Sref`, `S.isl`, `S.P`, `S.th`, every `gen[i].pe` and every
`line[i].flow`. Does **not** log events, mark buses dead, or shed load — all of that is
in `step()`.

---

## 5.8 `tripLine(S, i, why, cat='trip')` and `tripGen(S, i, why, cat='gen')`

`engine.js:163`, `engine.js:168`.

Both are no-ops if the element is already out. Both clear state, stamp `tt`, and log.

> **Unlike `oahu/`, neither calls `network()`.** The caller must. Inside `step()` that is
> fine because `network(S)` runs at the end; a caller from outside — `town/ui.js:593`
> does exactly this — has to call `network(S)` itself. The oahu versions re-solve
> internally, so the two APIs are *not* interchangeable despite the matching names.

---

## 5.9 `step(S, dt) -> void`

`engine.js:174`. The richest function in the repository. In order:

```mermaid
flowchart TD
  A["S.t += dt"] --> B["fire due scheduled events<br/>(line or gen), cat 'start'"]
  B --> C{"for each island"}
  C --> D{"any synchronous<br/>machine left?"}
  D -->|no| E["kill the island:<br/>every bus dead, every gen off,<br/>log 'dark'"]
  D -->|yes| F["governors: AGC moves pset,<br/>droop sets target, tg lag on pm"]
  F --> G["battery: proportional to Δf,<br/>full output below −0.2 Hz"]
  G --> H["wind and solar: curtail above<br/>+0.5 Hz, otherwise avail"]
  H --> I["loads: demand × (1 + DLOAD·Δf/F0)"]
  I --> J["swing: df += F0/(2·hs)·(pg − pl)·dt<br/>applied to every bus in the island"]
  E --> C
  J --> C
  C -->|done| K["network(S)"]
  K --> L["heat += (L² − heat)·dt/TAU<br/>find worst zone-3 and worst thermal"]
  L --> M{"any L ≥ 1.8?"}
  M -->|yes| N["trip it, cat 'relay'"]
  M -->|no| O{"any heat ≥ 1?"}
  O -->|yes| P["trip it, cat 'trip'"]
  O -->|no| Q
  N --> Q{"for each live island"}
  P --> Q
  Q --> R["UFLS: for each stage not yet<br/>fired at this bus, shed its fraction"]
  R --> S2{"f below 57.5 Hz?"}
  S2 -->|yes| T["trip every synchronous unit"]
  S2 -->|no| U["over-speed: largest unit first,<br/>trip after 0.5 + rank seconds above 61.5"]
  T --> Q
  U --> Q
  Q -->|done| V{"island count rose?"}
  V -->|yes| W["log 'island'"]
  V -->|no| X
  W --> X{"S.cfg.op?"}
  X -->|yes| Y["operator(S, dt)"]
  X -->|no| Z
  Y --> Z["network(S) again"]
```

Three details worth holding on to:

- **One line trip per step, zone 3 before thermal.** Zone 3 is the fast protection, so it
  wins. As in `oahu/`, one trip per step lets each trip reshape the flows before the next
  is chosen.
- **UFLS stages latch per bus.** `S.bus[b].uf[k]` is set the first time stage `k` fires
  there and never cleared, so a frequency that dips, recovers and dips again does not
  shed twice at the same stage. There is no mechanism to restore shed load.
- **Over-speed trips are ordered.** Units are sorted by output, and unit at rank `r`
  needs `0.5 + r` seconds above 61.5 Hz. The first trip resets every unit's timer, so an
  island does not lose all its machines in the same instant.

---

## 5.10 `ptdf(S, I, k, u, d) -> number`

`engine.js:264`. A true DC PTDF, unlike `oahu/`'s finite-difference version: inject 1 MW
at `u`, withdraw 1 at `d`, solve the linear system once, read branch `k`'s flow.
Dimensionless (MW per MW). Sets `Sref = S` first.

---

## 5.11 `operator(S, dt) -> void`

`engine.js:272`. Structurally simpler than `oahu/`'s because DC sensitivities are exact
and cheap, so there is no trial-and-error.

- **Reaction delay 4 s** (`oahu/` uses 3 s).
- Targets the worst line above 100%; aims to bring it to **92%** of rating.
- `ups` are synchronous units with a governor (`R` non-zero) and more than 5 MW of
  headroom above `pset`. `dns` are units that can come down by more than 5 MW — for a
  synchronous unit that is `pset − pmin`, for wind or solar it is `avail`, and a battery
  is never chosen.
- Picks the single pair with the highest effectiveness `e`, requiring `e > 0.08`, and
  shifts `min(room, need/e)` MW.
- If the shift was not enough, sheds load: the load/generator pair with the best
  sensitivity, capped at 25% of that load's remaining served fraction.

> The threshold `e > 0.08` means the operator does nothing when no available pair has at
> least 8% effectiveness on the overloaded line, even if a less effective move would
> still help. **Inferred:** this is a guard against shifting a large amount of generation
> for a small benefit.

---

## 5.12 `mainIsland(S)` and `served(S)`

`engine.js:315`, `engine.js:317`.

`mainIsland` returns the live island with the most connected load, or `undefined` if
every island is dead. `served` returns total connected demand in MW.

---

## 5.13 `town/ui.js` highlights

| Name | Line | Meaning |
| --- | --- | --- |
| `iso(x, y, z)` | 5 | Fixed axonometric: `TW=64, TH=32, ZH=30`. No yaw or pitch — the camera pans and zooms only. |
| `DIST` | 97 | 14 districts, each a polygon plus a `sel` descriptor, used for hit testing |
| `OBJ`, `SHADOWS` | 114 | Scene graph, same pattern as `oahu/` |
| `SCEN` | 317 | Four scenarios: calm, heat, plant, storm |
| `SPEEDS` | 327 | `[.25, .5, 1, 2, 4, 8]` |
| `st` | 328 | Persisted settings: `sc, load, ren, op, follow, labels, sp` |
| `running`, `stepping` | 330 | Run/Pause and Step-to-next-event state |
| `loadColor(L)` | 378 | **Identical stops to `oahu/`'s.** Two copies, no shared source. |
| `phase()` | 512 | The status word in the header: Steady state, Overloaded, Cascading, Frequency swing, Disturbance, Recovered, Blackout |
| `outage(k)` | 579 | Local static check. Sets `Sref = S` by hand. |
| `chart()` | 600 | 90-second frequency trace with UFLS threshold lines |
| `CAT` | 506 | Nine event categories: start, trip, relay, island, shed, gen, dark, op, you. **No fallback for an unknown category** — `CAT[e.cat][1]` throws. |

The frame loop (`ui.js:702`) advances up to 500 sub-steps per frame at `DT = 0.02 × SPEEDS[st.sp]`, pushes a history point every 5 steps, and stops on an event when `stepping` is set or after 60 simulated seconds.

> `town/ui.js:638` indexes `CAT[e.cat][1]` with no guard, where `oahu/ui.js:698` has
> `catOf` falling back to `['Event', '#46555a']`. A new event category added to
> `town/engine.js` without a matching `CAT` entry will crash the log. This is the bug
> that was found and fixed in `oahu/` and never ported. See
> [08-limitations.md](08-limitations.md).
