const fs=require('fs');eval(fs.readFileSync(__dirname+'/../engine.js','utf8').replace(/\bconst /g,'var ').replace(/\blet Sref/,'var Sref'));
global.run=function(cfg,T=150,quiet=false){const S=newSim(cfg);let fmin=60,fmax=60;for(let k=0;k<T/0.02;k++){step(S,0.02);const m=mainIsland(S);if(m){const f=60+S.bus[m.buses[0]].df;fmin=Math.min(fmin,f);fmax=Math.max(fmax,f)}}
 const sv=served(S)/(cfg.load*TOTAL);
 if(!quiet)S.events.forEach(e=>console.log('  '+e.t.toFixed(1).padStart(6),e.cat.padEnd(6),e.text));
 return {S,fmin,fmax,sv,trips:S.line.filter(l=>!l.on).length};}
module.exports=run;
if(require.main===module){
 for(const [nm,cfg] of [['calm',{load:.9,ren:.25}],['heat',{load:1.15,ren:.15}]]){
  console.log('==',nm);
  LINES.forEach((l,i)=>{const r=run({...cfg,sched:[{t:1,line:i}]},150,true);console.log(i.toString().padStart(2),l.n.padEnd(22),'out',r.trips,'served',(r.sv*100).toFixed(0)+'%','fmin',r.fmin.toFixed(2),'fmax',r.fmax.toFixed(2));});
 }
}
