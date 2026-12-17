const fs=require('fs');eval(fs.readFileSync(__dirname+'/../engine.js','utf8').replace(/\bconst /g,'var ').replace(/\blet Sref/,'var Sref'));
for(const cfg of [{load:1,ren:.3},{load:1.15,ren:.15,sched:[{t:1,line:17}]},{load:1,ren:.3,sched:[{t:1,line:0},{t:2,line:1}]}]){
 const S=newSim(cfg); for(let k=0;k<200;k++)step(S,.02);
 let worst=0; BUSES.forEach((b,i)=>{let out=0;LINES.forEach((l,j)=>{if(l.a===i)out+=S.line[j].flow;if(l.b===i)out-=S.line[j].flow});if(S.bus[i].dead)return;worst=Math.max(worst,Math.abs(out-S.P[i]))});
 const isl=islandOf(S).map(I=>I.buses.reduce((s,b)=>s+S.P[b],0).toFixed(3));
 console.log('max KCL mismatch MW',worst.toExponential(2),'island balance',isl.join(' '), 'gen total',S.gen.reduce((s,g)=>s+g.pe,0).toFixed(1),'served',served(S).toFixed(1));
}
