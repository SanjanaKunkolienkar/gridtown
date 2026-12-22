# 2. System architecture

[← Index](README.md)

## 2.1 The shape of the system

There is no server, no build tool and no package manifest. Each explainer is a set of
source fragments concatenated by a five-line POSIX shell script into one HTML file. That
file is committed to version control alongside its sources.

```mermaid
flowchart LR
  subgraph gen["Generated once, committed"]
    direction TB
    AUX["PowerWorld AUX export<br/>(data/Hawaii_20261130, local)"] --> PREP["tools/prep_pw.py"]
    GK["GridKit Hawaii case<br/>(pinned commit, network)"] -.cross-check.-> PREP2["tools/prep.py"]
    PREP --> CJ["tools/case.json"]
    PREP2 -.-> CJ
    CJ --> MKD["tools/mkdata.py"]
    MKD --> DJS["data.js"]
    TILES["AWS Terrain Tiles<br/>(20 PNGs, network)"] --> MKT["tools/mkterrain.py"]
    MKT --> TJS["terrain.js"]
  end

  subgraph src["Hand-written sources"]
    direction TB
    HEAD["head.html"]
    BODY["body.html"]
    ENG["engine.js<br/>model, no DOM"]
    UI["ui.js<br/>renderer, lesson, DOM"]
  end

  DJS --> BUILD
  TJS --> BUILD
  HEAD --> BUILD["build.sh<br/>cat, in order"]
  BODY --> BUILD
  ENG --> BUILD
  UI --> BUILD
  BUILD --> IDX["index.html<br/>self-contained, committed"]

  DJS -.->|eval| TESTS["tests/*.js<br/>node, no runner"]
  ENG -.->|eval| TESTS
  TJS -.->|eval| TESTS
```

Two consequences follow from this shape and drive most of the design:

1. **The page cannot fetch anything at run time.** All data must be embedded as literal
   JavaScript before the build. This is why the elevation grid is base64 inside the page
   rather than a `.tif` fetched on demand.
2. **The tests cannot import anything.** With no module system there is no `require`
   target, so each test reads `engine.js` as text, rewrites `const` to `var`, and
   `eval`s it so the top-level names land in the test's scope. This constrains what
   syntax `engine.js` may contain. See [07-developer-guide.md](07-developer-guide.md).

## 2.2 Directory structure

```
gridtown/
├── ARCHITECTURE.md          Long-form account of oahu/ for a non-programmer
├── CHANGELOG.md             Running log of changes, newest first, with Known gaps
├── CLAUDE.md                Working rules and calibration for AI-assisted edits
├── README.md                Short public overview of both explainers
├── .gitignore
│
├── oahu/                    Primary explainer: AC solve on a real published case
│   ├── head.html            <head>: meta, fonts, :root CSS palette          (27 lines)
│   ├── body.html            All markup and the rest of the CSS            (296 lines)
│   ├── data.js              GENERATED. BUSES, BR, REF                      (39 lines)
│   ├── terrain.js           GENERATED. TERRAIN, base64 heightfield          (1 line)
│   ├── engine.js            Model. No DOM. Loaded by tests.               (507 lines)
│   ├── ui.js                Renderer, camera, panels, lesson, tour       (1222 lines)
│   ├── build.sh             Concatenate into index.html                     (5 lines)
│   ├── index.html           GENERATED, COMMITTED                         (2098 lines)
│   ├── tests/
│   │   ├── acref.js         Solve vs the case's own solved state           (42 lines)
│   │   ├── cascade.js       N-1 scan and cascade replay                    (20 lines)
│   │   └── terrain.js       Heightfield sanity                             (30 lines)
│   └── tools/
│       ├── prep_pw.py       PowerWorld AUX -> case.json                   (203 lines)
│       ├── prep.py          Fetch GridKit -> case.json. Cross-check.      (111 lines)
│       ├── mkdata.py        case.json -> data.js                           (90 lines)
│       ├── mkterrain.py     Terrain tiles -> terrain.js                   (217 lines)
│       ├── dc.py            Legacy DC-vs-AC check. numpy + networkx.       (47 lines)
│       ├── case.json        GENERATED intermediate, committed
│       └── .tiles/          GENERATED PNG cache, gitignored
│
└── town/                    Earlier explainer: DC flow plus frequency dynamics
    ├── head.html                                                           (27 lines)
    ├── body.html                                                          (152 lines)
    ├── engine.js            Model, data inline at the top                 (317 lines)
    ├── ui.js                                                              (731 lines)
    ├── build.sh                                                             (4 lines)
    ├── index.html           GENERATED, COMMITTED                         (1233 lines)
    └── tests/
        ├── t_kcl.js         KCL and island-balance residuals                (7 lines)
        ├── t_dyn.js         Every single-line outage at two load levels     (12 lines)
        └── t_sc.js          Named scenarios                                 (12 lines)
```

