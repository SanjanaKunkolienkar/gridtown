#!/bin/sh
# Assemble index.html from the parts. DEBUG=1 adds a window.__ct test hook.
cd "$(dirname "$0")"
{ cat head.html body.html; printf '<script>\n{\n'; cat data.js terrain.js toy.js engine.js ui.js; [ -n "$DEBUG" ] && echo 'window.__ct={get S(){return S},get BUSES(){return BUSES},get BR(){return BR},get GENS(){return GENS},get SUBS(){return SUBS},get SITE(){return SITE},get NET(){return NET},get TOY(){return TOY},toScr,cam,get sel(){return sel},get cur(){return cur},get PR(){return PR},get probed(){return probed},get quizPick(){return quizPick},STEPS,goStep,draw,render,refresh,newSim,solve,loading,get hov(){return hov},priceColor,probeAt,probeBusOf,fit,setView,gz,gpx,gScr,brEnds,lineAct,get TG(){return TG},get YAW(){return YAW},get TILT(){return TILT},get PU(){return PU},get PLAN(){return PLAN}};'; printf '}\n</script>\n</body>\n</html>\n'; } > index.html
wc -c index.html
