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
    maxCap=Math.max(maxCap,sim.onStair.filter(a=>!a.resc).length);
    if(S.nL===1){ const d=new Set(sim.onStair.filter(a=>!a.resc).map(a=>a.dir)); if(d.size>1) oppViol++; }
    for(const a of sim.onStair){ if(prevY.has(a.id)) maxJump=Math.max(maxJump,Math.abs(a.y-prevY.get(a.id))); heightErr=Math.max(heightErr,Math.abs(a.y-S.height(a.s))); }
    for(const r of sim.rails){ for(const trk of [['held','grab'],['move','park']]){ const hs=r.handles.filter(h=>trk.includes(h.state)).sort((p,q)=>p.s-q.s); for(let i=1;i<hs.length;i++) if(hs[i].s-hs[i-1].s<0.2&&!(hs[i].state==='move'&&hs[i-1].state==='move'&&hs[i].target!==hs[i-1].target)){ handleViol++; } } for(const h of r.handles){ if(h.state==='held'&&(!h.holder||h.holder.handle!==h)) handleViol++; } }
    for(const a of sim.onStair) if(a.kind==='kid'&&!a.resc&&sim.railsFor(a.dir).length&&!a.handle) handleViol++;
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
{ const {su}=run('events',{childCount:40,teachers:3},720,evHook); ok(su.events.length===3,'events not completed '+su.events.length); ok(su.events.every(e=>e.gatherTime!=null),'gather time missing'); }
for(const rs of ['both','outer','inner']) { const {su}=run('B-'+rs,{childCount:30,scenario:'B',product:{railSide:rs}}); ok(su.handleUseRate>0,'handle unused '+rs); }
run('B-narrow',{childCount:30,stairWidth:1.0,scenario:'B',product:{handles:1}});
run('B-3handles',{childCount:40,scenario:'B',product:{handles:3}});
run('B-8handles',{childCount:50,scenario:'B',product:{handles:8},railSide:'outer'});
run('B-events',{childCount:50,teachers:4,scenario:'B'},620,evHook);
{ const sim=new Sim({childCount:30,teachers:3}); for(let t=0;t<120;t+=0.05) sim.step(0.05); sim.set('childCount',8); sim.set('teachers',1); for(let t=0;t<300;t+=0.05) sim.step(0.05); const st=sim.stats(); console.log('\n[shrink] kids',st.total,'teachers',st.teachers); ok(st.total<=9&&st.teachers===1,'shrink '+st.total+'/'+st.teachers); }
{ const a=new Sim({childCount:20,scenario:'B'}), c=new Sim({childCount:20,scenario:'B'}); for(let t=0;t<200;t+=0.1){a.step(0.1);c.step(0.1);} ok(a.summary().passes===c.summary().passes,'not deterministic'); }
// 안전 모델: 손잡이 레일(B)이 일반 계단(A)보다 예상 휘청임이 낮고, A에서는 손 지지 없는 이동과 몸 틀어짐이 생겨야 함
{ const r={}; for(const sc of ['A','B']){ const sim=new Sim({childCount:30,scenario:sc}); for(let t=0;t<900;t+=0.1) sim.step(0.1); r[sc]=sim.summary().safety; }
  console.log('\n[safety]',JSON.stringify({A:[r.A.expPer100.toFixed(2),r.A.near,r.A.falls,(r.A.unsupportedShare*100).toFixed(0)+'%',(r.A.twistShare*100).toFixed(0)+'%'],B:[r.B.expPer100.toFixed(2),r.B.near,r.B.falls,(r.B.unsupportedShare*100).toFixed(0)+'%']}));
  ok(r.B.expPer100<r.A.expPer100*0.7,'B not safer'); ok(r.A.unsupportedShare>0&&r.A.twistShare>0,'A support mix missing'); ok(r.B.twistShare===0,'B twisted'); ok(r.A.top.length>0,'no risky steps'); }
{ const sim=new Sim({childCount:30}); let a=null; for(let t=0;t<200&&!a;t+=0.05){ sim.step(0.05); if(t>20) a=sim.forceStumble(); } ok(a&&a.fall>0,'forced fall in A'); for(let t=0;t<8;t+=0.05) sim.step(0.05); ok(!a.fall||a.fall<=0,'did not get up'); }
{ const sim=new Sim({childCount:30,scenario:'B'}); let a=null; for(let t=0;t<200&&!a;t+=0.05){ sim.step(0.05); if(t>20) a=sim.forceStumble(); } ok(a&&a.wob>0&&!a.fall,'B handle should recover'); }
const cmp=await runComparison({childCount:30},300,null,[{t:60,ev:'story'},{t:180,ev:'lunch'}]); console.log('\n[compare]',JSON.stringify({A:[cmp.A.avgStairTime?.toFixed(1),cmp.A.events.map(e=>e.gatherTime?.toFixed(0))],B:[cmp.B.avgStairTime?.toFixed(1),cmp.B.handleUseRate.toFixed(2),cmp.B.events.map(e=>e.gatherTime?.toFixed(0))]}));
{ const sim=new Sim({childCount:24,teachers:2}); for(let t=0;t<12;t+=0.05) sim.step(0.05); sim.startEvent('lunch'); for(let t=0;t<4;t+=0.05) sim.step(0.05);
  const kid=sim.agents.find(a=>a.kind==='kid'&&!a.gone&&!a.injured); sim.startRescue(kid);
  const time=sim.time, healthy=sim.agents.filter(a=>a.kind==='kid'&&!a.injured&&!a.leaving&&!a.gone);
  ok(sim.skipEvent(),'skip event: no active event');
  const ev=sim.evLog.at(-1), injured=sim.agents.find(a=>a.kind==='kid'&&a.injured);
  ok(sim.time===time,'skip event: advanced simulation time');
  ok(!sim.ev&&ev.skipped,'skip event: missing skipped log');
  ok(ev.joined===healthy.length&&ev.arrived===healthy.length,'skip event: gathering counts');
  ok(healthy.every(a=>a.mode==='floor'&&a.f===0&&a.cur?.k==='act'&&a.cur.act==='event'),'skip event: child not teleported to destination');
  ok(injured&&injured.mode==='floor'&&injured.f===1&&injured.cur?.k==='act'&&injured.cur.act==='treat'&&sim.nurseUse.includes(injured),'skip event: injured child not moved to nurse');
  ok(!sim.onStair.some(a=>a.kind==='kid')&&!sim.qUp.list.some(a=>a.kind==='kid')&&!sim.qDown.list.some(a=>a.kind==='kid')&&!sim.qSlide.list.some(a=>a.kind==='kid'),'skip event: child remains in stair or queue');
  const afterSkip=sim.time; sim.step(0.5); ok(sim.time>afterSkip,'skip event: simulation stopped');
  for(let t=0;t<100;t+=0.05) sim.step(0.05);
  ok(!injured.injured&&!sim.nurseUse.includes(injured),'skip event: nurse treatment did not finish'); }