`oahu/` and `town/` share **no code at all**. They have deliberately parallel APIs —
`newSim(cfg)`, `step(S, dt)`, `islandOf`, `network`, `served`, `TOTAL`, `ptdf`,
`operator` — so a fix in one often belongs in the other, but it must be ported by hand.

## 2.3 Module responsibilities

### `oahu/`

| Module | Responsibility | May touch the DOM? |
| --- | --- | --- |
| `data.js` | Declares `BUSES`, `BR`, `REF`. Pure data, generated, never hand-edited. | — |
| `terrain.js` | Declares `TERRAIN`. One object: grid dimensions, origin, cell size, step and base64 bytes. Generated. | — |
| `engine.js` | Everything that computes a power system answer: Y bus, Newton-Raphson, islanding, balancing, flows, heating, tripping, contingency analysis, the automatic operator. | **No.** Enforced by the tests, which run it under Node. |
| `ui.js` | Everything else: terrain decode and shading, isometric projection, camera, scene graph, canvas drawing, hit testing, pointer and keyboard input, side panel, hover card, both logs, the lesson, the tour, undo, `localStorage`. | Yes |

The boundary is one-directional. `engine.js` knows nothing about `ui.js`. `ui.js` reads
many names from `engine.js` — confirmed by grep over `oahu/ui.js`:

| Name from `engine.js` | References in `ui.js` |
| --- | --- |
| `LINES` | 38 |
| `BUSES` | 16 |
| `demand` | 14 |
| `step` | 14 |
| `outage` | 12 |
| `clamp` | 20 |
| `served` | 5 |
| `TOTAL` | 5 |
| `tripLine` | 3 |
| `newSim`, `closeLine`, `contFlows` | 2 each |
| `islandOf`, `network`, `nMinus1` | 1 each |

Note `clamp` in particular: it is declared in `engine.js:27` and used heavily by
`ui.js`, including by terrain shading. This is a real coupling that is easy to miss, and
it means `ui.js` cannot be loaded without `engine.js` even in principle. `ui.js` never
calls `operator()` or `dispatch()` directly; both are invoked from inside `step()` and
`newSim()`.

### `town/`

| Module | Responsibility |
| --- | --- |
| `engine.js` | Network data inline (`BUSES`, `LINES`, `GENS`, `LOADS`), DC solve, frequency dynamics, protection, operator. |
| `ui.js` | Isometric scene with fixed camera axes, district hit shapes, frequency chart, angle strip, scenario chips, settings. |

`town/engine.js` holds a module-level mutable `Sref` (`town/engine.js:131`) that
`angles()` reads instead of taking the simulation as a parameter. See
[08-limitations.md](08-limitations.md).

## 2.4 Build pipeline

`oahu/build.sh` in full:

```sh
#!/bin/sh
# Assemble index.html from the parts. DEBUG=1 adds a window.__gt test hook.
cd "$(dirname "$0")"
{ cat head.html body.html; printf '<script>\n{\n'; cat data.js terrain.js engine.js ui.js; [ -n "$DEBUG" ] && echo 'window.__gt={...};'; printf '}\n</script>\n</body>\n</html>\n'; } > index.html
wc -c index.html
```

Three things to understand:

1. **Order is load-bearing.** `data.js` and `terrain.js` declare the constants that
   `engine.js` and `ui.js` read at declaration time, not inside functions. `engine.js:11`
   evaluates `BUSES.length` immediately; `ui.js:87` decodes `TERRAIN` immediately. Swap
   the order and the page throws on load.
