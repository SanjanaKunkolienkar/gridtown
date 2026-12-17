# GridTown project notes

## Layout
- Each explainer is built from parts into one self-contained `index.html`: `head.html` + `body.html` + `<script>{ data.js? engine.js ui.js }</script>`. Edit the parts, never `index.html` directly; rebuild with `build.sh`.
- `engine.js` is pure model code (no DOM) and is loaded by the Node tests in `tests/`. Keep it that way.
- `ui.js` holds the canvas renderer, camera, panels and lesson.

## Oahu model (oahu/)
- DC power flow on the Texas A&M Hawaii 37-bus case (89 branches, 1,136 MW). DC flows match the case's AC solution within 2 MW.
- Calibration the lesson depends on; re-check after any engine change:
  - 100% demand: N-1 secure (0 violations; 2 radial outages split the grid). Pearl City–Waipahu circuits go 77 → 98 MW on losing one.
  - 110% demand: 10 N-1 violations. Tripping Pearl City–Waipahu #1 (line index 55) cascades to 13 branches out and 671 MW lost (46% served).
  - Operator on, or a 60 to 120 MW shift from Waipahu to Kalaeloa, stops it. 160 MW overloads the Turtle transformer.
- Line heating: heat → L² with per-span time constant (TAU = 11 s × 0.8 to 1.2), trip at heat ≥ 1, one trip per step.
- Islands rebalance instantly (no frequency model): dispatchable plants absorb the mismatch by headroom; shortfall sheds load; an island with no dispatchable plant goes dark.

## Camera (oahu/ui.js)
- `iso(x, y, z)` projects with global YAW and PITCH. Objects store a world centre (cx, cy) and are re-sorted by `depth()` when the view changes; `buildLP()` rebuilds line geometry.
- `box`, `windows` and `house` draw only the faces turned toward the camera.

## Testing
- Browser checks use Playwright with Chrome: build with `DEBUG=1` to expose `window.__gt`.
- Check light and dark themes and a 420 px wide phone layout.

## Writing style for on-page text
- Written for ECE undergraduates who know KCL and Ohm's law but no power systems.
- Plain sentences, sentence case, no em dashes.
