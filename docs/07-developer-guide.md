# 7. Developer guide

[← Index](README.md)

## 8.1 The rules that will bite you first

These are not style preferences. Each one has a failure mode that has actually occurred
in this repository, recorded in `CHANGELOG.md` or `CLAUDE.md`.

### 1. Edit the parts, never `index.html`

`index.html` is generated and committed. Rebuild with `build.sh` and commit both. An edit
made directly to `index.html` is silently lost on the next build.

### 2. `engine.js` must contain no module syntax

The tests `eval` it. `import`, `export`, `require` and `module.exports` are all syntax
errors or undefined references in that context.

### 3. Anything a test uses must be a top-level `function`, `var` or `const`

The `eval` trick rewrites `const` to `var` so the names leak into the test's scope. A
top-level **`let` or `class` stays trapped inside the `eval`** and is invisible to the
test. `town/engine.js:131` is the one existing `let`, and every town test has to patch it
by hand with a second `.replace()`. Do not add another.

### 4. Loading is MVA, never MW

`S.line[i].mva / LINES[i].rate`. `S.line[i].flow` is real power and is for display only.
A thermal limit covers real and reactive current alike, which is the whole point of
`oahu/`'s lesson step 3.

### 5. Plant headroom is `pmax − gset`, never `pmax − G`

`S.G` carries the bus's renewable output as well as its dispatchable output. Waipahu is
the one bus with both, and it reads as over its limit if you use `S.G`. The operator's
own feasibility filter gets this wrong today; see [08-limitations.md](08-limitations.md).

### 6. Clear the canvas dash state on every branch that carries no power

The canvas keeps `lineDashOffset` and the dash array between strokes, and the moving
dashes are nothing but that offset. A branch drawn without clearing both inherits them
from whichever live branch was drawn before it, and a tripped line appears to be flowing.
A tripped branch is a static dash; a de-energized but intact one is solid.

### 7. `GZ` is added by `iso()`, so do not add ground height twice

The draw loop sets the module-level `GZ` per object before calling the object's closure.
Anything drawn **inside** that closure must not add `gz()` itself. `buildLP` stores
**absolute** z in `tw`, so the tower closure has to subtract its own `gc = gz(x, y)`
first (`ui.js:308`). Left in, towers on the Koolau float a hillside above their
conductors with their shadows still on the ridge. This bug was present from the first
terrain build and the 2.4× exaggeration is what finally made it visible.

### 8. The legend tracks `loadColor` by hand

`loadColor`'s stops are not evenly spaced, so on a 0–125% bar they sit at 0, 48, 68, 80
and 100 per cent of the width. The CSS gradient (`body.html:47`) and the tick positions
(`body.html:77`) both hard-code those figures, and the bar and the tick row must stay the
same width. Change the ramp and you must change both.

### 9. Every `logEv` category needs an entry in `CAT`

`oahu/ui.js:698` now falls back to `['Event', '#46555a']`, so a missing category gives a
wrong label rather than a crash. **`town/ui.js:638` has no fallback and still crashes.**

### 10. Nothing may reintroduce a paused state in `oahu/`

Run/Pause, Step to next event and Speed were removed. No control exists to resume from a
pause, so a pause is unrecoverable. `undo()` used to pause and must not.

## 8.2 Coding conventions

No linter, no formatter, no configuration file. The conventions are observed from the
source and are consistent across all four JavaScript files.

| | Convention |
| --- | --- |
| Indentation | 2 spaces |
| Semicolons | Always |
| Quotes | Single, template literals for interpolation |
| Declarations | `const` by default; `let` only for genuinely mutable module state |
| Functions | `function` for anything a test or another module calls; arrow `const` for short helpers |
| Line length | Long. Single-statement functions are routinely one line, and 150+ character lines are normal. |
| Naming | Short. `S` is the simulation, `I` an island, `L` a loading fraction, `l` a line, `b` a bus, `k`/`i`/`j` indices, `P`/`Q` injections. |
| Comments | Sparse, and they explain **why**, not what. Several are the only record of a design decision. |
| Section banners | `// ===== Name =====` marks each major region of a UI file |
| Dashes in names | En dash `–` between substation names (`Pearl City–Waipahu`), not a hyphen |

### On-page prose

`CLAUDE.md` is explicit:

- Written for ECE undergraduates who know KCL and Ohm's law but no power systems.
- Plain sentences, sentence case, **no em dashes**.

Copy about pointing must go through the `.g-fine` / `.g-coarse` spans, because there is
no hover on a touch screen.

