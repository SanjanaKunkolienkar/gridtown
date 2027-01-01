# The GridTown: Oahu conference paper

A six-page IEEE conference paper (IEEEtran, `conference` mode) about `oahu/`:
the design principles it was built to, the implementation, and the verification
of the model against the source case's own solved state.

**It is a tool and design paper, not an assessment paper.** No student data has
been collected. Section VI states the evaluation design and the conditions that
would falsify the design claims; it does not report a result. Nothing in the
paper should be edited to imply otherwise without data behind it.

## Build

```sh
sh paper/build.sh            # main.tex      -> paper/main.pdf
sh paper/build.sh simulator  # simulator.tex -> paper/simulator.pdf
```

POSIX `sh`, so run it with Bash and not PowerShell, like the rest of this repo.
It needs `pdflatex` and `bibtex` from a TeX distribution; it was written against
TeX Live 2025. `IEEEtran.cls` and `IEEEtran.bst` come with TeX Live, so nothing
has to be vendored. Intermediate files (`.aux`, `.bbl`, `.log`) are gitignored.

## Files

| File | What it is |
| --- | --- |
| `main.tex` | The Oahu-centred draft. Five pages. |
| `simulator.tex` | The tool-centred rewrite asked for in review: the title names the simulator, the introduction positions it beside existing packages, Section II is the construction of the tool, Oahu is Section IV and a second location is Section V. Six pages. |
| `refs.bib` | 25 references. Every entry was checked against the publisher page, Crossref or arXiv before it went in. **Do not add one from memory**: if it cannot be confirmed, drop the citation instead. |
| `build.sh` | The build. |
| `fig/*.png` | The figures. `main.tex` uses four of them; `simulator.tex` drops `fig4-divider.png` for space and adds `fig5-sc.png`, the renderer on the South Carolina case. Generated, but committed, for the same reason `index.html` is: the PDF has to build on a machine with no Chrome and no copy of the app. |
| `tools/mkfig5.js` | Takes Fig. 5 from `oahu/index-sc.html` at the opening step of its lesson, which runs at 95% of peak demand. Captures the canvas alone, since Fig. 1 already carries the whole interface. Needs Playwright on `NODE_PATH`, as `mkfigs.js` does. |
| `tools/mkfigs.js` | Regenerates all four figures by driving the real page. |

## Figures

They are screenshots of the application doing the thing the caption says, taken
by Playwright driving the installed Chrome. To regenerate them:

```sh
cd <a scratch folder outside this repo> && npm i playwright
cd /d/Github/gridtown
DEBUG=1 sh oahu/build.sh     # mkfigs.js needs the window.__gt hook
NODE_PATH=<that folder>/node_modules node paper/tools/mkfigs.js
sh oahu/build.sh             # put the clean build back, or you will commit the debug one
```

Playwright stays out of the repo, so there is no `package.json` here and
`NODE_PATH` is how the script finds it. The script prints the cascade's end
state at the end: it must say 16 branches out and 23 events, which are the
numbers quoted in Section V and in the Fig. 4 caption.

`fig3-cascade.png` takes about 100 seconds to capture, because the cascade runs
in real time and the page has no speed control. That is principle P6, not a
slow script.

## Numbers

Every measured figure in the paper comes from this repository and most are
reproducible:

```sh
node oahu/tests/acref.js          # Table II
node oahu/tests/cascade.js 1.0    # Section V, 100% demand
node oahu/tests/cascade.js 1.02   # Section V, 102% demand and the cascade
node oahu/tests/terrain.js        # the heightfield figures in Section IV-C
python -I oahu/tools/prep_sc_ac.py   # simulator.tex Section V: writes oahu/data-sc.js
node oahu/tests/portable.js          # ... then solves it with the same engine
node oahu/tests/portable.js ../data.js   # the same comparison on Hawaii, as a control
python -I oahu/tools/mkterrain_sc.py # Fig. 5: the South Carolina height map
sh oahu/build-sc.sh            # ... then the page Fig. 5 is a screenshot of
node paper/tools/mkfig5.js           # ... then the screenshot itself
```

The case statistics in Section IV-A (37 buses, 31 substations, 89 branches at
17/60/12, 1136.3 MW, 1049.1 MW dispatchable, 863.4 MW in service, 185.7 MW of
headroom, 294.0 MW of renewable nameplate) are sums over `oahu/data.js`.

If a number in the paper and a number in the code ever disagree, the code is
right and the paper is stale.

## Before submitting

- Pick the venue and check its page limit. Six pages fits NAPS and TPEC. For a
  five-page limit (IEEE PES General Meeting), the cheapest cut is Fig. 2 and
  Section IV-E, which together are about three quarters of a column.
- Decide whether to disclose AI assistance in the implementation. There is a
  commented-out `\section*{Acknowledgment}` near the end of `main.tex` for it.
  Many calls for papers now require such a statement.
- Add funding acknowledgments in the same place.
- The title block carries a single author. Add co-authors there if that changes.
