# 9. Documentation discrepancies and open questions

[← Index](README.md)

Part A lists every place where `README.md`, `CLAUDE.md`, `ARCHITECTURE.md` or
`CHANGELOG.md` disagrees with the code or with a measurement. Part B lists what I could
not determine from the source and would need you to answer.

Everything in Part A was checked on 2026-12-22 against commit `c79656a`. Measurements
come from running the checks in [06-testing.md](06-testing.md) or from direct computation
over `terrain.js`.

**Status, as of version 1.7 (2026-12-22).** A1, A2, A3, A5 and A6 have been fixed in the
files they were reported against, and are kept here with their resolutions because the
measurements are worth preserving. A6 was overtaken by events rather than merely
corrected: the lesson moved from 110% to 102% demand and the whole timeline changed. The
rest stand.

---

# Part A — discrepancies

## A1. `README.md` contradicts itself and the code on terrain scale

**Severity: moderate.** This is the clearest factual error in the existing docs.

`README.md` says, under *Terrain*:

> "heights are true scale, which puts Kaala at about 0.84 world units"

But six paragraphs earlier, the same file says:

> "Relief is exaggerated 2.4 times, as on any relief model"

and `oahu/ui.js:85` is `const EXAG = 2.4`.

**Measured:** the rendered peak cell is 1,195 m, which is **4.056 world units** at
`EXAG = 2.4`, and 1.690 world units at true scale. Neither is 0.84.

0.84 is `1195 / (1000·√2)`, i.e. it assumes one metre is `1/(1000√2)` world units. The
code uses `√2/1000`, which is twice that, and then multiplies by `EXAG`. **Inferred:**
the README paragraph predates both the exaggeration and a change of world-unit
convention, and was not revised.

*Fix:* the terrain paragraph should say that the **data file** stores true metres and the
**renderer** applies the 2.4× exaggeration, and quote 4.06 world units — or drop the
world-unit figure, which means nothing to a reader anyway.

## A2. "Kaala lands at about 2.0" is wrong in two files

**Severity: moderate.**

- `CLAUDE.md`: "Kaala lands at about 2.0."
- `ARCHITECTURE.md:1181`: "At 2.4 times, Mount Kaala stands about 2.0 world units high."

**Measured: 4.056 world units.** The figure is off by almost exactly a factor of two,
which is the same factor as A1 — so both numbers appear to come from the pre-change
convention.

**Resolved in 1.7.** Both files now say 4.1.

## A3. "At true scale the island is 50 wide to 1 tall"

**Severity: minor.**

`CLAUDE.md` and `ARCHITECTURE.md:1178` both state this ratio.

**Measured:** the land extends 48.55 world units east-west and the peak is 1.690 world
units at true scale, giving **28.7 : 1**, not 50 : 1. (At `EXAG = 2.4` it is 12.0 : 1.)

**Inferred:** "about 50 wide to 1 tall" may be a loose reading of "48.55 world units
wide, about 1 world unit tall", in which case it is a sloppy sentence rather than a wrong
number. Either way a reader will take it as a ratio.

