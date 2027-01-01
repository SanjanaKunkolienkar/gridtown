#!/bin/sh
# Assemble open.html: the same engine and the same renderer as index.html, on
# whatever PowerWorld case the reader opens in the page. POSIX sh, like the
# other builds. DEBUG=1 adds a window.__gt test hook.
#
#   sh oahu/build-open.sh
#
# Nothing has to be generated first. index.html and index-sc.html carry a case
# and a height map written ahead of time by the Python tools; this page reads
# its case from the reader's own file through caseload.js, and stands it on
# flat ground. engine.js, ui.js, head.html and body.html are the same bytes
# the other two pages use, which is the whole point of it.
cd "$(dirname "$0")"
{ sed -e 's#<title>[^<]*</title>#<title>GridTown: open a case</title>#' \
      -e "s#synthetic model of Oahu's grid#power system case read from a PowerWorld auxiliary file#" \
      -e 's#isometric diorama of the island, which rotates#isometric diorama of the network, which rotates#' \
      head.html
  sed -e 's#<h1>GridTown: Oahu</h1>#<h1>GridTown: open a case</h1>#' \
      -e 's#<p>How one tripped power line can black out a city on a very hot day.</p>#<p>The same model and map, on a case of your own.</p>#' \
      -e "s#Isometric map of Oahu's synthetic#Isometric map of the opened#" \
      -e 's#tilt the island instead#tilt the map instead#' \
      -e 's#Fit the island to the view#Fit the map to the view#' \
      body.html
  cat about-open.html
  printf '<script>\n{\n'
  cat caseload.js terrainload.js data-open.js terrain-open.js engine.js lesson-open.js ui.js
  [ -n "$DEBUG" ] && echo 'window.__gt={get S(){return S},get LP(){return LP},LINES,BUSES,SITES,lit,toScr,iso,cam,get sel(){return sel},set sel(v){sel=v},get cur(){return cur},goStep,PARA,tourOpen,tourGo,get tcur(){return tcur},get labN(){return shown.length},get shown(){return shown},terrain,ground,draw,get TG(){return TG},get TERRAIN(){return TERRAIN},get OBJ(){return OBJ},gzw:gz,get UNDO(){return UNDO},undo,get ACTS(){return ACTS},caseFromAux,readAux,get CASEMETA(){return CASEMETA},openCase};'
  printf '}\n</script>\n</body>\n</html>\n'
} > open.html
wc -c open.html
