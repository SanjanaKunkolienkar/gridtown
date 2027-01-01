# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# GridTown project notes

Three browser-only explainers of power grid behavior. No package.json, no bundler, no
dependencies: each one builds into a single self-contained `index.html`. `oahu/` and `town/` are
isometric dioramas about reliability; `carolina/` is a flat map about markets.

`ARCHITECTURE.md` is the long-form account of `oahu/` and `carolina/`, written for a
reader who has never programmed: the power system and market ideas, every file, where
the data came from, the solvers, the renderers, the lessons, the tests and the rules
that are easy to break. Book one is `oahu/` in parts 1 to 9, book two is `carolina/` in
parts 10 to 17, and part 18 is a shared glossary. The two books are independent except
that book two leans on 1.2, 1.3 and 2.3. It quotes measured numbers (file sizes, test
output, calibration), so a change that moves any of those has to move them there too.
It does not cover `town/`.

## Keeping the log

`CHANGELOG.md` is the repo record of what changed and why, newest first, under a
version heading. Say what changed and, when it is not obvious, what was wrong
before. Skip refactors and test-only changes. Its **Known gaps** list holds
problems found but not fixed; take an item out when it is fixed and move it into
the entry that fixed it. It is a developer's file: the page itself carries no
change log, only a version number.

`VERSION` in `oahu/ui.js` is what the About box reports, filled into `#ver` at
start. Bump it with anything a reader would notice, and name the version in
`CHANGELOG.md`.

The About dialog opens as **one line and the version**, everything else behind a
`<summary>`: the case notes, what the model leaves out, and the island. Keep it
that way; it was a long scroll before, and a reader who has to scroll to the
first paragraph does not read it.

## Commands

Build. `build.sh` is POSIX `sh`, so run it with the Bash tool, not PowerShell.

```sh
sh oahu/build.sh              # parts -> oahu/index.html
DEBUG=1 sh oahu/build.sh      # same, plus a window.__gt hook for browser tests
sh town/build.sh              # parts -> town/index.html
sh oahu/build-sc.sh           # parts + the South Carolina case -> oahu/index-sc.html
sh oahu/build-open.sh         # parts + caseload.js -> oahu/open.html, the case viewer
```

Model checks. Plain Node scripts, nothing to install, no test runner and no pass/fail: they print numbers to read against the calibration below.

```sh
node oahu/tests/acref.js              # does the AC solve reproduce the case's own solved state?
node oahu/tests/cascade.js 1.0        # N-1 scan at 100% demand (2 marginal violations, see below)
node oahu/tests/cascade.js 1.02       # N-1 scan at 102%, and the cascade each violation causes
node oahu/tests/cascade.js 1.02 55 0  # one run: load factor, line index, operator 0/1
node town/tests/t_kcl.js              # KCL and island-balance residuals (expect ~1e-13)
node town/tests/t_dyn.js              # every single-line outage, at two load levels
node town/tests/t_sc.js heat heatop   # named scenarios from the table at the top of that file
node oahu/tests/terrain.js            # heightfield sanity: land share, peak, no substation in water
node oahu/tests/portable.js           # the same engine on the 500-bus South Carolina case, against its own solved state
node oahu/tests/portable.js ../data.js  # the same comparison on Hawaii, as a control
node oahu/tests/caseload.js           # read the Hawaii AUX in JavaScript, against the committed data.js
node oahu/tests/caseload.js <file>    # read any other PowerWorld AUX and solve it
node carolina/tests/toy.js            # the 2, 3 and 6-bus answers against arithmetic done by hand
node carolina/tests/opfref.js         # does the DC OPF reproduce MATPOWER's own answer? prints PASS or FAIL
node carolina/tests/sweep.js          # audit every demand, weather, outage and rating case for self-consistency
```

The two `carolina/` verdict tests are the only ones in the repo that pass or fail, because they
have something exact to check against: `opfref.js` has MATPOWER, and `toy.js` has arithmetic that
was done before any code ran. The rest print numbers to read.

Regenerating `oahu/data.js` needs only stdlib Python. `prep_pw.py` reads the PowerWorld AUX export in
`data/Hawaii_20261130/` and writes `tools/case.json`, then `mkdata.py` writes `data.js`. The AUX comes out of
PowerWorld with File > Save Case As; the educational edition handles a case this size. `prep.py` is the older
path and writes the same `case.json` from ORNL/GridKit over the network (set `GRIDKIT_CASES` for a local
clone); the two agree exactly on every field but generator status and bus type. `tools/dc.py` is the old DC-against-AC check and still needs numpy; nothing depends on it now.

`oahu/terrain.js` is regenerated the same way, by `python -I oahu/tools/mkterrain.py`. It fetches 20
elevation tiles into `oahu/tools/.tiles` (gitignored) and decodes the PNGs with stdlib `zlib`, so it needs
no third-party package either. Delete that cache to refetch.

Regenerating `carolina/data.js` needs only stdlib Python: `python -I carolina/tools/prep_sc.py` reads
`data/ACTIVSg500/case_ACTIVSg500.m` for the network, costs and fuels and `data/ACTIVSg500/ACTIVSg500.aux`
for substation coordinates, and joins them on bus number. It also emits a `geo` block, the lat/lon
origin and the kilometres per degree, so that anything else that needs the same projection can read it
back rather than re-derive it. Regenerating `carolina/tests/ref.json` needs MATLAB and MATPOWER:
`matlab -batch "run('D:/Github/gridtown/carolina/tools/mkref.m')"`.

`carolina/terrain.js` is regenerated by `python -I carolina/tools/mkterrain.py`, the same way
`oahu/terrain.js` is and with the same stdlib-only PNG decoder. It fetches 36 AWS Terrain Tiles at
zoom 9 into `carolina/tools/.tiles` (gitignored) and writes a 161 x 149 height grid at about 2 km a
cell, one byte each (metres/8), base64 in the page. It reads `geo` out of `data.js`, so the
heightfield and the network cannot drift apart. Do not hand-edit either file.

## Layout
- Each explainer is built from parts into one self-contained `index.html`: `head.html` + `body.html` + `about.html?` + `<script>{ data.js? terrain.js? engine.js lesson.js? ui.js }</script>`. Edit the parts, never `index.html` directly; rebuild with `build.sh`.
- `index.html` is generated but committed. Rebuild it and commit it along with any change to the parts.
- `engine.js` is pure model code (no DOM) and is loaded by the Node tests in `tests/`. Keep it that way.
- `ui.js` holds the canvas renderer, camera, panels and the machinery the lesson drives. The lesson's
  own text is `lesson.js`, a part of its own, so that one renderer can carry more than one of them.
  `about.html` holds the welcome card and the About dialog, which are about a place as well.
- `oahu/`, `town/` and `carolina/` share no code. `town/` is the earlier, richer model; `oahu/` runs on real case data and carries the lesson; `carolina/` is a separate subject (markets, not reliability) with its own engine. Their engines have parallel APIs (`newSim(cfg)`, `step(S, dt)`, `islandOf`, `network`, `served`, `TOTAL`, `ptdf`, `operator`), so a fix in one often belongs in the other, by hand.
- On Windows `core.autocrlf=true` checks `index.html` out with CRLF, while `build.sh` writes its six wrapper lines with LF. A rebuild therefore always shows those lines as modified. It is harmless: commit it or `git checkout --` it.

## How the tests reach engine.js
- They do not import it. Each test `eval`s the source with `const ` rewritten to `var ` so the top-level names leak into the test's scope.
- So `engine.js` must contain no `import`, `export`, `require` or `module.exports`, and anything the tests use must be a top-level `function`, `var` or `const`. A top-level `let` or `class` stays trapped inside the eval: the town test already has to patch `let Sref` by hand.

