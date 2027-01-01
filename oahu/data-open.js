// The case the viewer is showing, which is whatever file the reader opened.
//
// data.js and data-sc.js are written ahead of time by the Python tools and
// are constants in the page. This one is read at start from sessionStorage,
// where the picker in lesson-open.js put it after caseload.js parsed the
// reader's file. Everything after this point, engine.js and ui.js included,
// sees the same three names it always sees and is unchanged.
//
// Why a reload rather than rebinding. NB, LINES and TOTAL in engine.js, and
// BP, SITES and OBJ in ui.js, are all derived from BUSES when the page loads.
// Swapping a case in place means rebuilding every one of them, the way
// carolina/engine.js does with useNet. A reload does it for nothing, costs a
// few milliseconds on a local file, and leaves the two calibrated pages
// byte for byte as they were.
const CASEKEY = 'gridtown-open-case';
const TERRKEY = 'gridtown-open-terrain';

// Somewhere to stand before the reader has opened anything: two buses, one
// line, and enough load to draw. The page covers it with the picker, so this
// is never really looked at, but the renderer has to have a case.
const EMPTYCASE = {
  BUSES: [
    { n: 'No case open', kv: 138, e: -6, nn: 0, load: 0, qld: 0, gen: 60, pmax: 120,
      ren: 0, renCap: 0, qg: 0, sh: 0, vs: 1, qmin: -50, qmax: 50, bt: 2, fuel: '', rk: '' },
    { n: 'Open a file', kv: 138, e: 6, nn: 0, load: 50, qld: 0, gen: 0, pmax: 0,
      ren: 0, renCap: 0, qg: 0, sh: 0, vs: 1, qmin: 0, qmax: 0, bt: 0, fuel: '', rk: '' },
  ],
  BR: [[0, 1, .01, .08, .002, 200]],
  REF: { vm: [1, 1], ang: [0, 0], p: [0, 0], q: [0, 0] },
  meta: null,
};

const CASE = (() => {
  try {
    const s = sessionStorage.getItem(CASEKEY);
    if (s) {
      const c = JSON.parse(s);
      if (c && c.BUSES && c.BUSES.length && c.BR && c.BR.length) return c;
    }
  } catch (e) { /* a private window with no storage, or a half-written entry */ }
  return EMPTYCASE;
})();

const BUSES = CASE.BUSES;
const BR = CASE.BR;
const REF = CASE.REF;
const CASEMETA = CASE.meta;
const CASENAME = CASE.name || '';