2. **The four scripts are wrapped in one bare block `{ ... }`.** This gives them a shared
   lexical scope that is private to the block and does not leak onto `window`. Every
   top-level `const`/`let` in the four files is therefore visible to the other three and
   invisible to anything outside.
3. **`head.html` and `body.html` are not closed.** `head.html` ends with `<body>` and
   `body.html` ends mid-document; `build.sh` emits the closing `</body></html>`. Neither
   fragment is independently valid HTML.

`town/build.sh` is the same minus the `data.js`/`terrain.js`/`DEBUG` parts.

## 2.5 Runtime execution flow (`oahu/`)

```mermaid
flowchart TD
  LOAD["Script block evaluates"] --> D1["data.js: BUSES, BR, REF"]
  D1 --> D2["terrain.js: TERRAIN"]
  D2 --> D3["engine.js: LINES built from BR<br/>circuit numbering, tau, series admittance"]
  D3 --> D4["ui.js top level: decode TERRAIN into TG,<br/>build SITES, buildLP, populate OBJ, sort"]
  D4 --> START["start(saved)"]
  START --> NS["newSim({load:1})"]
  START --> GS["goStep(saved step or 0)"]
  GS --> RAF["requestAnimationFrame(frame)"]

  RAF --> FRAME{"frame(now)"}
  FRAME -->|"N-1 sweep running"| SWEEP["advance sweep index<br/>view = contFlows(S, k)"]
  FRAME -->|"pinned preview up"| HOLD["model does not advance"]
  FRAME -->|"otherwise"| ADV["acc += dt<br/>while acc >= DT: step(S, DT)"]
  ADV --> EV["onEvents(): queue bursts for new events"]
  SWEEP --> ANIM
  HOLD --> ANIM
  EV --> ANIM["advance dash offsets, turbine angle,<br/>ease camera, ease yaw and pitch"]
  ANIM --> DRAW["draw()"]
  DRAW --> UIT["ui() throttled to 200 ms"]
  UIT --> RAF
```

`DT` is fixed at `0.02` s (`oahu/ui.js:4`). The accumulator loop is capped at 400
sub-steps per frame (`oahu/ui.js:1187`), so a tab that was backgrounded for a long time
catches up by at most 8 simulated seconds per frame rather than freezing.

There is no pause. `CLAUDE.md` states this as an invariant: no control exists to resume
from a paused state, so nothing may introduce one.

## 2.6 Model execution flow: one `step()`

```mermaid
flowchart TD
  S0["step(S, dt)"] --> T["S.t += dt"]
  T --> SCH{"any scheduled<br/>outage due?"}
  SCH -->|yes| TL1["tripLine(S, e.line, ..., 'start')"]
  SCH -->|no| HEAT
  TL1 --> HEAT["for each in-service branch:<br/>L = mva / rate<br/>heat += (L² − heat)·dt/tau"]
  HEAT --> HOT{"hottest branch<br/>with heat ≥ 1?"}
  HOT -->|yes| TL2["tripLine(...)  one per step"]
  HOT -->|no| OP
  TL2 --> OP{"S.cfg.op set?"}
  OP -->|yes| OPR["operator(S, dt)"]
  OP -->|no| END["return"]
  OPR --> END

  TL1 --> NW1["network(S)"]
  TL2 --> NW2["network(S)"]
  OPR --> NW3["network(S) if a move was applied"]
```

Note that `network(S)` is called from inside `tripLine`, `closeLine` and `operator`, not
from `step` directly. A step in which nothing trips and the operator does nothing
performs **no power flow solve at all** — it only integrates conductor heat using the
`mva` values left by the last solve. This is the main reason the model is cheap enough
to run at 50 Hz.

## 2.7 `network()`: balance then solve

`oahu/engine.js:232`. This is the heart of the model.

