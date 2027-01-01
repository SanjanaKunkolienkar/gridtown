const fs=require('fs');
// CASE names a data file beside this one, so the same scan runs on the South
// Carolina case: CASE=data-sc.js node oahu/tests/cascade.js 1.0
const CASE=process.env.CASE?__dirname+'/'+process.env.CASE:__dirname+'/../data.js';
eval((fs.readFileSync(CASE,'utf8')+fs.readFileSync(__dirname+'/../engine.js','utf8')).replace(/^const /gm,'var '));
const nm=k=>LINES[k].n;
// Where an island stood when its power flow first failed to solve. network()
// calls acSolve warm-started, then retries from a flat start after shedding,
// so a failing call with a warm start is a first failure. An iterate running
// away toward zero is what "no solution" looks like; a bad start point is not.
// Wrapping here keeps engine.js free of test instrumentation.
const FAIL=new Map();
{const inner=acSolve;
 acSolve=function(S,buses,Psch,Qsch,warm,skip){
   const r=inner(S,buses,Psch,Qsch,warm,skip);
   if(!r.ok&&!r.dark&&warm){
     let v0=9,vend=9;
     for(const b of buses){ if(S.vm&&S.vm[b]>.01&&S.vm[b]<v0)v0=S.vm[b];
                            if(r.vm[b]>.01&&r.vm[b]<vend)vend=r.vm[b]; }
     FAIL.set(S.t.toFixed(2),'island |V| was '+(v0<9?v0.toFixed(4):'n/a')+
       ' when the solve failed; Newton-Raphson gave up at '+(vend<9?vend.toFixed(4):'n/a')+
       ' after '+r.it+' iterations');
   }
   return r;
 };}
const load=S=>Math.max(...S.line.map((s,i)=>s.on?s.mva/LINES[i].rate:0));
const lowV=S=>BUSES.reduce((m,_,i)=>S.bus[i].dead||S.vm[i]<.2?m:Math.min(m,S.vm[i]),2);
function run(cfg,T=150,quiet){const S=newSim(cfg);for(let k=0;k<T/.02;k++)step(S,.02);if(!quiet)S.events.forEach(e=>{console.log('  '+e.t.toFixed(1).padStart(6),e.cat.padEnd(8),e.text);const f=(e.cat==='uvls'||e.cat==='collapse')&&FAIL.get(e.t.toFixed(2));if(f)console.log(' '.repeat(17)+f);});return S;}
const [lam,line,op]=process.argv.slice(2).map(Number);
if(isNaN(line)){ // scan initiating outages
  const S0=newSim({load:lam});
  console.log('max base loading',load(S0).toFixed(2),' lowest |V|',lowV(S0).toFixed(4),' losses',S0.loss.toFixed(1),'MW');
  const n1=nMinus1(S0);
  const bad=n1.filter(r=>r.worst>1||!r.ok||(r.ok&&!r.split&&r.lowV<0.9));
  console.log('N-1 violations',bad.length);
  for(const r of bad){
    const why=!r.ok?'NO SOLUTION':(r.worst>1?nm(r.wi)+' '+r.worst.toFixed(2):'')+(r.lowV<0.9?' |V| '+r.lowV.toFixed(3)+' at '+BUSES[r.lowB].n:'');
    console.log('  '+nm(r.k).padEnd(28),why.trim());
  }
  for(const r of bad){const S=run({load:lam,sched:[{t:1,line:r.k}]},150,true);
    console.log(nm(r.k).padEnd(28),'out',String(S.line.filter(l=>!l.on).length).padStart(2),'served',(served(S)/(TOTAL*lam)*100).toFixed(0).padStart(3)+'%','lowest |V|',lowV(S).toFixed(3));}
} else { const S=run({load:lam,op,sched:[{t:1,line}]});
  console.log('served',(served(S)/(TOTAL*lam)*100).toFixed(1)+'%','out',S.line.filter(l=>!l.on).length,'lowest |V|',lowV(S).toFixed(3)); }
