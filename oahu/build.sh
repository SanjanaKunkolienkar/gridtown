#!/bin/sh
# Assemble index.html from the parts. DEBUG=1 adds a window.__gt test hook.
cd "$(dirname "$0")"
{ cat head.html body.html about.html; printf '<script>\n{\n'; cat data.js terrain.js engine.js lesson.js ui.js; [ -n "$DEBUG" ] && echo 'window.__gt={get S(){return S},get LP(){return LP},LINES,BUSES,SITES,lit,toScr,iso,cam,get sel(){return sel},set sel(v){sel=v},get cur(){return cur},goStep,PARA,tourOpen,tourGo,get tcur(){return tcur},get labN(){return shown.length},get shown(){return shown},terrain,ground,draw,get TG(){return TG},get TERRAIN(){return TERRAIN},get OBJ(){return OBJ},gzw:gz,get UNDO(){return UNDO},undo,get ACTS(){return ACTS}};'; printf '}\n</script>\n</body>\n</html>\n'; } > index.html
wc -c index.html
