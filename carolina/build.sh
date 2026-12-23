#!/bin/sh
# Assemble index.html from the parts. DEBUG=1 adds a window.__ct test hook.
cd "$(dirname "$0")"
{ cat head.html body.html; printf '<script>\n{\n'; cat data.js toy.js engine.js ui.js; [ -n "$DEBUG" ] && echo 'window.__ct={get S(){return S},BUSES,BR,GENS,SUBS,toScr,cam,get sel(){return sel},get cur(){return cur},goStep,draw,newSim,solve,loading,get hov(){return hov},priceColor};'; printf '}\n</script>\n</body>\n</html>\n'; } > index.html
wc -c index.html
