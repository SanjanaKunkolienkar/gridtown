const run=require('./t_dyn.js');
const sc={
 calmSteam:{load:.9,ren:.25,sched:[{t:2,gen:5}]},
 normSteam:{load:1,ren:.3,sched:[{t:2,gen:5}]},
 windySteam:{load:1,ren:.55,sched:[{t:2,gen:5}]},
 normNuc1:{load:1,ren:.3,sched:[{t:2,gen:0}]},
 windyNuc1:{load:1,ren:.55,sched:[{t:2,gen:0}]},
 storm:{load:1,ren:.3,sched:[{t:2,line:0},{t:6,line:1}]},
 heat:{load:1.15,ren:.15,sched:[{t:2,line:17}]},
 heatop:{load:1.15,ren:.15,op:1,sched:[{t:2,line:17}]},
};
for(const k of process.argv.slice(2)){console.log('###',k);const r=run(sc[k],120);console.log('served',(r.sv*100).toFixed(0)+'%','fmin',r.fmin.toFixed(2),'fmax',r.fmax.toFixed(2),'out',r.trips);}