**Resolved in 1.7.** Both files now give the measured figures: 48.8 world units wide,
1.7 tall at true scale, about 29 to 1. (The land extent measures 48.8 rather than 48.55
since the harbour outline was retraced; see A5's neighbours and the 1.7 changelog.)

## A4. "Kaala is 23 m short" against `ARCHITECTURE.md`'s own 25 m

**Severity: minor, but it is an internal contradiction.**

- `CLAUDE.md`: "Kaala came out 45 m short, now 23 m."
- `ARCHITECTURE.md:615`: "came out 45 metres too short with a plain mean, and 23 metres
  too short after the lean."
- `ARCHITECTURE.md:1680`: "highest cell 1,195 metres against Mount Kaala's real 1,220."

1,220 − 1,195 = **25 m**, which `tests/terrain.js` prints directly. The same document
says both 23 and 25.

## A5. Cell size: 330 m documented, 327 m measured

**Severity: minor.**

`CLAUDE.md` says "about 330 m a cell" in three places and `mkterrain.py:166` says "A cell
is 330 m across". `tests/terrain.js` prints **327 m**, and direct computation confirms
326.9 m. `ARCHITECTURE.md` correctly uses 327 m. "About 330" is defensible as rounding,
but it is inconsistent across files.

**Resolved in 1.7.** All four places now say 327 m.

## A6. The cascade timeline in `CLAUDE.md` is partly wrong

**Severity: minor. Resolved in 1.7, and then superseded.**

As reported, `CLAUDE.md` said: "That cascade settles at t = 78 s, after a 25 s pause at
t = 34 s."

**Measured at the time** (`cascade.js 1.1 55 0`):

| Claim | Measured |
| --- | --- |
| "settles at t = 78 s" | **Correct**, if it means when step 7's `done()` fires. The last event is at 72.4 s and `done()` additionally requires `S.t − S.lastEv > 6`, giving 78.4 s. |
| "a 25 s pause" | **Correct.** 28.2 s → 52.9 s is 24.7 s. |
| "at t = 34 s" | **Wrong.** The pause starts at 28.2 s. |

Also verified correct in the same run: 23 events, 16 branches out, 16.9% served
(≈1,039 MW lost).

**What happened instead.** Version 1.7 moved the lesson from 110% to 102% demand, because
the six out-of-service generators the old data pipeline had been counting as available
meant there was no working redispatch at 110% at all. Every figure above is now
historical. The current timeline, measured with `cascade.js 1.02 55 0`, is in
[06-testing.md](06-testing.md): 23 events, 15 of them trips, 16 branches out, 18.3%
served, first trip at 35.3 s, last event at 84.1 s, `done()` at 90.2 s, and **three**
quiet stretches rather than one.

## A7. `CLAUDE.md`'s `window.__gt` list is incomplete

**Severity: minor.**

`CLAUDE.md` lists: `S, LP, LINES, SITES, toScr, iso, gzw, cam, sel, cur, goStep, PCW,
tourOpen, tourGo, tcur, labN, shown, terrain, ground, draw, TG, TERRAIN, OBJ, UNDO, undo`.

`oahu/build.sh` actually exposes three more: **`BUSES`, `lit` and `ACTS`**.

## A8. `dc.py`'s dependencies are understated

**Severity: minor.**

Both `CLAUDE.md` and `README.md` say `tools/dc.py` "still needs numpy".

It also imports **`networkx`** (`dc.py:20`), and it reads the GridKit case from
`$GRIDKIT_CASES` directly (`dc.py:2`, `dc.py:21`) with **no network fallback**, so it
cannot run from a fresh clone the way `prep.py` can.

## A9. `README.md`'s build commands omit the interpreter

**Severity: minor, but it will bite a Windows user immediately.**

`README.md` shows `oahu/build.sh` and `town/build.sh` as bare commands. `CLAUDE.md`
correctly says "`build.sh` is POSIX `sh`, so run it with the Bash tool, not PowerShell"
and uses `sh oahu/build.sh`. On a Windows checkout without the executable bit, the bare
form fails.

## A10. `town/tests/t_sc.js heat heatop` demonstrates nothing

**Severity: moderate — a documented example that does not work as intended.**

Both `CLAUDE.md` and the command table name this pair as the way to run named scenarios.
Both scenarios trip line 17 (Campus–South) at 115% load, and **both produce byte-identical
output**:

```
served 100% fmin 60.00 fmax 60.00 out 1
```

`t_dyn.js` confirms independently that line 17 is a benign outage at that load — nothing
overloads, so the operator in `heatop` never has anything to act on. The obvious intent
(contrast operator-off with operator-on) is not demonstrated. Line 2, 8 or 13 would.

## A11. `README.md` says "no dependencies beyond Google Fonts" without qualification

**Severity: minor.**

Accurate for the page, but the repository also needs Python 3 to regenerate data,
Node to run the checks, and `numpy` + `networkx` for `dc.py`. The sentence is in a
paragraph about the built page, so it is arguably in scope, but a new developer reads it
as a statement about the repository.

## A12. Nothing documents `town/`

**Severity: moderate.**

`ARCHITECTURE.md` states in its own opening that it covers only `oahu/`, and `CLAUDE.md`
gives `town/` eight lines. `town/engine.js` and `town/ui.js` are 1,048 lines of
undocumented code that is still shipped and still linked from `README.md`.
[04-reference-town.md](04-reference-town.md) in this set is the first reference for it.

## A13. `CHANGELOG.md` has two separate **Known gaps** lists

**Severity: minor.**

At line 90 (under 1.3) and line 193 (under 1.2). The repository's own convention is to
remove an item when it is fixed and fold it into the entry that fixed it, so items in
both lists are still open. A reader who checks only the newest list misses five
pedagogical gaps recorded under 1.2.

## A14. `CLAUDE.md` is silent on the operator headroom bug it warns about in prose

**Severity: informational.**

`CLAUDE.md` states the rule clearly — "Plant headroom is `BUSES[i].pmax − S.gset[i]`,
never `pmax − S.G[i]`" — but `oahu/engine.js:417` breaks it. See
[08-limitations.md B1](08-limitations.md#b1-the-oahu-operator-checks-headroom-against-sg-not-sgset).

## A15. Minor wording: "`ui.js` holds the canvas renderer"

**Severity: informational.** `CLAUDE.md`'s layout section says `engine.js` is "pure model
code (no DOM)", which is accurate. It does not mention that `ui.js` depends on
`engine.js` for `clamp` — a 20-reference dependency that is easy to break if `clamp` were
ever moved for tidiness.

---

## Summary table

| # | Where | What | Severity |
| --- | --- | --- | --- |
| A1 | `README.md` | Terrain "true scale… 0.84 world units"; measured 4.06 at EXAG 2.4; contradicts its own 2.4× line | moderate — **fixed in 1.7** |
| A2 | `CLAUDE.md`, `ARCHITECTURE.md:1181` | "Kaala about 2.0 world units"; measured 4.06 | moderate — **fixed in 1.7** |
| A3 | `CLAUDE.md`, `ARCHITECTURE.md:1178` | "50 wide to 1 tall"; measured 28.7 : 1 | minor — **fixed in 1.7** |
| A4 | `CLAUDE.md`, `ARCHITECTURE.md:615` vs `:1680` | "23 m short" vs its own 1,195/1,220 = 25 m | minor |
| A5 | `CLAUDE.md`, `mkterrain.py:166` | "330 m a cell"; measured 327 m | minor — **fixed in 1.7** |
| A6 | `CLAUDE.md` | Pause "at t = 34 s"; measured 28.2 s | minor — **fixed in 1.7, then superseded** |
| A7 | `CLAUDE.md` | `window.__gt` list omits `BUSES`, `lit`, `ACTS` | minor |
| A8 | `CLAUDE.md`, `README.md` | `dc.py` also needs `networkx` and a local clone | minor |
| A9 | `README.md` | Build commands lack `sh` | minor |
| A10 | `CLAUDE.md` | `t_sc.js heat heatop` produces identical output | moderate |
| A11 | `README.md` | "no dependencies" needs qualifying | minor |
| A12 | all | `town/` is undocumented | moderate |
| A13 | `CHANGELOG.md` | Two Known-gaps lists | minor |
| A14 | `CLAUDE.md` vs code | Headroom rule stated but broken in `operator()` | informational |
| A15 | `CLAUDE.md` | `ui.js` → `engine.js` dependency on `clamp` unmentioned | informational |

---

# Part B — questions for the maintainer

These are things I could not settle from the source, and where guessing would have meant
inventing a rationale. I have left the code untouched in every case.

## Q1. The operator headroom bug (B1) — fix or document?

`oahu/engine.js:417` checks `G0[u] + mw > BUSES[u].pmax` where `G0` includes renewables.
The fix is one identifier. But it changes operator behaviour at Waipahu, and the operator
result is part of the lesson's calibration (`cascade.js 1.02 55 1` currently shifts
exactly 40 MW). Do you want it fixed and the calibration re-measured, or recorded as a
known conservative approximation?

**Still open, and now more interesting.** At 102% demand the operator picks 40 MW and
holds the grid, which agrees with what the reader is asked to do. At 104% and above it
sheds load instead of redispatching, even though a shift still exists that would work —
which is the symptom this question is about. The lesson sits at 102% partly because the
operator behaves correctly there.

## Q2. Is `town/` maintained, or archived?

It is shipped, linked from `README.md`, and about 1,048 lines behind `oahu/` on eight
separate improvements (see [08-limitations.md D7](08-limitations.md#d7-town-was-not-kept-in-step-with-oahu)),
including a crash that `oahu/` fixed. Three outcomes are reasonable and they imply very
different work:

- **Maintained** — port the fallback, the undo, the debug hook, and keep porting.
- **Frozen** — fix only the crash (B2) and say in `README.md` that `town/` is the earlier
  model, kept for its frequency dynamics and not otherwise developed.
- **Archived** — move it under a directory that says so.

I have documented it fully either way, but the answer changes what
[07-developer-guide.md](07-developer-guide.md) should tell a contributor.

## Q3. Where should this documentation live relative to `ARCHITECTURE.md`?

`ARCHITECTURE.md` is 98 KB for a non-programmer and covers `oahu/` only. This set is for
a developer and covers both. They overlap substantially on the Oahu model and renderer.
Options:

- Keep both, and add a line to each pointing at the other (my recommendation — they have
  genuinely different audiences).
- Fold `ARCHITECTURE.md`'s power-systems explanation into `docs/` and retire it.
- Keep `ARCHITECTURE.md` as the canonical account of `oahu/` and cut `docs/` back to
  `town/` plus the cross-cutting material.

I have **not** modified `README.md` to link `docs/`, because that is an existing file.
Say the word and I will add the link.

## Q4. Should the calibration become a machine-readable fixture?

Today the expected test output lives in prose in `CLAUDE.md` and now in
[06-testing.md](06-testing.md). Nothing fails if a number moves. A small JSON file of
expected values plus a comparison script would turn eight checks into a pass/fail suite
without adding a test runner or a dependency. Worth doing, or does the "print numbers and
read them" approach serve you better?

## Q5. The 5 MW `ptdf` perturbation and the 0.25 `lossFrac` clamp

Neither is explained anywhere. Were they tuned, or are they round numbers that worked? I
have marked both as undocumented rather than guessing.

## Q6. `.gitignore`'s bare `*.png`

Was the global rule intended, or was `oahu/tools/.tiles/` the only target? It currently
ignores any PNG anywhere in the repository, which would silently swallow a screenshot or
a diagram added later.

## Q7. Are the dead fields safe to remove?

`VMIN`/`VMAX`, `S.bus[i].short`, `S.line[i].tt`, `S.base`, `S.nEv` (in `oahu/`), `I.it`,
the `gridtown-oahu-tour` key, and `town/`'s `S.short`, `S.ofT` and `S.bus[i].th`. All are
written and never read. Some may be placeholders for work you have in mind. I have listed
them rather than removing anything.

## Q8. Should `oahu/tools/dc.py` stay?

It is superseded, needs two third-party packages, cannot fetch its own input, and nothing
depends on it. Keep it as a record of the DC-era check, or delete it?