### Documentation obligations for a change

| If you change | Also update |
| --- | --- |
| Anything a reader would notice | `VERSION` in `oahu/ui.js:837`, and name the version in `CHANGELOG.md` |
| Anything in `oahu/` | `ARCHITECTURE.md` if it quotes a number you moved (file sizes, test output, calibration) |
| A calibration number | `CLAUDE.md`'s calibration list and [06-testing.md](06-testing.md) |
| A fixed item from **Known gaps** | Remove it from the list and fold it into the entry that fixed it |
| Any part file | Rebuild and commit `index.html` |

`CHANGELOG.md` deliberately skips refactors and test-only changes. The page itself
carries no change log, only a version number.

## 8.3 Where to implement a new feature

```mermaid
flowchart TD
  Q{"What kind of change?"}
  Q -->|"Physics, protection, dispatch,<br/>contingency analysis"| E["engine.js<br/>no DOM, nothing the tests cannot eval"]
  Q -->|"Anything visible"| U["ui.js"]
  Q -->|"Network data"| D{"which model?"}
  D -->|oahu| T1["tools/mkdata.py, then regenerate<br/>NEVER hand-edit data.js"]
  D -->|town| T2["the literals at the top of town/engine.js"]
  Q -->|"Terrain"| T3["tools/mkterrain.py, then regenerate<br/>NEVER hand-edit terrain.js"]
  Q -->|"A lesson step"| L["the STEPS array in ui.js"]
  Q -->|"Markup or CSS"| B["body.html, or head.html for the palette tokens"]
  Q -->|"A new check"| TS["tests/, as a plain Node script that prints numbers"]
```

### Adding a lesson step

Append to `STEPS` (`oahu/ui.js:840`). A step is:

```js
{ t: 'Title',
  set: { load: 1.1, op: 0, sched: [{ t: 2, line: 55, why: 'faulted and tripped' }],
         view: [lon, lat] },
  body: () => `<p>...</p>`,
  task: 'What the reader has to do.',
  done: () => /* predicate over S */,
  ok: () => `What they just learned.`,
  help: { /* a button that takes them there */ } }
```

`goStep(i)` rebuilds the simulation from `set`, so **a step's text may assume only what
its own config produces**. `done()` is polled from `ui()` at most every 200 ms. If the
body contains interactive controls, wire them in `wire()` (`ui.js:939`).

Steps carry no `names` any more — every step whose task sends the reader somewhere has a
`help` button instead.

Remember `goStep` empties `ACTS`, so Reset step clears the action log too.

### Adding an event category

1. Call `logEv(S, 'yourcat', text, ref)` in the engine.
2. Add `yourcat: ['Label', '#hexcolour']` to `CAT` in the matching `ui.js`.
3. For `town/` this is mandatory, not optional — there is no fallback.

### Adding a bus, branch or plant to `oahu/`

You cannot, not directly: `data.js` is generated and `CLAUDE.md` forbids hand-editing it.
The supported path is to change the source case and re-export the AUX, or to add the
entity to `mkdata.py`'s one remaining hand-written table (`fuel`, `renk`) if it already
exists in the case. Bus coordinates are no longer hand-written: they come from the case's
own substation latitude and longitude, by way of `case.json`. Changing the case
invalidates the entire calibration.

### Porting a fix between the two models

`oahu/` and `town/` share no code. Their engines have parallel APIs — `newSim(cfg)`,
`step(S, dt)`, `islandOf`, `network`, `served`, `TOTAL`, `ptdf`, `operator` — so a fix in
one often belongs in the other, **by hand**. Check the signature before you assume they
match: `tripLine` calls `network()` internally in `oahu/` and does not in `town/`.

## 8.4 Debugging

### Model-side

Run it under Node. The engine is pure and the tests show the pattern:

```js
const fs = require('fs');
eval(fs.readFileSync('oahu/data.js', 'utf8').replace(/^const /gm, 'var '));
eval(fs.readFileSync('oahu/engine.js', 'utf8').replace(/^const /gm, 'var '));
const S = newSim({ load: 1.1 });
```

Useful probes:

```js
// Where is the grid tight?
LINES.map((l,i) => [l.n, S.line[i].mva / l.rate])
     .sort((a,b) => b[1]-a[1]).slice(0,5);

// Did a solve converge, and how hard was it?
S.isl.map(I => ({ n: I.buses.length, slack: BUSES[I.slack].n, it: I.it, loss: I.loss }));

// Who is low on volts?
BUSES.map((b,i) => [b.n, S.vm[i]]).filter(([,v]) => v && v < 0.95);

// Replay with full event text
for (let k = 0; k < 150/0.02; k++) step(S, 0.02);
S.events.forEach(e => console.log(e.t.toFixed(1), e.cat, e.text));
```

