const fs=require('fs');eval((fs.readFileSync(__dirname+'/../data.js','utf8')+fs.readFileSync(__dirname+'/../engine.js','utf8')).replace(/\bconst /g,'var '));
const nm=k=>LINES[k].n;
function run(cfg,T=150,quiet){const S=newSim(cfg);for(let k=0;k<T/.02;k++)step(S,.02);if(!quiet)S.events.forEach(e=>console.log('  '+e.t.toFixed(1).padStart(6),e.cat.padEnd(6),e.text));return S;}
const [lam,line,op]=process.argv.slice(2).map(Number);
if(isNaN(line)){ // scan initiating outages
  const S0=newSim({load:lam}); console.log('max base', Math.max(...S0.line.map((s,i)=>Math.abs(s.flow)/LINES[i].rate)).toFixed(2));
  const n1=nMinus1(S0).filter(r=>r.worst>1); console.log('N-1 violations', n1.length, n1.map(r=>nm(r.k)+'→'+nm(r.wi)+' '+r.worst.toFixed(2)).join('; '));
  for(const r of n1){const S=run({load:lam,sched:[{t:1,line:r.k}]},150,true);console.log(nm(r.k).padEnd(28),'out',S.line.filter(l=>!l.on).length,'served',(served(S)/(TOTAL*lam)*100).toFixed(0)+'%');}
} else { const S=run({load:lam,op,sched:[{t:1,line}]}); console.log('served',(served(S)/(TOTAL*lam)*100).toFixed(1)+'%','out',S.line.filter(l=>!l.on).length); }