```mermaid
flowchart TD
  N0["network(S, quiet)"] --> ISL["S.isl = islandOf(S)<br/>union-find over in-service branches"]
  ISL --> LOOP{"for each island"}
  LOOP --> LIVE["live = buses not already dead"]
  LIVE --> CAP{"total pmax below 1 MW<br/>in this island?"}
  CAP -->|yes| DARK["mark every bus dead<br/>log 'dark'"]
  CAP -->|no| TGT["target = load × (1 + S.lossFrac)<br/>need = target − ren − gen"]
  TGT --> NEED{"need > 0?"}
  NEED -->|yes| HEAD{"headroom ≥ need?"}
  HEAD -->|yes| ALLOC["raise plants pro rata<br/>by headroom"]
  HEAD -->|no| SHED["raise everything to max,<br/>scale every served fraction<br/>log 'shed'"]
  NEED -->|"no, surplus"| CUT["back plants off pro rata,<br/>then curtail renewables"]
  ALLOC --> SOLVE
  SHED --> SOLVE
  CUT --> SOLVE["acSolve(live, P, Q, warm start)"]
  SOLVE --> OK{"converged?"}
  OK -->|yes| STORE["store vm, th, qg<br/>slack absorbs losses<br/>accumulate island loss"]
  OK -->|no| UVLS["shed 8% of served, re-solve<br/>up to 6 attempts"]
  UVLS --> OK2{"converged now?"}
  OK2 -->|yes| LOGU["log 'uvls'"] --> STORE
  OK2 -->|no| COLL["mark island dead<br/>log 'collapse'"]
  STORE --> LOOP
  DARK --> LOOP
  COLL --> LOOP
  LOOP -->|done| FLOWS["S.lossFrac = clamp(totLoss/totLoad, 0, 0.25)<br/>branchFlow for every branch"]
```

`S.lossFrac` is a feedback term: this solve's loss fraction becomes the next solve's
generation over-allocation target (`oahu/engine.js:251`, `oahu/engine.js:301`). It starts
at `0.016` (`oahu/engine.js:195`) and is clamped to `[0, 0.25]`. The island's slack
machine absorbs whatever the pre-allocation got wrong.

## 2.8 `acSolve()`: the Newton-Raphson loop

`oahu/engine.js:57`.

```mermaid
flowchart TD
  A0["acSolve(S, buses, Psch, Qsch, warm, skip)"] --> INIT["initialise vm from warm start,<br/>bus setpoint, or 1.0"]
  INIT --> SL{"a bus with bt === 2<br/>in this island?"}
  SL -->|yes| USE["use it as slack"]
  SL -->|no| BIG{"any bus with pmax > 0?"}
  BIG -->|no| DEAD["return {ok:0, dark:1}"]
  BIG -->|yes| MAX["slack = largest pmax"]
  USE --> TINY
  MAX --> TINY{"fewer than 2 buses?"}
  TINY -->|yes| TRIV["return {ok:1}, flat voltage"]
  TINY -->|no| Y["build dense G and B<br/>series admittance + half charging + shunt"]
  Y --> OUTER{"outer loop, max 8"}
  OUTER --> INNER{"inner loop, max 25"}
  INNER --> CALC["calc(): P and Q at every bus"]
  CALC --> MIS["mismatch vector:<br/>ΔP at every non-slack bus,<br/>ΔQ at every PQ bus"]
  MIS --> CONV{"max mismatch<br/>below 1e-10 pu?"}
  CONV -->|yes| DONE["ok = 1, break"]
  CONV -->|no| JAC["assemble Jacobian H, N, M, L"]
  JAC --> LIN["solveLin: Gaussian elimination<br/>with partial pivoting"]
  LIN --> SING{"singular?"}
  SING -->|yes| FAIL["break, ok stays 0"]
  SING -->|no| UPD["θ += Δθ, V ×= (1 + ΔV/V)"]
  UPD --> SANE{"V between 0.25 and 2.5 pu?"}
  SANE -->|no| FAIL
  SANE -->|yes| INNER
  DONE --> QLIM["check every PV bus against<br/>its machine's qmin and qmax"]
  QLIM --> SW{"any bus exceeded?"}
  SW -->|yes| CONV2["convert to PQ at the limit,<br/>ok = 0, repeat outer"]
  CONV2 --> OUTER
  SW -->|no| RET["return {ok, vm, th, qg, slack, it, pslack}"]
```

The voltage update on line 160 is **multiplicative**: `v[i] *= 1 + dx[iv[i]]`. The
Jacobian is therefore in the ∂Q/∂(V/V) form, which is why the `N` and `L` blocks carry a
`v` factor that the conventional ∂Q/∂V form would not.