**If the solve is not converging,** check in this order: is the island actually
connected (`islandOf`)? does it have a bus with `pmax > 0`? are the injections sane
(`S.P`, `S.Q`)? is `S.lossFrac` plausible? A `vm` of 0 for a bus inside the island means
`acSolve` returned `ok: 0` and `network()` fell through to its shedding path.

**If a number is wrong but the solve converges,** run `acref.js` first. If that still
passes, the solver is fine and the problem is in balancing, dispatch or the branch-flow
reporting.

### Browser-side

Build with `DEBUG=1` and use `window.__gt`. Common moves:

```js
__gt.goStep(6)                        // jump to step 7 (zero-indexed)
__gt.S.events.map(e => [e.t, e.cat, e.text])
__gt.S.line.filter(s => !s.on).length
__gt.toScr(__gt.iso(x, y))            // world point to canvas coordinates
__gt.gzw(x, y)                        // ground height, for diagnosing GZ problems
__gt.TG.h[j * __gt.TERRAIN.nx + i]    // a raw terrain cell
__gt.undo()                           // pop the undo stack
__gt.UNDO.length
```

**If the page freezes,** look in the console. There is no error boundary: an exception
inside `frame()` stops `requestAnimationFrame` permanently and nothing on screen says so.

**If something is drawn in the wrong place vertically,** suspect `GZ` double-counting.
Compare `__gt.gzw(x, y)` against the z the object is passing to `iso`.

**If a tripped line looks like it is flowing,** it inherited the dash state. Find the
branch drawn immediately before it.

**If a label is missing,** `shown` and `labN` in `__gt` report what the last frame
actually drew.

### Data-generation side

`prep_pw.py`, `prep.py`, `mkdata.py` and `mkterrain.py` all print a summary. Run them with `python3 -I`
so neither `PYTHONPATH` nor the script's own directory can shadow a stdlib module —
particularly relevant for `mkterrain.py`, which writes into a cache directory it also
reads from.

The PowerWorld path is offline already: it reads a local AUX file.

```sh
python3 -I oahu/tools/prep_pw.py data/Hawaii_20261130/Hawaii_20261130.AUX
```

To run the GridKit cross-check offline, against a local clone:

```sh
GRIDKIT_CASES=/path/to/GridKit/cases python3 -I oahu/tools/prep.py
```

Running both and diffing `case.json` is the only real test the extraction has, and it
has earned it: it is what found the six out-of-service generators and the five misread
bus types.

Terrain tiles are cached in `oahu/tools/.tiles` (gitignored). Delete it to refetch.

## 8.5 Contribution workflow

There is no `CONTRIBUTING.md`, no PR template, no CI and no issue template. The practice
visible in the repository is:

1. Edit the parts.
2. `sh oahu/build.sh` (and/or `sh town/build.sh`). Commit the regenerated `index.html`
   with the change.
3. Run the model checks that touch what you changed. Diff the numbers against
   [06-testing.md](06-testing.md) by eye.
4. If you changed `oahu/` rendering or UI, check it in a browser in light, dark and at
   420 px wide.
5. Bump `VERSION` if a reader would notice.
6. Write the `CHANGELOG.md` entry: what changed, and when it is not obvious, what was
   wrong before. Move any now-fixed **Known gaps** item into your entry.
7. Update `ARCHITECTURE.md` if you moved a number it quotes.

On Windows with `core.autocrlf=true`, a rebuild always shows the six `build.sh` wrapper
lines as modified. Commit it or `git checkout --` it; it is harmless either way.

### Things to leave alone unless you mean to

- `data.js` and `terrain.js` — generated.
- The 2.4 vertical exaggeration — three separate things depend on it (`W2M`,
  `onHill`'s threshold, and the colour bands) and it is the fix for a defect, not a
  decoration.
- The no-reactive-load rule in `oahu/` — the fidelity ceiling is the source case's, and
  adding reactive load would destroy `acref.js`, the only check with a right answer.
- The one-trip-per-`step()` rule — the cascade's whole character depends on it.
- The About dialog's shape: one line and the version, everything else behind a
  `<summary>`. It was a long scroll before, and a reader who has to scroll to the first
  paragraph does not read it.