## Oahu model (oahu/)
- Full AC power flow (Newton-Raphson, polar) on the Texas A&M Hawaii 37-bus case (89 branches, 1,136 MW), from a PowerWorld AUX export of the case. ORNL/GridKit was the source until Dec 2026 and `tools/prep.py` still reads it, as a cross-check.
- Buses are PQ, PV or slack. A PV bus holds `BUSES[i].vs` until its machine runs out of vars, then becomes PQ at the limit. Each island picks its own slack, which carries that island's losses.
- The case has **unity power factor loads**: no reactive load anywhere. The reactive sources are generator vars, line charging (77 of 89 branches) and one 32 MVAr shunt capacitor at Palm, which the AUX states outright and which GridKit's device list omits (`prep.py` recovers it from the solved state). Do not add reactive load; the fidelity ceiling here is the source's.
- `data.js` is generated by `tools/mkdata.py`. Do not hand-edit it. It carries a `REF` block holding the case's own solved state.
- `newSim(cfg)` takes `{load, op, sched: [{t, line}]}`; `load` is a multiplier on every bus load. Planning helpers that do not disturb the sim: `nMinus1`, `contFlows`, `outage`.
- Loading is **apparent power**: `line[i].mva / LINES[i].rate`, and `rate` is the case's MVA rating. `line[i].flow` is real power and is for display only. Never compute loading from `flow`.
- Calibration the lesson depends on; re-check after any engine change:
  - `tests/acref.js`: the solve must land on the case's own state, in 8 iterations. |V| within 5.3e-5 pu, branch P within 0.06 MW, losses 18.38 MW against the case's 18.39.
  - 100% demand: 2 radial outages split the grid; 2 marginal N-1 violations: losing either Haleiwa–Wahiawa circuit puts the other at 100.07%. Lowest post-contingency |V| is 0.9523 at Mililani. Pearl City–Waipahu circuits go 78 → 99 MVA on losing one.
  - **102% demand is what steps 6, 7 and 8 run at**, not 110%. Six units of the fleet are out of
    service in the case, so dispatchable headroom is 188 MW, and by 107% there is not enough of it
    left for redispatch to fix anything. 8 N-1 violations; max base loading 0.802.
  - Tripping Pearl City–Waipahu #1 (line index 55) at 102% cascades to 12 branches out and 503 MW
    lost of 1,159 (56.6% served), leaving 10 towns dark and 16 fully lit. The surviving three sit
    at 101% and take 34 s to overheat: 1% over a limit is slow, and step 7's text says so because
    the reader watches it in real time.
  - A shift of about 15 MW or more from Waipahu to Kalaeloa stops it. The slider stops at 65 MW
    because that is Kalaeloa's whole spare capacity. The automatic operator picks 40 MW.
  - **The free-play step's demand slider stops at 105%.** That is the last demand at which a shift
    inside the dial's 65 MW travel still saves the grid. Measured at every whole per cent from 100
    to 110: 0 to 65 MW at 100%, 5 to 65 at 101%, 15 to 65 at 102%, 25 to 65 at 103%, 35 to 65 at
    104%, 50 to 65 at 105%, and empty from 106% up. Do not widen the dial without re-running that
    sweep. The window has no upper edge any more: under the old flat shedding too large a shift
    overloaded the other side, and it stopped doing so when the shedding went to whole feeders.
  - That cascade's first trip is at t = 35.2 s and its last event at t = 48.2 s, with no long pause
    inside it: the one long wait is the 34 s of heating before the first trip. The step 7 `done()`
    waits for a lull **and** for nothing to be over its limit, so a lull on its own is not the end.
- **`oahu/` is two locations, not one.** `index.html` is Oahu and `index-sc.html` is the 500-bus
  ACTIVSg500 South Carolina case, and they share `engine.js`, `ui.js`, `head.html` and `body.html`
  byte for byte. Only three parts differ: the case (`data.js` / `data-sc.js`, from `tools/mkdata.py`
  and `tools/prep_sc_ac.py`), the height map (`terrain.js` / `terrain-sc.js`) and the lesson
  (`lesson.js` / `lesson-sc.js`, with `about.html` / `about-sc.html` for the welcome and About
  dialogs). `tests/portable.js` checks the solve against the second case's own solved state.
  `EXAG` reads `TERRAIN.exag` and defaults to 2.4; South Carolina asks for 6.
