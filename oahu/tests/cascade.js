const fs=require('fs');eval((fs.readFileSync(__dirname+'/../data.js','utf8')+fs.readFileSync(__dirname+'/../engine.js','utf8')).replace(/^const /gm,'var '));
const nm=k=>LINES[k].n;
const load=S=>Math.max(...S.line.map((s,i)=>s.on?s.mva/LINES[i].rate:0));
const lowV=S=>BUSES.reduce((m,_,i)=>S.bus[i].dead||S.vm[i]<.2?m:Math.min(m,S.vm[i]),2);
function run(cfg,T=150,quiet){const S=newSim(cfg);for(let k=0;k<T/.02;k++)step(S,.02);if(!quiet)S.events.forEach(e=>console.log('  '+e.t.toFixed(1).padStart(6),e.cat.padEnd(8),e.text));return S;}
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
