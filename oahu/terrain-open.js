// Flat ground under whatever case the reader opened.
//
// terrain.js and terrain-sc.js are real height maps, fetched tile by tile
// ahead of time by tools/mkterrain.py and written into the page. A case
// opened at run time has no such file, and fetching 36 elevation tiles would
// make the page need a network, which is the one property it is built not to
// need. So the viewer stands the network on level ground and says so.
//
// The grid has to cover the case in the renderer's own world space. That
// mapping is ui.js's toT, repeated here because this part is concatenated
// ahead of ui.js and toT does not exist yet. Every byte is 1, which TG
// decodes as land at zero metres: a 0 would read as sea and the whole case
// would stand in water.
const TERRAIN = (() => {
  const tt = (e, n) => [(e - n) / 2, (-e - n) / 2];   // = ui.js toT
  const P = BUSES.map(b => tt(b.e, b.nn));
  // Ground past the outermost substation, as a share of the case rather than
  // a fixed distance: 6 km is a wide shore on a 50 km island and invisible on
  // a 250 km state. Enough that no substation stands on the edge.
  const w = Math.max(...P.map(p => p[0])) - Math.min(...P.map(p => p[0]));
  const h = Math.max(...P.map(p => p[1])) - Math.min(...P.map(p => p[1]));
  const pad = Math.max(1.5, 0.07 * Math.max(w, h));
  const x0 = Math.min(...P.map(p => p[0])) - pad, x1 = Math.max(...P.map(p => p[0])) + pad;
  const y0 = Math.min(...P.map(p => p[1])) - pad, y1 = Math.max(...P.map(p => p[1])) + pad;
  // Resolution is bounded by frame time, not by bytes: terrain() fills a cell
  // at a time, and about 32,000 of them is 8 ms of a 27 ms frame. Flat ground
  // needs no detail at all, so this is the coarsest grid that still gives the
  // edge of the land a straight line.
  const nx = 96, ny = Math.max(24, Math.min(96, Math.round(96 * (y1 - y0) / (x1 - x0)) || 96));
  let s = '';
  for (let i = 0; i < nx * ny; i++) s += '\u0001';
  return { nx, ny, x0, y0, dx: (x1 - x0) / (nx - 1), dy: (y1 - y0) / (ny - 1),
           step: 5, exag: 1, d: btoa(s), flat: 1 };
})();