console.log('\nFAILS:',fails.length?fails:'none');
// 넘어짐 → 계단 정지 → 선생님 도착 → 보건실 → 계단 다시 움직임
{ const sim=new Sim({childCount:30,teachers:2}); let forced=null, froze=false, heldStill=true, maxNurse=0;
  for(let t=0;t<400;t+=0.05){
    if(!forced && t>40){ const before=sim.safe.falls; const a=sim.forceStumble(); if(a&&sim.safe.falls>before) forced=a; }
    const pos=new Map(sim.onStair.filter(a=>!a.resc).map(a=>[a.id,a.s]));
    sim.step(0.05);
    if(sim.frozen){ froze=true; for(const a of sim.onStair) if(!a.resc&&pos.has(a.id)&&Math.abs(a.s-pos.get(a.id))>1e-9) heldStill=false; }
    maxNurse=Math.max(maxNurse,sim.nurseUse.filter(Boolean).length);
  }
  console.log('\n[rescue] forced',!!forced,'froze',froze,'heldStill',heldStill,'resp',sim.safe.respT.map(x=>x.toFixed(1)),'nurseVisits',sim.safe.nurseVisits,'stillInjured',!!(forced&&forced.injured),'frozenNow',sim.frozen,'maxNurse',maxNurse);
  ok(forced&&froze,'rescue: no freeze'); ok(heldStill,'rescue: kids moved while frozen'); ok(sim.safe.respT.length>=1,'rescue: teacher never arrived'); ok(sim.safe.nurseVisits>=1,'rescue: no nurse visit');
  ok(forced&&!forced.injured,'rescue: treatment never ended'); ok(maxNurse<=4,'rescue: nurse over capacity'); }
console.log('\nFAILS (rescue):', fails.length ? fails : 'none');