- **Everything location-specific in `ui.js` goes through the lesson's `LESSON` object**, and nothing
  else may. It carries `key` (the `localStorage` namespace, so the two pages do not overwrite each
  other's progress), `from` and `to` (the substations the redispatch slider moves output between)
  and `trip()` (the line the step 7 button opens). A lesson also defines `PARA`, the group of
  parallel circuits its steps 2 and 4 are about.
  - A plant is named by its **substation**, and `genAt()` collects every generator bus there, so
    `setShift(v)` spreads the shift over a site's machines in proportion to what they have to give
    or to take. South Carolina's York 2 is two 603 MW units; Oahu's Waipahu is one, so the Oahu
    arithmetic is unchanged.
  - `setShift` sets the shift **outright** against `S.g0`, the dispatch the sim was built with, so
    dragging cannot drift. `reset()` captures `S.g0`.
  - `wire()` restores `#shift` from `S.shift`. `renderLesson()` runs again the moment a task is
    done and rebuilds the body from its own HTML, so without that the slider sprang back to zero
    while the shift holding the grid up stayed in place.
  - A step's `view` is a **substation name, or a list of them** (their mean), not a lon/lat pair.
    `LL` had Oahu's own origin and kilometres-per-degree baked into it.
  - `free1` starts at the last step's own `set.load`. South Carolina's published case already
    leaves a Rock Hill circuit at 101.1% at 100% demand, so free play there starts at 95%.
- **The South Carolina lesson's calibration**, re-check after any engine change. Steps 1 to 5 run at
  95% demand and steps 6 to 8 at 98%.
  - 95%: 7,363 MW served, 83.7 MW of losses, busiest branch York 2 transformer #1 at 91.0%,
    1,408 MW of dispatchable headroom. Mauldin to Simpsonville 2 is two identical 320.3 MVA
    circuits at 158.0 MW each; tripping one takes the other to 278.7 MW (87.0%) and nothing
    cascades, because about 37 MW goes the long way round instead. Hodges to Ware Shoals is the
    unequal pair, 126.9 MW against 66.6 MW. N-1: 16 of 597 outages leave a branch over its rating
    and 254 cut something off, nearly all of them transformers feeding one town.
  - 98%: busiest 95.9%, 23 N-1 violations.
  - **Step 7 trips Rock Hill 3 to York 2 at 98%.** Rock Hill 1 to Fort Mill 1 goes from 58% to
    121.5% and overheats at t = 10.0 s, York 2 to Catawba at 17.4 s, York 2 to Clover at 21.5 s
    and the grid splits in two. Four branches out, 4,399 MW lost of 7,596 (42.1% served), and
    **89 of the 187 towns go dark while 97 keep full power**. A 21% overload is the point of the
    step: Oahu's 1% one takes 34 s and this one takes 10.
  - What gives way is **voltage at Rock Hill, not generation anywhere**. With two branches out the
    island still holds 8,754 MW of plant against 7,596 MW of demand, and it sheds 9% because
    Rock Hill 1 sits at 0.678 pu, Rock Hill 3 at 0.696 and Rock Hill 2 at 0.713, with 17 of the
    55 machines already at their var limits. The last two trips cut York 2 off entirely, which
    takes 1,205 MW of nuclear and its var support out of the corridor, and the shedding deepens.
  - **Step 8's cure is 205 MW or more from York 2 to Gaston 1**, and it holds all the way to
    Gaston 1's full 539 MW of headroom, which is where the slider stops. The sweep is monotonic:
    0 to 100 MW does nothing, 150 to 200 MW leaves one line out and about 89% served, and 205 MW
    up holds everything. The automatic operator moves 160 MW twice.
  - Free play stops at 99% because the case's own published state is at 101.1% at 100%.
- **`open.html` is a third page, and it has no case of its own.** `build-open.sh` assembles
  `caseload.js`, `data-open.js`, `terrain-open.js`, `engine.js`, `lesson-open.js` and `ui.js`.
  The reader opens a PowerWorld AUX through a file picker; `caseFromAux` parses it in the page,
  the result goes into `sessionStorage` and the page reloads with it. Nothing is uploaded and
  no network is needed.
  - **A reload, not a rebind.** `NB`, `LINES` and `TOTAL` in `engine.js` and `BP`, `SITES` and
    `OBJ` in `ui.js` are all derived from `BUSES` when the page loads, so swapping a case in
    place means rebuilding every one of them, the way `carolina/engine.js` does with `useNet`.
    Reloading costs a few milliseconds on a local file and leaves both lesson pages untouched.
  - `caseload.js` is the browser side of `tools/prep_pw.py` plus `tools/mkdata.py`. It holds no
    DOM, so `tests/caseload.js` evals it under Node the way the other tests reach `engine.js`:
    no `import`, no `export`, every top-level name a `function` or `const`.
  - **Two AUX dialects, and they share almost no field names.** The newer one writes
    `Bus (Number, Name) {`; the older one writes `DATA (Bus, [Number, Name]) {` and calls the
    same things `LineR`, `GenMWSetPoint`, `LoadSMW`, `SSNMVR`. `AUX_ALIAS` is per object,
    because `BusNum` is the bus itself under `Bus` and the bus a machine stands on under `Gen`.
    The older dialect also splits lines and transformers into two `Branch` blocks, the second
    carrying `LineR:1` on the transformer's own MVA base, and leaves the bare `Latitude` empty
    with the value under `Latitude:1`.
  - **A case with no coordinates is refused, not laid out.** `BUSES` needs `e` and `nn` in
    kilometres. PowerWorld exports carry substation lat/lon; the common IEEE test cases carry
    none, and inventing positions would make the map a diagram of nothing.
  - **Where a case has no `SubNumber`, buses are matched to substations by position.** The older
    dialect writes none, so without that every one of ACTIVSg500's 500 buses draws as a town of
    its own instead of 208.
  - **Reactive load goes in `BUSES[i].qld`**, which `schedule()` already subtracts and which
    reads 0 where absent. Hawaii has none; ACTIVSg500 has 1,334 MVAr of it against 830 MVAr of
    capacitors, and omitting it drives that case to 1.42 pu.
  - The page states what the file did not: units with no fuel type, branches with no rating
    (given their own solved flow plus a quarter, so the figure is the page's and not the
    case's), off-nominal taps the engine does not model, and a guessed slack. Those are on the
    page and not in a comment, because each is a way the picture can mislead.
  - **The ground is real, and it is the one thing this page fetches.** `terrainload.js` is
    `tools/mkterrain.py` in the browser, where a PNG decoder comes free: `createImageBitmap`
    and a canvas read the terrarium tiles back as pixels. It runs when the reader picks a
    file, and the height map goes into `sessionStorage` beside the case, because `TG` in
    `ui.js` decodes `TERRAIN` once at load and a later swap would never reach it.
    - The tiles send no `Access-Control-Allow-Origin` that `headers.get` will show, but the
      fetch returns `type: cors` and the canvas is not tainted, so `getImageData` works from
      a `file://` page as well as from `https`. Measured, not assumed.
    - `pickZoom` takes the **finest** zoom whose tile count is inside `TILEMAX` (48), so a
      small case gets fine ground and a whole state still loads. Oahu lands on z11 and 25
      tiles, ACTIVSg500 on z8 and 16. `CELLS` is 28,000 either way, which is what frame time
      allows, so the grid is 201 x 139 at 328 m for Oahu against the committed file's 221 x
      145 at 327 m.
    - `exag` is `2.4 * sqrt(span / 50)`, capped at 8. That lands on 2.75 for Oahu against the
      hand-chosen 2.4, and 6.01 for South Carolina against 6.
    - A cell averages every tile pixel inside it and leans `RIDGE` toward its tallest, the way
      `mkterrain.py` does, because a single sample planes a crest off. A cell more than half
      below sea level is sea.
    - **Falling back to flat is a supported path, not a failure.** Turning the checkbox off,
      or having the tiles blocked, leaves one grid of 1 bytes, which `TG` decodes as land at
      zero metres. A 0 would read as sea and the case would stand in water. The page says
      which of the two it is.
    - **A hosted copy can never fetch, and that is not fixable here.** A published artifact
      runs in a sandboxed frame whose policy blocks `fetch` to any other host, silently. No
      artifact capability grants outbound HTTP; `assets` and `mcp` do not. So `groundBlame()`
      names the two cases apart, because a browser refusing before the request leaves and a
      browser with no network throw the identical `TypeError`, and `#caseHosted` says it in
      the picker before the reader waits on it. The test for it is `location.protocol`:
      `file:` can fetch, anything else may be sandboxed. Only the repo copy opened from disk
      is the full page.
    - **Sheltered water comes out filled in.** The tiles flatten a harbour to a few metres
      above sea level, which is why `mkterrain.py` carves Pearl Harbour by hand. Nothing here
      can separate the two automatically, and the About box says so.
  - `lesson-open.js` derives what the shared controls need instead of stating it: `LESSON.from`
    and `to` are the two largest dispatchable plants at different substations, and
    `LESSON.trip()` runs `nMinus1` once, lazily, and opens the outage that leaves another branch
    worst off. On Oahu that finds the Haleiwa-Wahiawa pair the lesson is built around, in 226 ms;
    on ACTIVSg500 the 599-outage scan is 2.5 s in the browser.
  - **Control ids have to match `wire()` in `ui.js`**, which binds a fixed set by name: `dem`,
    `tripPC`, `shift` and the rest. A button with a new id is never bound. `openBtn` is this
    page's own and is delegated from the document, so it survives every rebuild of the body.
- **Props are sized in pixels, not in kilometres**, the way `carolina/ui.js` does it. Everything that
  stands on the ground is drawn in world units and scaled by `cam.z`, so below `PROPMIN` (0.4) the
  draw loop magnifies each object by `max(1, PROPMIN / cam.z)` as a canvas transform about its own
  feet: one factor covers the world coordinates, the ellipse radii and the pixel literals alike.
  `ground()` applies the same factor to the shadows and the substation pads. Oahu fits between 0.40
  and 0.69 depending on the window, so the factor is exactly 1 there and the island is unchanged;
  South Carolina fits at 0.12 and gets 3.4. **Line towers are excluded** (`add()`'s `ns` flag),
  because the conductor is strung to the height `tw` records and is drawn outside `OBJ`, so a
  magnified tower would stand clear of its own wire.
- Terrain is real, in `oahu/terrain.js`: a 221 x 145 height grid of Oahu, 327 m a cell, one byte
  each (0 is sea, else metres/5 + 1), base64 in the page. It costs about 43 KB of the 189 KB build.
  - Built by `tools/mkterrain.py` from AWS Terrain Tiles ("terrarium" PNGs, no key needed). Do not hand-edit.
  - The grid is laid out in `ui.js` world space (`toT`), so a grid row is a screen row and `terrain()` can
    paint back to front without sorting. One metre is `sqrt(2)/1000` world units times `EXAG`, the vertical
    exaggeration, which is 2.4: at true scale the island is 48.8 world units wide to 1.7 tall, about 29 to 1,
    and reads as a pancake. Kaala lands at 4.1. `EXAG` goes through `gz()`, so sites, props and conductors all lift with it; the two
    places that have to know about it are `W2M`, which turns a world height back into metres for the color
    bands, and `onHill`'s threshold, which is a real slope.
  - `TG.hs` is a blurred copy of the heights, used for the shading and the bands and nothing else. The mesh
    keeps `TG.h`. Lighting a 327 m DEM cell by cell puts speckle all over the slopes, because the sampling
    noise in the gradient is as big as the landform; blurring the normals and not the geometry is what makes
    the flat shading read as landform.
  - `tools/mkterrain.py` leans each cell `RIDGE` of the way from its mean toward its tallest pixel. A crest
    is narrower than 327 m, so a plain mean planes it off: Kaala came out 45 m short, now 23 m. Flat ground
    is unaffected, the wet/dry test is separate, and the file does not grow.
  - Resolution is capped by frame time, not by bytes. At 32,000 cells `terrain()` is about 8 ms of a 27 ms
    frame; 64,000 cells costs 19 ms and 128,000 costs 38 ms, against 43 KB, 86 KB and 171 KB of page. The
    tiles are z11, so about 71 m a cell is available if that ever becomes affordable.
  - **Pearl Harbour is carved in by hand** in `mkterrain.py`. The tiles carry real bathymetry for open ocean
    but flatten sheltered water to a few metres above sea level, so the harbour reads 0 to 10 m, no lower
    than the plain around it. No threshold can separate them. Nothing else about the island is hand-drawn.
  - `land()` and `onHill()` read the grid, and `gz(x, y)` gives ground height. Props stand on the terrain by
    way of `GZ`, a module-level offset that `iso()` adds; the draw loop sets it per object. Anything drawn
    **inside** an object's closure must not add `gz` itself, or it doubles. Line towers are where this went
    wrong: `buildLP` puts **absolute** z in `tw`, so the tower closure has to subtract its own `gc = gz(x, y)`
    before calling `iso`, because the draw loop has already put that into `GZ`. Left in, the ground counted
    twice and towers on the Koolau floated a hillside above their conductors, shadows still on the ridge.
    It was there from the first terrain build and `EXAG` made it 2.4x worse, which is what made it visible.
  - A tower's feet go on the ground at 0, not at the `tw` height. A span crossing a gully is held on the
    straight line between its ends (`g = Math.max(gz, interp)`) so the conductor does not dive into the
    hillside, which puts the attachment point above the ground: 23 of the 103 towers, by up to a third of
    a tower height. The wire flies, the legs stretch down to meet the ground.
  - Terrain is repainted every frame (about 19,000 fills) and still holds the display's refresh rate. No
    caching, and nothing to invalidate on a camera move.
- **A substation is one place, and every bus of it is drawn there.** Both data tools ring a
  substation's buses around its centre (`SPREAD`, 0.45 km on Oahu and 2.0 km on South Carolina)
  so that two voltage levels do not draw as one dot. That ring is a drawing device, and `ui.js`
  takes it back out: `s.x/s.y` is the mean of the ring, which is the substation's own
  coordinate, and every `BP[i]` of the site is set to it. Left in, the ring strings a 2 km
  corridor across open country between two voltage levels of the same yard. Where a line lands
  inside a yard is not something this map has to say, and 31 Oahu branches and 72 South Carolina
  ones do land on a bus that is not the highest-voltage one.
  - `s.hub` is still the highest-kV bus, and the hover card and the panel read it.
  - This also ended the bare pads. A pad used to be drawn under every bus, because a transformer
    ran out to a generator bus and that end needed ground under it; with one yard per substation
    there is one pad again, sized by `s.pad`.
- **A transformer is equipment, not a span.** Every transformer in both cases joins two buses of
  the **same** substation, so none of them crosses any ground at all, and with the ring taken out
  a span between its ends would have no length. `XFSLOT` gives each one a slot across its own
  yard, `buildLP` builds a short bar there for the hit test and the selection, and the yard draws
  one box per transformer in the colour of its own loading. A substation with no transformer keeps
  the two plain steel boxes it always had.
  - Drawn as lines they were indistinguishable from transmission, and on South Carolina **302 of
    597 branches are transformers**: the four at York 2 read as a four-circuit corridor 2 km long,
    and the busiest branch in the state, which step 3 sends the reader to find, was one of them.
  - They are laid out **across** the yard, not back along it. In this projection a box standing
    behind another hides it, so a row in depth reads as one box.
  - `s.pad` grows with the number of machines, so a yard is as wide as what stands in it, and
    `ground()` uses `max(pp, s.pad)`.
  - `box()` shades its faces by parsing a hex, so `loadHex()` exists beside `loadColor()`. Handed
    an `rgb()` string it parses `NaN` and the transformer comes out black.
- **Load shedding has to be visible, and on a 500-bus grid it is not a blackout.** Oahu's cascade
  kills islands, so 14 buses go `dead` and 14 towns go grey. South Carolina's sheds a *fraction* of
  every load and leaves **no bus dead at all**, so the two things that used to say "the lights are
  off" never fired: an unlit house differed from a lit one by one three-pixel window, and the dark
  patch under a site was gated on `s.buses.every(dead)`. Half the state went off and the map looked
  normal.
  - **A house with no power is grey, roof included.** Seen from above the roof is most of a
    house, and it was drawn in the same warm colour whether the lights were on or off, so
    greying the walls and one three-pixel window changed almost nothing: a town at 56% served
    looked exactly like one at 100%. The roof now follows `li` too, and half-grey clusters are
    what carries the figure.
  - **The dark patch means a town is offline**, and is drawn for one however it got there,
    whether its buses are dead or the shedding took everything. It reads `offline(s)`, which is
    zero until `lit(s)` falls under `DARKAT` (0.15) and reaches 1 at nothing, never `1 - lit(s)`.
    Those two are the same thing on Oahu, whose cascade kills islands, and completely different
    on South Carolina, where all 187 towns shed the same fraction: every one of them used to
    wear a patch saying the lights were out, which is what made the map contradict itself, live
    conductors running into towns marked as disconnected. A partial shed is carried by the
    houses, which is exact and proportional. Oahu's 20 offline towns are unchanged, and South
    Carolina shows none, because under the present shedding its lowest town sits at 56%.
- **The legend has to track `loadColor` by hand.** Its stops are not evenly spaced, so on
  a 0 to 125% bar they sit at 0, 48, 68, 80 and 100 per cent of the width, and both the
  CSS gradient's stops and the tick labels are placed at those figures. The bar and the
  tick row must stay the same width: the bar was once pinned to 160px inside a box the
  title makes 236px wide, while the ticks stretched the full box with `space-between`, so
  the 125% label sat 58px past the end of the colour and the red fell under the 100% mark.
  The ticks carry no % sign, because the title does, and 100 and 125 collide with them.
- The canvas keeps `lineDashOffset` and the dash array between strokes, and the moving dashes are
  nothing but that offset. Every branch that carries no power has to clear both, or it inherits them
  from whichever live branch was drawn before it and a tripped line appears to be flowing. A tripped
  branch is a static dash, a de-energized but intact one is solid.
  - **A branch carrying nothing is grey and solid**, never the moving dashes, because the dashes
    are the one thing on the map that says power is moving. `IDLE` is 1% of rating. A branch into
    a town whose load has been shed away carries about zero and was still drawn flowing: after
    South Carolina's cascade 140 live branches are under 1% and every one of them claimed to be
    delivering, so a blacked-out town sat at the end of a bright teal feeder. A healthy grid has
    few of them, 41 of South Carolina's 597 and 2 of Oahu's 89, and those genuinely carry nothing.
  - **An open branch is drawn open**, by `openGap()`: the conductor stops short of the middle,
    a gap, then a bar across each cut end, the way a one-line diagram draws a switch that is
    not closed. Colour and motion were not enough to carry it. Every live branch dashes and a
    transformer dashes too, so in a still picture, and at a glance in a moving one, a tripped
    line read as an ordinary grey circuit: the four South Carolina's cascade opens sit across
    the middle of the map. The gap is 20 screen pixels and the bars 13, both in pixels and so
    the same at any zoom, and a branch too short to take the gap keeps the plain dash.
  - `hit()` still reads the whole `LP[i].pts`, not the drawn halves, so an open branch stays
    as easy to point at and right-click back into service as it was.
  - A transformer's bar dashes too, on a shorter pitch (4.5/4 against 8/7) because it is short.
    Drawn solid it was indistinguishable from a de-energized branch, since solid is what
    de-energized means.
- **Undo** keeps whole snapshots of `S`, not a list of things to put back, because a trip starts a
  cascade and there is no undoing one branch in isolation: one undo after the step 7 cascade has to
  return all 16 branches, the 23 events and the load that was shed. `S` holds nothing but plain objects
  and arrays, so a structured clone is the whole state. `mark()` is called by each of the three ways a
  person can trip a branch; `undo()` pops, pauses, clears `view`/`sweep`/`bursts`, sets `logN = -1` so
  the log redraws and `seen = S.events.length` so restored events do not fire their bursts again.
  `reset()` empties the stack. Ctrl+Z is wired to it. Slider changes are not on the stack: they are
  reversible by dragging back, and demand already rebuilds the sim.
- The side panel is **two parts above 900px**: `#sideTop` scrolls (lesson, line
  details) and `#sideBot` is pinned at the bottom (both logs), capped at 52% and
  hidden by `ui()` when both its sections are. Step 7 asks the reader to follow
  the cascade in the event log, and stacked in one scroller the log sat 183 px
  below the fold behind 545 px of scroll, so it was never on screen while the
  cascade ran. Below 900px the panel is under the map and the page scrolls as
  one, so the split is off and a phone still cannot show both.
- Two logs, and they are not the same thing. `#log` (**What happened**) renders
  `S.events`: the model's, wiped whenever the sim is rebuilt. `#acts` (**What you
  did**) is `ACTS`, the reader's own moves, numbered, newest first, and it
  survives a rebuild so a demand change does not erase the record of itself.
  `act(text, key)` appends; passing `key` coalesces with the newest entry only,
  which is what keeps a slider drag to one line without swallowing a trip made
  between two drags. `mark(text)` does both halves of a trip: the undo snapshot
  and the entry, holding a reference so `undo()` can set `undone` and have it
  struck through rather than deleted. `goStep` empties it, so Reset step does
  too. Only user actions go in: a scheduled outage is the model's.
- A step's `set.run` no longer exists; nothing starts paused.
- Right-clicking a branch on the map trips it, the same call the panel's **Trip this line** makes, with
  the same guard: in service, energized, no planning preview up. It fires on pointerup only if the
  pointer moved 4 px or less, which is what keeps it clear of right-drag-to-rotate. Right-clicking a
  branch that is already out closes it again instead, the panel's **Put this line back in service**.
- `closeLine(S, i)` is the inverse of `tripLine`. The line comes back **cold** (`heat = 0`), so a close
  onto a standing overload simply heats up and trips straight back out, which is the point. A close is
  also an attempt at **restoration**: every bus the line can now reach has `dead` cleared and `served`
  put back to 1, and `network()` is left to decide whether the grid can hold them. After the step 7
  cascade it usually cannot, and closing one branch collapses the lot, which is honest but harsh. If that
  wants softening, the lever is how much load the close offers back, not the close itself.
- **A chip on the end of a name means the place makes power**, and every one of the ten that do gets
  one: its output as a share of its own limit, as `tag()`'s `ex` argument, a colored chip inside the same
  box. It rides on the name rather than floating beside it, because a bare percentage belongs to nothing
  once the name is gone, and because forcing six of them through produced overlaps. So it comes and goes
  with the name.
  - The colour carries which kind of place it is: the line colours for one of the six dispatchable
    plants, where warm means nothing left to give, and green (`#5aaa3c`, the same green the site panel
    and `genRows` use) for a wind or solar site, whose output is the weather's and not yours to turn up.
  - Only the dispatchable six had a chip at first, which read as arbitrary: Haleiwa sat there with
    118 MW of wind and no figure while Cogen showed one for 13 MW. The four renewable sites are Haleiwa,
    Kahuku, Ewa Beach and Waianae; this case runs them at nameplate, so they read near 100%.
  - Waipahu has both and shows the dispatchable share, `genSet / pmax`, because that is the one with
    headroom in it. Its 61 MW of renewables are in the hover card and the site panel, not the chip.
- Plant headroom is `BUSES[i].pmax - S.gset[i]`, never `pmax - S.G[i]`: `S.G` carries the bus's renewable
  output as well, so Waipahu reads over its limit if you use it. `genRows()` lists the six dispatchable
  plants and leaves wind and solar out, since they are not yours to turn up; the site panel shows the two
  as separate meters for the same reason. `genView()` fills any `#gen` in the lesson body on the `ui()`
  tick, the way `n1Out` works, so it follows the shift slider and the demand slider live.
- Line heating: heat → L² with per-span time constant (TAU = 11 s × 0.8 to 1.2), trip at heat ≥ 1, one trip per step.
- **The Newton step is damped** (`DAMP_A` 0.6 rad, `DAMP_V` 0.2) and the whole step is scaled, never
  clipped per unknown: clipping changes the direction and it stops converging. Undamped, a step on a
  stressed case sends |V| through zero (the South Carolina cascade reached -4.54 pu), and since the
  pocket is read off the failing iterate, a runaway iterate diagnoses nonsense. Near the answer the
  scale is 1 and nothing about a healthy solve changes: Oahu still converges in 8 iterations to the
  same numbers, and the 500-bus N-1 sweep is 4.0 s. The inner cap is 40 iterations.
- **How much to shed and where to shed it are two questions.** The continuation answers only
  the first: it scales every load in the island alike, because a flat shape is what makes the
  walk easy to follow. Reporting that shape as the answer to the second says something no grid
  does, that every town dropped the same fraction of its customers and not one went dark. It
  made South Carolina's cascade unreadable: 187 towns at 56%, every live branch under 60% of
  its rating, and a map of a healthy network feeding half-dark towns everywhere.
  - A feeder trips as a unit, so the same shortfall is taken as **whole buses**, weakest first
    by the voltage the failing iterate left them at, down the list until it is met. `BLOCKY`
    walks the load from the flat shape to the blocky one in eight steps, each warm-starting the
    next, because moving thousands of megawatts between buses in one jump is further than
    Newton will go.
  - **The bisection closes on the feasible edge, and from an edge nothing can move.** After
    South Carolina's big shed the walk could not take even its first step. `BLKSLACK` sheds a
    little more than the edge demands, trying 0, 4, 10 and 18% in turn and keeping the smallest
    that lets the shape get all the way, so a shed with room to move pays nothing. That
    overshoot is real: a feeder is not divisible and a scheme that drops whole ones overshoots.
  - What it costs and buys: South Carolina's step 7 goes from 56.3% served to 42.1%, and from
    no town off at all to **89 of 187 dark and 97 fully lit**. Oahu's goes from 16 branches and
    18.8% served to 12 and 56.6%, because shedding at the weak buses unloads the corridor that
    was overheating, which flat shedding could not do. Both cure thresholds, both N-1 counts,
    the free-play window and `acref` are unchanged.
- **A failed solve is walked to, not shed to.** `network()` answers a failed solve with a
  continuation first (`CONT` = .4, .6, .75, .87, .95, 1): the island is solved at a fraction of its
  load, where the answer is easy to reach, and that answer warm-starts the next fraction up. If the
  walk reaches 1 there was a solution all along and nothing is shed. If it stalls, five bisections
  close on the edge, and that edge is how much load the island can actually carry.
  - It replaced ratchet shedding, which cut a tenth of the island at a time until something
    converged. That cannot tell "no solution exists" from "Newton did not land on one", and on
    South Carolina it answered the wrong one: it shed 3,500 MW from an island holding 7,471 MW of
    plant against 7,449 MW of demand. It also costs less, about six solves against up to sixteen.
  - **The continuation restored Oahu's original calibration.** Ratchet shedding had been quietly
    saving branches by over-shedding, so the step 7 cascade read 13 branches and 46.4% served. It
    is 16 and 18.8% again, which is what the dense solver gave before any of this work and what
    the write-ups in `paper/` quote.
- When Newton-Raphson finds no solution, that is voltage collapse, not a bug, and `network()`
  answers it in three stages, logging a `uvls` or `collapse` event.
  - **The pocket is read off the first failing iterate**, because Newton-Raphson runs away toward
    zero at the weak buses first. The buses it has driven under `UVSET` (0.90) are the pocket; later
    iterates, taken after load has come off, diagnose nothing.
  - Four stages shed 25% at each bus in the pocket, the way a local under-voltage relay does. If
    that does not bring a solution back, twelve more shed 10% of the whole island.
  - **Every shed stage rebalances generation** (`balance(1)`). Shedding without it leaves the island
    generating for the load it used to have, and at 500 buses a few thousand MW of that lands on the
    slack machine and nothing converges again. This was the bug that blacked out all of South Carolina.
  - Only if that fails does anything go dark, and then it is the pocket, not the island: `network()`
    kills the pocket and **calls itself** to rebalance and solve what is left, up to a depth of 8.
- `operator()` costs a power flow per candidate, so both of its searches are capped: the 12 machines
  with the most room to move, and for the shed fallback the 10 largest loads against the 4 largest
  producers. Uncapped, the shed search is 500 x 12 x 3 power flows and takes 40 s on South Carolina.
  Hawaii has six machines and is below every cap, so it is unaffected.
- Islands rebalance instantly (no frequency model): dispatchable plants absorb the mismatch by headroom; shortfall sheds load; an island with no dispatchable plant goes dark.

## Town model (town/)
- Fictional 16-substation town, all data inline at the top of `engine.js`. Adds what Oahu leaves out: per-island frequency (inertia, droop governors, AGC), under-frequency load shedding, distance-relay zone 3, and generator trips.
- `newSim(cfg)` takes `{load, ren, op, sched: [{t, line} | {t, gen}]}`; `ren` is the renewable output fraction.

## Carolina model (carolina/)
- **A different subject from the other two.** `oahu/` and `town/` are about reliability: what breaks
  and how fast. `carolina/` is about price: why a megawatt costs a different amount in different
  places, and what congestion does to a dispatch. Nothing is shared, deliberately.
- **Four networks, one solver, and the lesson walks three of them.** `toy.js` holds `NET_2`,
  `NET_3` and `NET_6`, hand-written, and they exist because the real case can show congestion but
  cannot teach it: with 597 branches a reader has to take the solver's word for where the power
  went, and the idea the whole subject rests on, that power takes every path at once, needs a
  network you can count. Do not fold them into the real case.
  - **`NET_6` is no longer in the lesson**, as of 6.0. It is still in `toy.js` and `tests/toy.js`
    still checks it, because it is 20-odd hand-derived numbers and a cheap second opinion on the
    solver. But the lesson goes two, three, five hundred. Everything the six-bus steps taught was
    either the triangle's lesson again (a cheap generator stranded behind a full line, $0 at the
    wind farm instead of $20 at the coalfield) or something the real case does better (widening
    one line moves the bottleneck). A fourth picture to re-orient to cost more than it taught.
  - `NET_2`: one line, so no path to choose, and it is drawn **straight across**: the coordinates
    are only a drawing, and on two buses there is nothing a direction could mean. It began as two
    corners of the triangle and inherited a diagonal that said nothing.
    At 120 MW of demand against a 60 MW line the coalfield
    sells 60, the city's own gas plant makes 60, prices are $20 and $50, the line is worth $30 and
    the rent is $1,800. **This is the intuitive answer, and that is its whole job**: the city pays
    what its own dearest plant charges. It exists so the triangle's $80 can be a surprise.
  - **The two-bus and three-bus cases produce the identical dispatch at 100% demand**: coal 60, gas
    60, the full line at 60. Only the prices differ, $50 against $80, because on three buses the
    power has a second route. The lesson says so in those words and `tests/toy.js` asserts it, so
    neither network's numbers can drift away from the other's.
  - `NET_3`: a triangle, all three reactances equal, so an injection at the coalfield splits two
    thirds down the direct line and one third the long way. Hold the direct line to 60 MW against
    120 MW of demand and **every number is a whole one**: both units make 60, the line's shadow
    price is $90, prices are $20, $50 and $80, and the congestion rent is $5,400. The city paying
    more than either generator charges is the point of the first half of the lesson, and the
    arithmetic behind it is that one more MW there needs 2 MW of gas and 1 MW less coal.
  - `NET_6`: the same triangle with a wind farm, a junction and a second town. It adds three things
    three buses cannot: a bus with nothing on it still has a price ($26 at Junction), a free
    generator is worth nothing when stranded ($0 at the wind farm, whose line is full), and
    widening the full line moves the bottleneck rather than ending congestion, which makes the city
    cheaper ($86 to $27) and the town dearer ($38 to $73). One fix, one winner, one loser. Not in
    the lesson since 6.0; kept as a solver check.
  - **The toy numbers are load-bearing: the lesson text quotes them.** `tests/toy.js` states the
    hand-derived values as literals, 86 checks, and fails if the solver drifts. Change a reactance or a rating
    in `toy.js` and that test, and the step text, both have to move.
  - Toy units have `pmin: 0` and one cost block each, so there is no must-run floor to explain and
    marginal cost is a single number. The real case has neither luxury.
  - `NET_6`'s layout is chosen so **no two lines cross**. Town sits at (120, 86) for that reason;
    it was at (96, -6) and its line to Junction cut across the Gas plant to City line.
- **`useNet(net)` rebinds the engine's network.** `BUSES`, `BR`, `GENS`, `SUBS`, `NB`, `NL`, `NG`
  and `REFBUS` are module-level `var`s, not constants read at load. `newSim` takes `cfg.net` and
  stores it on `S`; `solve(S)` calls `useNet(S.net)` first, so a sim built on one network can never
  be re-solved against another's globals. `data.js` therefore emits one `NET_SC` object rather than
  four loose globals, and `prep_sc.py` writes it that way.
- **DC optimal power flow, solved as a linear program in the browser**, on ACTIVSg500: 500 buses at
  208 substations on real South Carolina coordinates, 597 branches, 56 units with fuel types and cost
  curves, 7,751 MW of load against 8,864 MW of capacity. Published CC BY 4.0, and it is nobody's real
  network.
- `engine.js` is pure model code and holds the whole solver, written from scratch:
  - `factor(out)` is a dense LU of the susceptance matrix with the reference row and column struck
    out, 499 x 499. Everything else is a back-substitution against it: `solveB`, `branchFlows`, and
    `ptdfRow(F, k)`, which gives one row of the PTDF without forming the matrix.
  - `lp()` is a bounded-variable revised simplex with Phase 1 artificials and an explicit basis
    inverse. It must be simplex and not an interior-point method: this problem is degenerate, and the
    prices live at a vertex.
  - `solve(S)` adds line constraints lazily. Dispatch on price, compute flows, add a PTDF row for
    each overloaded line, repeat, at most 12 passes. Nearly every case needs one or two.
  - `blocks(S)` expands a unit into a must-run floor at Pmin plus blocks of increasing price. The
    blocks need no ordering constraint because their prices increase, so the LP fills them in order
    by itself.
  - Three things exist only so the page can teach, and all three are free. `S.dload` is a
    `{bus: MW}` delta added to the case's own load, which is how the one-more-megawatt probe is
    built; absent, nothing changes and every existing case solves exactly as before. `S.varcost`
    is the block cost alone, without each unit's standing `run` term, so differencing it under a
    probe lands on the price. `S.lamFree` is the balance dual of **pass 0**, which carries no line
    rows at all, and is therefore the price that would hold with infinite wires: the energy half
    of every energy-plus-congestion split on the page.
- **The duals are the point of the page, and their signs are easy to get wrong.** `S.mu[k]` is a
  magnitude, matching MATPOWER's convention and always positive. The price formula needs the signed
  value, because a constraint can bind in either direction: `lmp[i] = lambda - sum(mu_signed_k *
  PTDF[k][i])`. Applying `sign[]` in both places cancels it, which is invisible at the base case and
  produces **negative congestion rent** the moment anything is out of service. `tests/sweep.js`
  checks the rent identity on every case for exactly this reason.
- **Calibration, re-check after any engine change.** `node carolina/tests/opfref.js` must print PASS:
  bus prices within 3e-5 $/MWh of MATPOWER 7.1 on the same case, branch flows within 1e-4 MW, shadow
  prices within 3e-5, production cost $70,793/h, and the rent identity closing to $0.0000. At the
  base case: one binding line, Rock Hill 3 to Rock Hill 2 at 138 kV and 320 MW; spread $34.70 over 92
  distinct prices, cheapest $4.54 and dearest $39.24 at the two ends of that line; demand pays
  $184,004/h, generation receives $172,004/h, congestion rent $11,999/h.
- The case's cost curves are quadratic and the LP needs straight segments, so `prep_sc.py` carries a
  Python replica of MATPOWER's `poly2pwl`. **Five points per curve**, measured: 3 points move a price
  by up to $0.26, 5 points by $0.016, 9 points by $0.051. `tests/ref.json` is generated at the same
  5 points, so the test compares like with like.
- **Nothing is ever switched off.** There is no unit commitment, so every unit runs at least its Pmin
  and coal and gas never reach zero however cheap demand gets. The About box says so, because a
  reader watching the stack will see it.
- `S.cost` includes each unit's standing cost, the `c0` term, so at low demand it exceeds everything
  demand pays. That is real, not an error, and the About box says so. The panel calls it "cost of
  running the fleet", never "fuel".
- What the lesson depends on: one price at 70% demand ($5.87, spread $0.00); the first line binds at
  80% (spread $0.59); at 100% the spread is $34.70; nuclear sits at 88% of capacity while coal three
  times dearer runs flat out; **widening the binding line helps once and then stops**, because the
  bottleneck jumps to Rock Hill 3 to York 2 and the spread sticks at $28.32 forever, however many
  times you widen it. The last step is built on that stopping, and quotes both figures.
- Weather is a second lever on the same thing: `ren` scales hydro, solar and wind capacity, and the
  grid congests from low renewables as readily as from high demand. The feasible region was swept and
  is roughly diagonal: demand x0.4 needs no renewables, x1.1 needs all of them.

## Carolina UI (carolina/ui.js)
- **The colour scale cannot centre on lambda on a small network.** Lambda is the price at the
  reference bus, and on the triangle that bus is the dearest one, so nothing would read as above
  the system price. `pmid` is lambda on the real case and the middle of the network's own range on
  a toy. For the same reason the toy steps do not show a system price in the header at all, and the
  stack says "dearest unit running" with the unit's own marginal cost whenever a line is binding:
  naming lambda there would print $86 for a unit that charges $50.
- **`TOY` switches the renderer, not the model.** On two, three or six buses everything fits on the
  map, so `toyLabels()` puts the megawatts and a direction arrow on every line and the price inside
  every bus. Every label goes through one `boxAt()` that keeps a list of what it has already placed
  and steps the next one clear, and that also clamps a label to stay on the canvas.
- **What stands at a bus is drawn, not just captioned.** The pad's colour already means price, so
  it cannot also say what is there, and on two buses, where the city is both a plant and a load, a
  reader could not tell which was which. So a power station hangs off the yard on a short spur and
  demand is an arrow leaving it, pointing at a town. Both are solid, from `plant3()` and `town3()`,
  and both are built from the fuel or the megawatts: a shed and two stacks for coal, a hall and
  stacks for gas, a dome and a cooling tower for nuclear, a dam for hydro, four turbines for wind,
  rows of panels for solar; houses and lit towers for a town, more of them for more demand.
  - Where a power station would be too small to recognise, which is the whole 500-bus case until
    the reader zooms in, the fuel says itself in a **coloured ring round the pad** instead. That
    is what the old flat marker did and it is still the right answer at four pixels.
- **The reader can ask the model what a megawatt costs, and that is the centre of the page.**
  `probeAt(bus)` solves the same hour again with `dload: {bus: 1}` and keeps the result in `PR`
  beside the base solve, so the panel can show a before and an after: which units moved, which
  full line did not, and what the hour cost. The change in `S.varcost` **is** the LMP at that bus,
  exactly, and `tests/toy.js` asserts it on all three small networks and on the move the hardest
  step describes (coal -1, gas +2, the full line unmoved).
  - Everything that changes the case clears `PR`: `rebuild`, `resolve` and `goStep`. A stale
    "after" is worse than none.
  - It has to difference `varcost`, not `cost`. `cost` carries each unit's standing `run` term,
    which does not change with one more megawatt but does jump if a unit crosses zero output, and
    a probe that reported that jump would be measuring the wrong thing.
  - The panel says so when the two numbers disagree by more than a cent, which happens when one
    megawatt is enough to run a unit past the end of a cost block. A price is a slope at a point,
    and a whole megawatt is not quite a point. Do not hide that.
- **Every price splits into energy and congestion, against `S.lamFree`.** That is the balance dual
  of the solver's own first pass, which carries no line rows, so it is the price that would hold
  if no line were ever full, and it costs nothing to compute. Do **not** split against the
  reference bus: it is an arbitrary choice and on two buses it reports minus thirty dollars of
  congestion at a coalfield where nothing is congested. On all three toys the energy part is $20.
- **One step asks before it tells.** A step may carry a `quiz` and an `after`; the reader must
  commit to an answer before the triangle's $80 is revealed, because a reader who has just learned
  the two-bus answer will say $50, and being wrong is what makes it stick. `quizPick` is reset by
  `goStep`. A `<b>` in a task body is ordinary bold: `.task>b:first-child` is scoped to the chip,
  because `.task b` turned any bold word into a second orange "TRY THIS".
- While a probe is up the toy diagram shows **the change, not the level**: a delta badge under
  each generator that moved, and `unchanged` on the line that could not. Marginal reasoning is
  invisible in a page of levels, which is what this page was before.
- **A substation is drawn as a substation**, by `yard3()`: a graded pad, two transformers with
  their bushings, a busbar on a gantry and the structures the conductors land on. A circle is a
  bus and says only that a wire ends here. Conductors are strung between the gantries at `GANT`
  prop units up, and `brEnds(k)` is what both the drawing and the hit test call, because a line
  the reader can see at one height and click at another is a line that does not work.
  - Below about 5.5 pixels to the prop unit the gear comes off and the pad is drawn alone. Two
    hundred busbars at four pixels are two hundred smudges.
  - Substations outside the canvas are **skipped**, in `site3`. Zoomed in on the full line two
    hundred are drawn and about forty are visible; culling took a drag from 22 ms a frame to 2.
  - Symbols are placed in the **widest angular gap** between the lines landing at that bus and
    straight up, where the name sits. A bus with both a plant and a load **shares out one gap**
    instead of taking the widest and then the next: taking them in turn put the city's load arrow
    in the wedge between its line and its name and dropped the label on the bus.
  - The toy fit's margin is therefore in **pixels, not kilometres**. A 40 km margin around a 40 km
    network left the diagram small in an empty canvas and still clipped the symbols.
  - Below 560 px the labels shorten and the "sells at $x/MWh" row comes off entirely, and a wide,
    short net is biased upward so its lowest load arrow clears the legend.
- **The diagram is staged too, not only the panels.** `show` carries four keys that gate
  what the canvas may draw on a toy network: `sym` (the one-line symbols), `ask` (what a
  plant charges, what the demand is), `nums` (megawatts, ratings and the loading colour)
  and `price` (pad colour, the price columns, the dollars, the legend ramp). The first two steps
  turn them on in stages, so a two-bus diagram goes five labels, five, eight instead of eleven at
  once. `shv(k)` is the test and returns true for everything when `!TOY`. Toy steps past the second
  use `toyShow({...})`, which folds in all four.
  - **Nothing may appear on the diagram before the step that explains it.** Three things
    leaked when this went in and all three were true statements: the legend describing
    symbols not yet drawn, its title reading "one price everywhere" before prices
    existed, and a line coloured by its loading before loading was mentioned. If you add
    a caption, give it a key.
- **The page starts nearly bare and grows.** Each step in `STEPS` carries a `show` object naming
  the header numbers, panels and sliders it puts on screen, and `render()` applies it. Step 1 is
  the diagram and three short paragraphs and nothing else; the demand slider and the spread arrive
  at 3, the money panel at 4, the probe at 5, the system price and the dispatch stack only when
  the lesson reaches the real case at 8, the weather slider at 11. Showing all of it from the
  start is what made the first build unreadable. Anything new on the page needs a place in `show`.
- **`[hidden]` is given `!important` in the CSS, and must stay that way.** An element with its own
  `display` rule ignores the attribute, because the browser's `[hidden]{display:none}` loses on
  specificity. Every panel this page reveals step by step has one.
- Each step's longer explanation goes in a `det(question, answer)` fold, not in the body. Two or
  three short sentences on screen is the budget.
- **The ground is tilted, and the third axis is the price.** `toScr(x, y, z)` takes kilometres
  east and north and a height already in pixels, and `gScr` is the same thing with the terrain
  under it; `setView(yaw, tilt)` holds `cY`, `sY`, `KY` (how
  far north is squashed) and `KZ` (how much of a height shows). Everything downstream works in
  screen coordinates and never has to know. Right drag turns and tilts, `#z3d` switches between
  the angled view and straight down.
  - **Yaw starts at nothing, and that is deliberate twice over.** NET_2 is drawn straight across
    because on two buses nothing a direction could mean, and a yaw puts the diagonal back; and
    South Carolina is a real shape that a turned camera would quietly misreport.
  - **The column is the reason the view is not flat.** `column3()` stands each substation as tall
    as its price, cut at `S.lamFree`: grey for the energy, red for the congestion above it, and a
    dashed outline above a short column where the price is *below* `lamFree` and congestion is
    paying that bus back. Height is a number that changes whenever the reader does anything, which
    is the test the old invented-heightfield diorama failed. **If anything else ever stands up on
    this map, it has to pass the same test.**
  - `colMax` is rebuilt per solve, not held fixed, so turning the demand up visibly grows the dear
    end of the network. `colH` is 7.2 prop units on a toy and 11 on the real case.
  - On the real case a column fades with `0.58 + 0.42 * min(1, off * 1.6)`. Two hundred columns at
    the same height is a thicket, and most of the state does pay the same.
- **Props are sized in pixels, not kilometres.** `PU` is the prop unit, from `propUnit()`: a
  substation drawn to scale is a speck on a map of a state and fills the canvas on a map of two
  buses, and the reader has to recognise the same object in both. Everything solid goes through
  `pxy()`, which rotates prop space the same way the world rotates, so a box keeps its footprint
  when the reader turns the map.
  - `box3` draws three quads: the two faces turned toward the camera and the top. `lit(nx, ny)`
    lights a face by **where it points on the screen**, not in the world; light it in the world
    and the sun swings round with the map as the reader turns it.
- **`fit()` runs three times.** A bus is no longer a dot, and how much room a power station, a
  town, their captions and a price column need depends on the scale the fit is working out. It
  reserves headroom only on steps whose `show` has `price`, and recentres the band of substations
  when the width is what bound the scale, or a third of the canvas sits empty above the diagram.
- **`css()` must resolve through a probe element, not `getComputedStyle(root).getPropertyValue()`.**
  A custom property comes back as its raw token, and a canvas cannot parse `light-dark(#a,#b)`:
  assigning one is silently ignored, so every stroke inherits the colour before it and the entire map
  comes out one hue. `cmap` caches the resolved values and the theme observer clears it.
- One marker per **substation**, not per bus. 205 of the 208 carry less than a dollar of price
  difference between their own buses, so one colour per substation hides nothing; the hover card
  names the range on the three that do spread.
- **The map is drawn in two weights.** 345 kV is the backbone and carries the shape of the state;
  the 138 kV mesh sits behind it at low opacity and comes forward as it loads. A binding line is
  drawn at full strength whatever its voltage, which matters because the congested one is 138 kV.
  Markers are sized by load plus capacity so the 70 sites under 10 MW stay small, and only a site
  that generates or sits away from the system price is outlined: outlining all 208 doubles the
  weight of the map for no information.
- **The colour half-range is floored at $1 so the solve never divides by zero, and that floor must
  never be drawn as if it were a range.** `legend()` tests the real spread, not `half`, and goes
  flat with "one price everywhere" below a cent. It once drew a blue-to-red ramp from $5 to $7
  across a state where every bus paid $5.87.
- **No-solution has to be said in English.** The engine's own strings are `minimum generation
  exceeds demand` and `no feasible dispatch`; `noAnswer()` turns them into which thing happened
  and what to change. The weather slider starts at 50%, because below that almost none of its
  travel has an answer: the floor is 40% at 80% demand, 80% at full demand, and above 111% demand
  there is none at any weather.
- **Price colour is linear and diverging around the system price**, blue below and red above, with
  the half-range set by the largest difference on the map. Most of the state sitting near neutral is
  the honest picture, and it is the lesson: a few places differ, not half the map.
- **The binding line is about 3 km long on a 250 km map.** No stroke width makes it findable, so it
  carries a ring drawn at a fixed size in screen pixels, and the four steps that send the reader to
  it have a **Show me the line** button that frames a 70 km window on it.
- `hit()` picks the **nearest** thing, not sites before lines. The congested line joins two
  neighbouring substations, so its whole length sits inside a site's grab radius; a site-first test
  of the kind `oahu/` uses would make the one thing step 5 asks for unclickable. A site still wins
  within 7 px of its centre.
- `#side` is **flex, not grid**. As a grid with an `auto` bottom track, the scrolling top track
  squeezed it and the money panel rendered outside its own box.
- The view refits on resize until the reader moves it by hand (`touched`), so a phone gets the whole
  state and not a corner of it.
- **The ground is real terrain, and it is scenery.** Nothing about it enters the model: a line is
  as long as `data.js` says it is whatever the hills do between its ends, and the page says so in
  step 1's fold and in the About box.
  - The 500-bus case stands on `carolina/terrain.js`, a real height map of South Carolina. The three
    small networks stand on invented hill country from `toyTerrain(net)`, 300 x 232 cells of value
    noise built once per network when `setNet` runs. `TG` is whichever field is in play.
  - **The octaves of that noise are short on purpose.** The canvas only ever shows about 130 km of a
    toy, so a landscape whose shortest feature is 80 km across reads inside that window as one
    smooth swell, which is a dune and not hill country. Four octaves at 44, 19, 8.5 and 3.8 km, the
    last three folded about their middle by `ridged()` so they crease into ridge lines instead of
    rounding into blobs. The broad shape carries the story and the octaves are only texture: turn
    them up and the ground becomes the subject of a page about prices.
  - The invented field also pulls up under a coalfield, a wind farm or a hydro plant and down under
    load, so a reader sees coal in the uplands and a city on the plain. It is a drawing, not a claim.
  - **The light has its own exaggeration and that is not a cheat.** `EXAG` is 6 and moves the
    geometry; `SHADE_EXAG` is 21 and is used only for the normals. The Piedmont rises about 50 m
    across a 2 km cell, a slope of one in forty, and lit honestly a slope of one in forty is a flat
    green sheet. Every shaded relief map does this.
  - `gz(x, y)` gives the ground height in km, `gpx` turns it into pixels and `gScr(x, y, up)` is
    `toScr` with the ground added. **Everything that stands on the ground goes through `gScr`**:
    the yards, the props, the columns, the labels, `brEnds` and the hit tests. A thing drawn at one
    height and clicked at another is a thing that does not work, and the browser tests have to ask
    the page through `brEnds` and `gScr` rather than recompute a screen point themselves.
  - `TG.hs` is a blurred copy used for the light alone, twice over on the real grid, whose
    cell-to-cell noise at 2 km is as large as the Piedmont's actual relief and comes out scratched
    with a single pass.
  - **A column still measures the price, but it stands on the ground.** The lift that adds is small
    where it matters: the substations' own ground is 130 to 256 m across the middle half of the
    case, about 2 to 5 px, against 39 px for the tallest price column. Only one substation sits as
    high as 795 m. Do not raise `EXAG` without re-measuring that.
  - Colour is low chroma on purpose. The only saturated colours on this page mean a price, and a
    landscape that competes with them has taken the page over. Nine bands that barely differ, and
    the shape comes from the light.
  - **The land costs a fill a cell, so it is drawn by colour run.** Every colour it can be is one of
    nine bands at one of 24 light levels, so `tlut()` works out all 216 once and the inner loop
    indexes them with two integers; neighbouring cells of the same colour go into one path and are
    filled together. Together those took the full-state frame from 26 ms to 9. Building a colour
    string per cell with `toFixed` was most of the original cost. `TLUT` must be cleared by the
    theme observer.
- No animation, no clock, no frame loop. The model is solved on demand: about 29 ms with a fresh
  factorisation and 5.5 ms reusing one, which is what a slider drag costs.

## Camera (oahu/ui.js)
- `iso(x, y, z)` projects with global YAW and PITCH. Objects store a world centre (cx, cy) and are re-sorted by `depth()` when the view changes; `buildLP()` rebuilds line geometry.
- `box`, `windows` and `house` draw only the faces turned toward the camera.

## Lesson and UI state (oahu/ui.js)
- The lesson is the `STEPS` array: each step carries a `set` config, `body`, a `task` with its `done()` predicate, and optional `help` and `names`. `goStep(i)` rebuilds the sim from that step's config, so a step's text may assume only what its own config produces.
- **Nothing on the map is named by default.** Thirty-one names bury the lines, and thinning them by
  screen room still left about a dozen standing over the island, so no name is drawn until it is asked
  for: `hov` (set from `siteNear` first, then `hit`, on a `pointermove` with no button down) names what
  the pointer is on, and `sel` names the selection. Point at a substation and it names itself; point at a
  line and both of its ends do, which is why `siteNear` goes first, since `hit()` answers lines before
  substations and a pointer resting on a substation lands on a line that ends there.
  - Steps carry no `names` any more. Every step whose task sends the reader to a particular place also
    has a `help` button that goes there, so none of them needs a pinned label.
  - Everything drawn passes `force` to `tag()`, so nothing is dropped: there are only ever a handful, and
    the screen-room test has nothing left to thin. `SITE_ORDER`, `siteRank` and `LABGAP` still order the
    draw.
  - There is no hover on a touch screen, so there a name comes from tapping. `pointermove` with a button
    down is a drag and returns early, and `pointerleave` clears `hov`. Page copy about pointing has to go
    through the `.g-fine` / `.g-coarse` spans, as the gesture hints do.
- **`hcard()` is the substation readout under the pointer**: voltage, demand, fuel and plant output,
  spare, renewables, reactive output against its var limits, power factor, and how many branches land
  there. It is a strict subset of the Selected panel and reads the same numbers, so the two cannot
  disagree, and it is hidden entirely on a coarse pointer. Power factor is 1.00 by construction at a
  load-only site, because the case has unity power factor loads, and the card says so rather than
  printing it as if it were measured.
- The controls standing on the map are translucent and muted until hover or focus.
- **The model always runs, in real time, and there is no way to stop it.** Run/Pause, Step to next event
  and Speed are gone: Step to next event pauses on an event, and in a model where almost every second is
  uneventful it mostly just stopped the clock, while Pause and Speed were two more things to understand
  before anything could be learned. `#timeBar` holds Undo and Reset step and nothing else. There is no
  `running`, `stepping` or `SPEEDS`; the frame loop advances whenever an N-1 sweep is not running and no
  pinned preview is up. Nothing may reintroduce a paused state, because no control exists to resume it:
  `undo()` used to pause and must not.
  - This makes the step 7 cascade about 80 seconds of real time to watch, with a 25 second lull in the
    middle. Step 7's text now says so, because a reader with no speed control needs to know the pause is
    the model and not the page.
- Progress is kept in `localStorage['gridtown-oahu-step']`, and mirrored through `window.claude.hot.snapshot/ready` so the page survives a hot reload as an artifact.
- The `TOUR` array is a separate thing from the lesson: six stops on how to drive the page, not on power
  systems. `tourPlace()` dims the viewport with one SVG path (outer rect plus a rounded hole per target,
  `fill-rule:evenodd`) and parks the card outside the holes, or low **inside** them when a target is too
  big to stand beside, as the map is. Targets are element ids; one that is off (the legend below 900 px)
  drops out by itself. Finishing it calls `learnt()`, which retires the gesture hint.
- **A new reader meets `#hello` first**, not the tour: one card saying what the page is, how long it
  takes and what they will do, with **Start the lesson** and **Show me the controls first**. Guarded by
  `localStorage['gridtown-oahu-hello']`. Opening with six stops on how to tilt the island put mechanics
  before motivation, and left three calls to action on screen at once: the tour's Next, the step's task
  and the lesson's Next. For the same reason `.nav .next` is quiet until the step's task is done and only
  then gets `.ready`: the loudest control on the page is always the next thing to do.

## Testing
- Browser checks use Playwright driving the Chrome that is already installed. Keep Playwright **out of the repo** (no package.json here): `npm i playwright` in a scratch folder, then `chromium.launch({ channel: 'chrome' })` so it drives that Chrome and downloads no browser of its own.
- `carolina/` has its own hook: `DEBUG=1 sh carolina/build.sh` exposes `window.__ct` (S, NET,
  BUSES, BR, GENS, SUBS, SITE, TOY, toScr, cam, sel, cur, PR, probed, quizPick, STEPS, goStep,
  draw, render, refresh, newSim, solve, loading, hov, priceColor, probeAt, probeBusOf, fit,
  setView, YAW, TILT, PU, PLAN, gz, gpx, gScr, brEnds, TG). The
  network globals are getters, because `useNet` reassigns them and a snapshot goes stale the
  moment the lesson changes network.
- Build with `DEBUG=1` to expose `window.__gt` (S, LP, LINES, SITES, toScr, iso, `gzw` which is `gz`, cam, sel, cur, goStep, PARA, tourOpen, tourGo, tcur, labN, shown, terrain, ground, draw, TG, TERRAIN, OBJ, UNDO, undo), then load `file:///.../oahu/index.html`. `DEBUG=1 sh oahu/build-sc.sh` exposes the same hook on `index-sc.html`.
- **The welcome dialog opens by itself on a fresh profile** and is modal, so every browser test has to
  shut it first: `const h = document.getElementById('hello'); if (h && h.open) h.close();`. A test that
  wants the tour clicks `#helloTour` instead; the tour no longer opens on its own.
- Switch theme with `document.documentElement.dataset.theme = 'dark'`; a MutationObserver repaints. Check light and dark and a 420 px wide phone layout.
- To select something on the map, click the canvas: `page.mouse.click` at `toScr(iso(x, y))` plus the canvas origin. Selection happens on pointerup and only if the pointer moved 4 px or less. `hit()` tries lines before substations, so a click at a substation centre usually lands on a line that terminates there; to select the substation, try a ring of offsets around it.
- Run the step 7 cascade to the end, not just a few seconds. It goes quiet for 25 s in the middle and then resumes, and that lull is what hid a crash in the event log: every `logEv` category must have an entry in `CAT` in ui.js.

## Writing style for on-page text
- Written for ECE undergraduates who know KCL and Ohm's law but no power systems.
- Plain sentences, sentence case, no em dashes.