## 2.9 Data flow for one user action

A right-click on a branch, which is the lesson's central interaction:

```mermaid
sequenceDiagram
  participant U as User
  participant UI as ui.js
  participant E as engine.js
  U->>UI: pointerdown (button 2)
  U->>UI: pointerup, moved ≤ 4 px
  UI->>UI: sel = hit(x, y)
  UI->>UI: mark('Tripped ...')
  Note over UI: structuredClone(S) pushed onto UNDO<br/>entry appended to ACTS
  UI->>E: tripLine(S, i, 'was opened by you', 'you')
  E->>E: record s.before and s.lost, then clear s.on
  E->>E: logEv('you')
  E->>E: islandOf, log 'island' if split count rose
  E->>E: network(S)
  Note over E: rebalance, acSolve per island,<br/>recompute every branch flow
  E-->>UI: S mutated in place
  UI->>UI: ui(true): details, logs, HUD, step done() check
  loop every frame until settled
    UI->>E: step(S, 0.02)
    E->>E: heat integration, maybe another trip
  end
```

Note that `tripLine` is synchronous and completes the full re-solve before returning.
The cascade that follows is *not* inside it: subsequent trips happen one per `step()`,
which is what spreads the step 7 cascade over about 78 simulated seconds.

## 2.10 State ownership

```mermaid
flowchart LR
  subgraph engine["engine.js owns"]
    SS["S: the simulation state<br/>t, cfg, events, bus, line,<br/>gset, ren, G, P, Q, vm, th, qg,<br/>isl, loss, lossFrac, nIsl, sched"]
  end
  subgraph uijs["ui.js owns"]
    CAM["cam, YAW, PITCH, W, H, dpr"]
    SEL["sel, hov, view, sweep, n1"]
    LES["cur, done, st, free1"]
    HIST["UNDO and ACTS"]
    SCENE["OBJ, SHADOWS, LP, SITES, TG"]
  end
  subgraph browser["Browser owns"]
    LS["localStorage:<br/>gridtown-oahu-step<br/>gridtown-oahu-hello<br/>gridtown-oahu-tour<br/>gridtown-oahu-gest"]
    HOT["window.claude.hot<br/>snapshot / ready"]
  end
  uijs -->|reads and mutates| engine
  uijs --> browser
```

`ui.js` mutates `S` directly in two places outside the engine's own functions: the step 8
shift slider writes `S.gset[KAL]` and `S.gset[WAI]` then calls `network(S)`
(`oahu/ui.js:947`), and the operator checkbox writes `S.cfg.op` (`oahu/ui.js:954`).
Everything else goes through `tripLine`, `closeLine`, `step` or a full `reset()`.

## 2.11 Persistence

`oahu/` writes four `localStorage` keys, every one wrapped in `try`/`catch` so that a
blocked storage API degrades rather than throws:

| Key | Written at | Meaning |
| --- | --- | --- |
| `gridtown-oahu-step` | `ui.js:926` | Current lesson step index |
| `gridtown-oahu-hello` | `ui.js:1065`, `ui.js:1068` | Welcome dialog has been seen |
| `gridtown-oahu-tour` | `ui.js:1148` | Tour has been opened at least once |
| `gridtown-oahu-gest` | `ui.js:466` | Pan/rotate hint has been retired |

In addition, both explainers mirror state through `window.claude.hot.snapshot` /
`window.claude.hot.ready` (`oahu/ui.js:1078`, `oahu/ui.js:1222`) so that the page
survives a hot reload when hosted as an artifact. `oahu/` snapshots
`{step, free1, done}`; `town/` snapshots the whole `st` settings object.

`gridtown-oahu-tour` is **written but never read**. `ui.js:1148` sets it inside
`tourOpen()`, and a grep for `TKEY` and for the literal key across `ui.js` finds no
corresponding `getItem`. The other three keys are all read back: `gest` at `ui.js:468`,
`step` at `ui.js:1211`, `hello` at `ui.js:1219`.

**Inferred:** the tour key is a vestige of the period before the welcome card, when the
tour opened itself on a first visit and needed to know whether it already had. See
[08-limitations.md](08-limitations.md).
