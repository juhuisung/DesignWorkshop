import { Sim, runComparison } from './sim.js';
const fails=[]; const ok=(c,m)=>{ if(!c) fails.push(m); };
function run(label, params, T=600, hook){
  const sim=new Sim(params); const S=sim.world.stair; const dt=0.05;
  let maxCap=0, oppViol=0, nan=0, blockedT=0, stuckMax=0, maxJump=0, heightErr=0, handleViol=0, t0=Date.now();
  const lastPos=new Map(), still=new Map();
  for(let t=0;t<T;t+=dt){
    if(hook) hook(sim,t);
    const prevY=new Map(sim.onStair.map(a=>[a.id,a.y]));
    sim.step(dt);
    maxCap=Math.max(maxCap,sim.onStair.length);
    if(S.nL===1){ const d=new Set(sim.onStair.map(a=>a.dir)); if(d.size>1) oppViol++; }
    for(const a of sim.onStair){ if(prevY.has(a.id)) maxJump=Math.max(maxJump,Math.abs(a.y-prevY.get(a.id))); heightErr=Math.max(heightErr,Math.abs(a.y-S.height(a.s))); }
    for(const r of sim.rails){ for(const trk of [['held','grab'],['move','park']]){ const hs=r.handles.filter(h=>trk.includes(h.state)).sort((p,q)=>p.s-q.s); for(let i=1;i<hs.length;i++) if(hs[i].s-hs[i-1].s<0.2&&!(hs[i].state==='move'&&hs[i-1].state==='move'&&hs[i].target!==hs[i-1].target)){ handleViol++; } } for(const h of r.handles){ if(h.state==='held'&&(!h.holder||h.holder.handle!==h)) handleViol++; } }
    for(const a of sim.onStair) if(a.kind==='kid'&&sim.railsFor(a.dir).length&&!a.handle) handleViol++;
    for(const a of sim.agents){
      if(![a.x,a.y,a.z].every(Number.isFinite)) nan++;
      if(a.mode==='floor' && !(a.cur&&(a.cur.k==='enter'||a.cur.k==='exit')) && sim.nav[a.f].isB(a.x,a.z)) blockedT+=dt;
      if(a.state==='walking'){ const p=lastPos.get(a.id); if(p&&Math.hypot(p.x-a.x,p.z-a.z)<1e-3){ still.set(a.id,(still.get(a.id)||0)+dt); stuckMax=Math.max(stuckMax,still.get(a.id)); } else still.set(a.id,0); } else still.set(a.id,0);
      lastPos.set(a.id,{x:a.x,z:a.z});
    }
  }
  const ms=Date.now()-t0, st=sim.stats(), su=sim.summary();
  console.log(`\n[${label}] kids=${params.childCount} tch=${st.teachers} w=${params.stairWidth??1.6} lanes=${S.nL} scen=${params.scenario??'A'} ${ms}ms (${(ms/(T/dt)).toFixed(2)}ms/step)`);
  console.log(`  passes=${su.passes} thr/h=${su.throughputHour.toFixed(0)} stair=${su.avgStairTime?.toFixed(1)}s (H ${su.avgStairTimeH?.toFixed(1)} / N ${su.avgStairTimeN?.toFixed(1)}) wait=${su.avgWait?.toFixed(1)}s handleUse=${(su.handleUseRate*100).toFixed(0)}% calls/h=${su.callsHour.toFixed(0)} gaveUp=${su.gaveUp} hWait=${su.handleWaitAvg?.toFixed(1)} enc/h=${su.encountersHour.toFixed(0)}`);
  console.log(`  maxCap=${maxCap} oppViol=${oppViol} nan=${nan} blocked=${blockedT.toFixed(1)}s stuckMax=${stuckMax.toFixed(1)}s yJump=${maxJump.toFixed(3)} hErr=${heightErr.toFixed(4)} handleViol=${handleViol} events=${JSON.stringify(su.events.map(e=>[e.name,e.gatherTime&&+e.gatherTime.toFixed(1),e.arrived+'/'+e.joined]))}`);
  ok(nan===0,label+': NaN'); ok(maxCap<=(params.stairCap??14),label+': cap'); ok(oppViol===0,label+': opp dirs single lane');
  ok(heightErr<1e-9,label+': height'); ok(maxJump<0.1,label+': y jump'); ok(stuckMax<20,label+': stuck '+stuckMax.toFixed(1)); ok(handleViol===0,label+': handle violation '+handleViol); ok(blockedT<8,label+': blocked '+blockedT.toFixed(1));
  return {sim,su};
}
for(const n of [5,20,50]) { const {su}=run('A'+n,{childCount:n}); ok(su.passes>0,'no passes '+n); }
const evHook=(sim,t)=>{ if(Math.abs(t-100)<0.025) sim.startEvent('lunch'); if(Math.abs(t-300)<0.025) sim.startEvent('story'); if(Math.abs(t-480)<0.025) sim.startEvent('home'); };
{ const {su}=run('events',{childCount:40,teachers:3},620,evHook); ok(su.events.length===3,'events not completed '+su.events.length); ok(su.events.every(e=>e.gatherTime!=null),'gather time missing'); }
for(const rs of ['both','outer','inner']) { const {su}=run('B-'+rs,{childCount:30,scenario:'B',product:{railSide:rs}}); ok(su.handleUseRate>0,'handle unused '+rs); }
run('B-narrow',{childCount:30,stairWidth:1.0,scenario:'B'});
run('B-3handles',{childCount:40,scenario:'B',product:{handles:3}});
run('B-8handles',{childCount:50,scenario:'B',product:{handles:8},railSide:'outer'});
run('B-events',{childCount:50,teachers:4,scenario:'B'},620,evHook);
{ const sim=new Sim({childCount:30,teachers:3}); for(let t=0;t<120;t+=0.05) sim.step(0.05); sim.set('childCount',8); sim.set('teachers',1); for(let t=0;t<300;t+=0.05) sim.step(0.05); const st=sim.stats(); console.log('\n[shrink] kids',st.total,'teachers',st.teachers); ok(st.total<=9&&st.teachers===1,'shrink '+st.total+'/'+st.teachers); }
{ const a=new Sim({childCount:20,scenario:'B'}), c=new Sim({childCount:20,scenario:'B'}); for(let t=0;t<200;t+=0.1){a.step(0.1);c.step(0.1);} ok(a.summary().passes===c.summary().passes,'not deterministic'); }
const cmp=await runComparison({childCount:30},300,null,[{t:60,ev:'story'},{t:180,ev:'lunch'}]); console.log('\n[compare]',JSON.stringify({A:[cmp.A.avgStairTime?.toFixed(1),cmp.A.events.map(e=>e.gatherTime?.toFixed(0))],B:[cmp.B.avgStairTime?.toFixed(1),cmp.B.handleUseRate.toFixed(2),cmp.B.events.map(e=>e.gatherTime?.toFixed(0))]}));
console.log('\nFAILS:',fails.length?fails:'none');
