#!/bin/sh
# Assemble index-sc.html: the same engine and the same renderer as index.html,
# on the 500-bus South Carolina case, with its own lesson. POSIX sh, like the
# other builds. DEBUG=1 adds a window.__gt test hook.
#
#   sh oahu/build-sc.sh
#
# Run python -I oahu/tools/prep_sc_ac.py and python -I oahu/tools/mkterrain_sc.py
# first; they write data-sc.js and terrain-sc.js beside this script.
#
# Only three of the six parts differ from index.html: the case, the height map
# and the lesson. engine.js and ui.js are the same bytes, which is the point.
cd "$(dirname "$0")"
{ sed -e 's#<title>[^<]*</title>#<title>GridTown: South Carolina</title>#' \
      -e "s#synthetic model of Oahu's grid#synthetic model of South Carolina's 500-bus grid#" \
      -e 's#isometric diorama of the island, which rotates#isometric diorama of the state, which rotates#' \
      head.html
  sed -e 's#<h1>GridTown: Oahu</h1>#<h1>GridTown: South Carolina</h1>#' \
      -e 's#<p>How one tripped power line can black out a city on a very hot day.</p>#<p>How one tripped power line can take half a state down with it.</p>#' \
      -e "s#Isometric map of Oahu's synthetic#Isometric map of South Carolina's synthetic#" \
      -e 's#tilt the island instead#tilt the map instead#' \
      -e 's#Fit the island to the view#Fit the map to the view#' \
      body.html
  cat about-sc.html
  printf '<script>\n{\n'
  cat data-sc.js terrain-sc.js engine.js lesson-sc.js ui.js
  [ -n "$DEBUG" ] && echo 'window.__gt={get S(){return S},get LP(){return LP},LINES,BUSES,SITES,lit,toScr,iso,cam,get sel(){return sel},set sel(v){sel=v},get cur(){return cur},goStep,PARA,tourOpen,tourGo,get tcur(){return tcur},get labN(){return shown.length},get shown(){return shown},terrain,ground,draw,get TG(){return TG},get TERRAIN(){return TERRAIN},get OBJ(){return OBJ},gzw:gz,get UNDO(){return UNDO},undo,get ACTS(){return ACTS}};'
  printf '}\n</script>\n</body>\n</html>\n'
} > index-sc.html
wc -c index-sc.html
