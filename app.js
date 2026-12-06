// Kinderail — 한 화면 대시보드: A(일반 계단)와 B(손잡이 레일)를 같은 시드로 동시에 돌리며 안전성을 비교합니다.
import { Sim, STATES, EVENTS, runComparison, runSweep, runEventRepeats } from './sim.js';
import { SAFETY, SUPPORT_NAME, stepName } from './safety.js';
import { RAIL_SIDES } from './product.js';
import { View } from './view.js';

const $ = id => document.getElementById(id);
// 두 시뮬레이션을 나란히 돌립니다. 지도에는 하나(scen)만 보이고, 비교 카드는 둘 다 씁니다.
const sims = { A: new Sim({ scenario: 'A' }), B: new Sim({ scenario: 'B' }) };
let scen = 'A', sim = sims.A;
const view = new View($('stage'), sim);
let speed = 2, lastSpeed = 2, last = performance.now(), statsAcc = 0, cmpAcc = 1, stats = sim.stats(), hoverId = null;

// '넘어짐 재현'으로 일부러 만든 휘청임·넘어짐은 비교에서 뺍니다.
const forced = { A: { near: 0, falls: 0 }, B: { near: 0, falls: 0 } };
// 누적 예상 휘청임 기록 (차트용)
let hist = [], histDt = 2, histNext = 0;
function resetCmp() { forced.A = { near: 0, falls: 0 }; forced.B = { near: 0, falls: 0 }; hist = []; histDt = 2; histNext = 0; cmpAcc = 1; }

function setParam(k, v) {
  const wa = sims.A.world, wb = sims.B.world;
  sims.A.set(k, v); sims.B.set(k, v);
  const ra = sims.A.world !== wa, rb = sims.B.world !== wb;
  if (ra || rb) { if (!ra) sims.A.reset(); if (!rb) sims.B.reset(); resetCmp(); afterReset(); }   // 하나가 처음부터 시작하면 둘 다 같이
}
function resetAll() { sims.A.reset(); sims.B.reset(); resetCmp(); afterReset(); }
function afterReset() { view.selected = null; view.build(); renderWho(); stairInfo(); stats = sim.stats(); view.stats = stats; paintScen(); paintCompare(); }
function switchScen(v) {
  if (v === scen) return; scen = v; sim = sims[v];
  view.sim = sim; view.selected = null; view.build(); stats = sim.stats(); view.stats = stats;
  press('scenSeg', 'sc', v); renderWho(); paintScen(); paintStats();
}

/* ---------------- 슬라이더 (설정 서랍) */
const fmtSpeed = v => (v < 0.8 ? '느림' : v > 1.2 ? '빠름' : '보통') + ' · ' + (+v).toFixed(2) + '×';
const SL = {
  childCount: { get: () => sim.P.childCount, set: v => setParam('childCount', v | 0), fmt: v => v + '명' },
  teachers: { get: () => sim.P.teachers, set: v => setParam('teachers', v | 0), fmt: v => v + '명' },
  walkSpeed: { get: () => sim.P.walkSpeed, set: v => setParam('walkSpeed', +v), fmt: fmtSpeed },
  spawnRate: { get: () => sim.P.spawnRate, set: v => setParam('spawnRate', +v), fmt: v => v + '명/분' },
  stairWidth: { get: () => sim.P.stairWidth, set: v => setParam('stairWidth', +v), fmt: v => (+v).toFixed(1) + ' m', lazy: true },
  riser: { get: () => sim.P.riser, set: v => setParam('riser', +v), fmt: v => Math.round(v * 1000) / 10 + ' cm', lazy: true },
  stairCap: { get: () => sim.P.stairCap, set: v => setParam('stairCap', v | 0), fmt: v => v + '명' },
  pHandles: { get: () => sim.P.product.handles, set: v => setParam('product', { handles: v | 0 }), fmt: v => v + '개', lazy: true },
  pCall: { get: () => sim.P.product.callSpeed, set: v => setParam('product', { callSpeed: +v }), fmt: v => (+v).toFixed(1) + ' m/s' },
  pUp: { get: () => sim.P.product.speedUp, set: v => setParam('product', { speedUp: +v }), fmt: v => (+v).toFixed(2) + '×' },
  pDown: { get: () => sim.P.product.speedDown, set: v => setParam('product', { speedDown: +v }), fmt: v => (+v).toFixed(2) + '×' }
};
const paint = el => el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100) + '%');
for (const id in SL) {
  const el = $(id), d = SL[id]; el.value = d.get(); $('o_' + id).textContent = d.fmt(el.value); paint(el);
  el.addEventListener('input', () => { $('o_' + id).textContent = d.fmt(el.value); paint(el); if (!d.lazy) d.set(el.value); else if (id === 'stairWidth' || id === 'riser') stairInfo(+$('stairWidth').value, +$('riser').value); });
  el.addEventListener('change', () => { if (d.lazy) d.set(el.value); });
}
function stairInfo(w, r) {
  w = w ?? sim.P.stairWidth; r = r ?? sim.P.riser;
  const N = Math.max(10, Math.round(3 / r)), rr = 3 / N, nL = Math.max(1, Math.floor(w / 0.7 + 1e-6)), slope = Math.atan(rr / 0.28) * 180 / Math.PI;
  const lanes = nL === 1 ? '레인 1개 (상행·하행 번갈아)' : `레인 ${nL}개 (하행 ${Math.floor(nL / 2)} · 상행 ${nL - Math.floor(nL / 2)})`;
  $('stairInfo').innerHTML = `<b>${N}단</b> · 단 높이 ${(rr * 100).toFixed(1)}cm · 단 너비 28cm · 경사 <b>${slope.toFixed(1)}°</b><br>${lanes} · 층고 3.0m · 중간 참 1.2m · 손잡이 높이 700mm`;
}
stairInfo();

/* ---------------- 제품·시나리오 */
$('pSide').innerHTML = Object.entries(RAIL_SIDES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
$('pSide').value = sim.P.product.railSide;
$('pSide').addEventListener('change', e => setParam('product', { railSide: e.target.value }));
const SCN = { A: 'A · 일반 계단', B: 'B · 손잡이 레일' };
function paintScen() { const B = scen === 'B'; $('sScen').textContent = scen; $('sScen').classList.toggle('b', B); }
paintScen();

/* ---------------- 세그먼트·토글 */
function seg(id, attr, cb) { const box = $(id); box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); cb(b.dataset[attr]); }); }
const press = (id, attr, v) => $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset[attr] === String(v))));
seg('floorSeg', 'f', v => view.setFloor(v));
seg('speedSeg', 's', v => setSpeed(+v));
seg('scenSeg', 'sc', v => switchScen(v));
seg('ageSeg', 'a', v => setParam('age', v));
function setSpeed(v) {
  speed = v; if (v) lastSpeed = v; sims.A.P.simSpeed = sims.B.P.simSpeed = v || lastSpeed; press('speedSeg', 's', v);
  $('liveTag').classList.toggle('paused', !v);
}
function toggle(id, cb) { const b = $(id); b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); cb(on); }); }
toggle('tJourney', on => { view.journey = on; });
toggle('tHeat', on => { view.heatOn = on; });
toggle('tSafe', on => { view.safeOn = on; $('stage').classList.toggle('flow', !on); });
$('tStair').addEventListener('click', () => view.focusStair());
$('focusBtn').addEventListener('click', () => view.focusStair());
$('zin').addEventListener('click', () => view.zoomAt(view.cx(), view.cy(), 1.25));
$('zout').addEventListener('click', () => view.zoomAt(view.cx(), view.cy(), 0.8));
$('zfit').addEventListener('click', () => view.home());
$('reset').addEventListener('click', resetAll);

// 설정 서랍과 리포트 시트
function setDrawer(on) { $('drawer').classList.toggle('on', on); $('setBtn').setAttribute('aria-pressed', String(on)); }
$('setBtn').addEventListener('click', () => { const on = !$('drawer').classList.contains('on'); if (on && !$('frame').classList.contains('rclosed')) setPanel(false); setDrawer(on); });
$('setClose').addEventListener('click', () => setDrawer(false));
let cmpDone = false;
function openSheet(run) { $('sheet').hidden = false; if (run && !cmpDone) $('cmpRun').click(); }
$('cmpOpen').addEventListener('click', () => openSheet(true));
document.querySelectorAll('[data-report]').forEach(b => b.addEventListener('click', () => openSheet(false)));
$('sheetClose').addEventListener('click', () => { $('sheet').hidden = true; });
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) $('sheet').hidden = true; });
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') { $('sheet').hidden = true; setDrawer(false); }
  if (e.code === 'Space' && !/INPUT|SELECT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); setSpeed(speed ? 0 : lastSpeed); }
});

// 오른쪽 A·B 비교 패널: 접어 두고, 누르면 펼침
function setPanel(on) {
  $('frame').classList.toggle('rclosed', !on); $('panelBtn').setAttribute('aria-pressed', String(on));
  $('panelBtn').setAttribute('aria-label', on ? 'A·B 비교 패널 닫기' : 'A·B 비교 패널 열기');
  if (on) { drawCum(); setDrawer(false); }
  updInset();
}
$('panelBtn').addEventListener('click', () => setPanel($('frame').classList.contains('rclosed')));
$('panelTab').addEventListener('click', () => setPanel(true));

// 지도는 양쪽 카드 사이의 빈 가운데에 맞춥니다
const wide = matchMedia('(min-width:1180px)');
function updInset(snap) {
  if (wide.matches) {
    const fr = $('frame').getBoundingClientRect(), L = document.querySelector('.left').getBoundingClientRect(), R = document.querySelector('.right');
    const closed = $('frame').classList.contains('rclosed');
    view.inset = { l: L.right - fr.left + 12, r: closed ? 64 : fr.right - (R.getBoundingClientRect().left - (new DOMMatrix(getComputedStyle(R).transform).m41 || 0)) + 12, t: 70, b: 64 };
  } else view.inset = { l: 0, r: 0, t: 0, b: 0 };
  view.fit(snap);
}
window.addEventListener('resize', () => updInset());
requestAnimationFrame(() => updInset(true));

/* ---------------- 이벤트 (A와 B에 같이) */
for (const k of Object.keys(EVENTS)) $('ev_' + k).addEventListener('click', () => { sims.A.startEvent(k); sims.B.startEvent(k); paintEvents(); });
function paintEvents() { for (const k of Object.keys(EVENTS)) $('ev_' + k).setAttribute('aria-pressed', String(!!sim.ev && sim.ev.type === k)); }
function paintBanner() {
  const e = stats.ev, b = $('banner');
  if (!e) { b.classList.remove('on'); return; }
  b.classList.add('on');
  const danger = `위험 ${e.near + e.falls}건 · 계단 최대 ${e.peakOnStair}명`;
  if (e.phase === 'gather') { $('bText').innerHTML = `<b>${e.name}</b> · 모이는 중 ${e.arrived}/${e.joined}명 · ${Math.round(e.elapsed)}초 경과 · ${danger}`; $('bBar').style.width = (e.joined ? e.arrived / e.joined * 100 : 0) + '%'; }
  else { $('bText').innerHTML = `<b>${e.name}</b> · 모두 모였어요 (${Math.round(e.gatherTime)}초 걸림) · ${danger} · ${Math.max(0, Math.ceil(e.holdT))}초 뒤 자유 놀이`; $('bBar').style.width = (100 - e.holdT / e.hold * 100) + '%'; }
}
// 이벤트 건너뛰기: 아이들을 이벤트 위치로, 다친 아이는 보건실로 즉시 이동하고 결과를 바로 보여 줌.
let skipping = false;
$('bSkip').addEventListener('click', () => {
  if (skipping || (!sims.A.ev && !sims.B.ev)) return;
  skipping = true;
  const btn = $('bSkip'), type = sims.A.ev?.type || sims.B.ev?.type;
  btn.disabled = true;
  try {
    for (const s of [sims.A, sims.B]) {
      if (s.ev) s.skipEvent();
      else if (type && s.evLog.at(-1)?.type === type) s.evLog.at(-1).skipped = true;
    }
    if (anaJob) { anaJob.cancel(); anaJob = null; }
    anaQueue = [];
    paintEvents(); paintEvLog(); checkEventInsight();
  } finally {
    skipping = false;
    btn.disabled = false;
  }
});
let evLogN = -1;
function paintEvLog() {
  const n = sims.A.evLog.length + sims.B.evLog.length; if (n === evLogN) return; evLogN = n;
  const m = Math.min(sims.A.evLog.length, sims.B.evLog.length), rows = [];
  for (let i = m - 1; i >= Math.max(0, m - 3); i--) { const a = sims.A.evLog[i], b = sims.B.evLog[i], g = e => e.gatherTime == null ? '중단' : Math.round(e.gatherTime) + '초';
    rows.push(`<tr><td>${a.name}</td><td>A ${g(a)} · B ${g(b)}</td><td><button class="lnk" data-ev="${i}">분석 보기</button></td></tr>`); }
  $('evLog').innerHTML = rows.length ? `<table><tr><th>최근 이벤트</th><th>모이는 데</th><th></th></tr>${rows.join('')}</table>` : '';
}
$('evLog').addEventListener('click', e => { const b = e.target.closest('button[data-ev]'); if (b) analyzeEvent(+b.dataset.ev); });

/* ---------------- 이벤트 분석 팝업: A와 B가 같은 이벤트를 모두 마치면 화면 가운데에 인사이트와 분석을 띄움 */
const SUP = { none: '아무것도 안 잡음', wall: '벽 난간', handle: '손잡이' };
const REPS = 10;
let evShown = 0, evRep = [], anaJob = null, anaQueue = [];
function checkEventInsight() {
  const m = Math.min(sims.A.evLog.length, sims.B.evLog.length);
  if (m < evShown) { evShown = m; evRep = []; anaQueue = []; if (anaJob) { anaJob.cancel(); anaJob = null; } showAna(false); }   // 다시 시작해서 기록이 비었을 때
  if (m > evShown) {
    evShown = m;
    const i = m - 1, a = sims.A.evLog[i], b = sims.B.evLog[i];
    if (a.skipped && b.skipped) {
      evRep[i] = { A: [a], B: [b], reps: 1, quick: true };
      showAna(false); showEventInsight(i);
    } else analyzeEvent(i, true);
  }
}
// 이벤트가 끝나면: 같은 이벤트를 A·B 각각 10번 더 돌려 보고(반복 분석) 팝업을 띄움. 계산하는 동안 작게 '시뮬레이션 분석 중…'
function analyzeEvent(i, auto) {
  if (evRep[i]) return showEventInsight(i);
  if (anaJob) { if (!anaQueue.includes(i)) anaQueue.push(i); return; }
  const a = sims.A.evLog[i]; if (!a) return;
  showAna(true, 0, a.name);
  const params = JSON.parse(JSON.stringify({ ...sim.P, scenario: 'A' }));
  anaJob = runEventRepeats(params, a.type, REPS, p => showAna(true, p, a.name));
  anaJob.then(r => { anaJob = null; if (!r) return; evRep[i] = r; showAna(false); showEventInsight(i);
    const n = anaQueue.shift(); if (n != null) setTimeout(() => analyzeEvent(n), 300); });
}
// 알림 상태는 anaOn 하나로만 정함: 100%가 되거나 분석이 끝나면 바로 사라짐 (예약된 '보이기'가 늦게 실행돼도 다시 켜지지 않음)
let anaOn = false, anaHide = 0;
function showAna(on, p = 0, name = '') {
  const el = $('anaPill');
  if (on && p < 1) {
    $('anaText').textContent = `${name} 시뮬레이션 분석 중… ${Math.round(p * 100)}%`; $('anaBar').style.width = (p * 100).toFixed(0) + '%';
    if (anaOn) return; anaOn = true; clearTimeout(anaHide); el.hidden = false; requestAnimationFrame(() => { if (anaOn) el.classList.add('on'); });
  } else {
    if (!anaOn && el.hidden) return; anaOn = false; el.classList.remove('on'); clearTimeout(anaHide);
    anaHide = setTimeout(() => { if (!anaOn) el.hidden = true; }, 350);
  }
}
function showEventInsight(i) {
  const a = sims.A.evLog[i], b = sims.B.evLog[i]; if (!a || !b) return;
  const risk = e => e.near + e.falls, ra = risk(a), rb = risk(b), quick = !!(a.skipped && b.skipped), f1 = v => v == null ? '—' : v.toFixed(0), sec = v => v == null ? '중단' : Math.round(v) + '초';
  const pctLess = ra ? Math.round((1 - rb / ra) * 100) : 0, dG = a.gatherTime != null && b.gatherTime != null ? b.gatherTime - a.gatherTime : null;
  // 인사이트 문장
  const ins = [];
  if (a.skipped || b.skipped) ins.push('<b>건너뛰기를 눌러 아이들을 목적지로 즉시 이동했어요.</b> 다친 아이는 보건실로 보냈으며, 반복 분석 없이 이번 이벤트 기록만 표시합니다.');
  if (!ra && !rb) ins.push(quick ? '<b>건너뛰기 전까지 위험한 순간은 기록되지 않았어요.</b>' : '<b>두 계단 모두 위험한 순간 없이</b> 모였어요. 아이 수를 늘리거나 다른 이벤트로 다시 보면 차이가 드러나요.');
  else if (quick) ins.push(`이번 이벤트 기록: A 위험한 순간 ${ra}건, B ${rb}건 (휘청임 + 넘어짐).`);
  else if (rb < ra) ins.push(`<b>손잡이 레일(B)에서 위험한 순간이 ${ra}건 → ${rb}건으로 ${pctLess}% 줄었어요.</b>${a.falls > b.falls ? ` 넘어짐은 ${a.falls}회 → ${b.falls}회예요.` : ''}`);
  else if (rb > ra) ins.push(`<b>이번에는 B에서 위험한 순간이 더 많았어요 (A ${ra}건, B ${rb}건).</b> 한 번의 이벤트는 우연이 커서, 여러 번 반복해 보는 게 좋아요.`);
  else ins.push(`<b>A와 B 모두 위험한 순간이 ${ra}건</b>으로 같았어요.`);
  if (dG != null) ins.push(Math.abs(dG) < 3 ? `모이는 시간은 거의 같아요 (A ${sec(a.gatherTime)}, B ${sec(b.gatherTime)}). 안전해진 만큼 시간이 더 들지 않았어요.`
    : dG > 0 ? `대신 B는 모이는 데 <b>${Math.round(dG)}초 더</b> 걸렸어요. 손잡이를 잡고 호출하는 시간만큼이에요.` : `B가 모이는 데 <b>${Math.round(-dG)}초 덜</b> 걸렸어요. 손잡이를 밀며 더 빨리 올라가서예요.`);
  else if (a.arrived !== b.arrived) ins.push(`이벤트가 끝나기 전까지 모인 인원은 A <b>${a.arrived}명</b>, B <b>${b.arrived}명</b>이에요.${b.arrived < a.arrived ? ' B는 손잡이를 기다리느라 계단을 건너는 데 시간이 더 들었어요.' : ''}`);
  if (Math.abs(a.peakQueue - b.peakQueue) >= 3) ins.push(b.peakQueue > a.peakQueue ? `계단 앞 대기 줄은 B가 더 길었어요 (최대 A ${a.peakQueue}명, B ${b.peakQueue}명). 손잡이 수가 모자라면 줄이 길어져요. 설정에서 레일당 손잡이 수를 늘려 보세요.` : `계단 앞 대기 줄은 B가 더 짧았어요 (최대 A ${a.peakQueue}명, B ${b.peakQueue}명).`);
  const all = [...a.moments.map(x => ({ ...x, sc: 'A' })), ...b.moments.map(x => ({ ...x, sc: 'B' }))];
  if (all.length) {
    const gather = all.filter(x => x.phase === 'gather').length, crowd = all.filter(x => x.crowd || x.onStair >= 6).length, down = all.filter(x => x.dir === 'down').length;
    ins.push(`위험한 순간 ${all.length}건 중 <b>${gather}건이 모이는 중</b>에 일어났고, ${crowd}건은 앞사람과 너무 가깝거나 계단 위에 6명 이상 있을 때, ${down}건은 내려가는 중이었어요.`);
    const am = a.moments; if (am.length) { const none = am.filter(x => x.sup === 'none').length, wall = am.filter(x => x.sup === 'wall').length;
      ins.push(`A에서 휘청인 아이 ${am.length}명 중 <b>${none}명은 아무것도 잡지 않았고</b> ${wall}명은 벽 난간을 잡느라 몸이 틀어져 있었어요.`); }
    const cnt = {}; for (const x of all) if (x.step) cnt[x.step] = (cnt[x.step] || 0) + 1; const top = Object.entries(cnt).sort((p, q) => q[1] - p[1])[0];
    if (top && top[1] > 1) ins.push(`가장 많이 휘청인 곳은 <b>${top[0]}</b>이에요 (${top[1]}건).`);
  }
  if (a.stopT > 0.5 || b.stopT > 0.5) ins.push(`넘어짐 때문에 계단이 멈춘 시간: A <b>${Math.round(a.stopT)}초</b>, B <b>${Math.round(b.stopT)}초</b>. 그동안 계단 위 아이들이 모두 서서 기다렸어요.`);
  // 비교표
  const row = (l, va, vb, better) => { const w = better == null || va === vb ? '' : (better === 'low' ? (vb < va ? 'b' : 'a') : (vb > va ? 'b' : 'a'));
    return `<tr><td>${l}</td><td class="${w === 'a' ? 'win' : ''}">${typeof va === 'number' ? f1(va) : va}</td><td class="${w === 'b' ? 'win' : ''}">${typeof vb === 'number' ? f1(vb) : vb}</td></tr>`; };
  const tbl = `<table class="eit"><tr><th></th><th><i class="sw a"></i>A 일반 계단</th><th><i class="sw b"></i>B 손잡이 레일</th></tr>
    ${row('위험한 순간 (휘청임 + 넘어짐)', ra, rb, 'low')}${row('넘어짐', a.falls, b.falls, 'low')}${row('계단이 멈춘 시간 (초)', a.stopT, b.stopT, 'low')}
    ${row('모이는 데 걸린 시간', sec(a.gatherTime), sec(b.gatherTime))}${row('모인 인원', `${a.arrived}/${a.joined}명`, `${b.arrived}/${b.joined}명`)}
    ${row('계단 위 최대 인원', a.peakOnStair, b.peakOnStair)}${row('최대 대기 줄 (명)', a.peakQueue, b.peakQueue, 'low')}${row('계단이 붐빈 시간 (6명 이상, 초)', a.crowdT, b.crowdT, 'low')}
    ${row('아무것도 안 잡고 계단에 있던 시간 (명·초)', a.unsupT, b.unsupT, 'low')}</table>`;
  // 위험했던 순간 타임라인 (이벤트 시작부터, 점 = 휘청임, 빨간 점 = 넘어짐)
  const D = Math.max(a.dur, b.dur, 1), line = (e, k) => `<div class="eitl"><span>${k}</span><div>${e.gatherTime != null ? `<em style="left:${e.gatherTime / D * 100}%" title="모두 모임"></em>` : ''}${e.moments.map(x =>
    `<i class="${x.fall ? 'f' : ''}" style="left:${x.t / D * 100}%" title="${Math.round(x.t)}초 · ${x.name} ${x.kind} · ${x.step} · ${x.dir === 'down' ? '내려가는 중' : '올라가는 중'} · ${SUP[x.sup] || ''}${x.crowd ? ' · 앞사람과 가까움' : ''}"></i>`).join('')}</div></div>`;
  const list = all.sort((p, q) => p.t - q.t).slice(0, 6).map(x => `<li><b>${Math.round(x.t)}초 · ${x.sc}</b> ${x.name} ${x.kind} — ${x.step}, ${x.dir === 'down' ? '내려가는 중' : '올라가는 중'}, ${SUP[x.sup] || ''}${x.crowd ? ', 앞사람과 가까움' : ''}${x.pass ? ', 반대 방향 아이와 스침' : ''} (계단 위 ${x.onStair}명)</li>`).join('');
  // ── 첫 화면: 반복 분석 또는 건너뛴 실제 이벤트의 결과 ──
  const R = evRep[i], RA = R.A, RB = R.B, reps = R.reps || REPS, sum = (L, f) => L.reduce((t, e) => t + f(e), 0), avg = (L, f) => { const v = L.map(f).filter(x => x != null); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
  const tA = sum(RA, risk), tB = sum(RB, risk), fA = sum(RA, e => e.falls), fB = sum(RB, e => e.falls), gA = avg(RA, e => e.gatherTime), gB = avg(RB, e => e.gatherTime);
  const cut = tA ? Math.round((1 - tB / tA) * 100) : 0;
  const verdict = quick ? ['same', `이번 이벤트에서 위험한 순간 A ${tA}번 · B ${tB}번`]
    : !tA && !tB ? ['same', `${reps}번 반복해도 두 계단 모두 위험한 순간이 없었어요`]
    : tB < tA ? ['good', `손잡이 레일이 위험한 순간을 ${cut}% 줄여요`] : tB > tA ? ['bad', '손잡이 레일에서 위험한 순간이 더 많았어요'] : ['same', 'A와 B의 위험한 순간이 같았어요'];
  const col = (t, o) => t === o ? 'same' : t < o ? 'good' : 'bad', mx = Math.max(tA, tB, 1);
  const big = (k, nm, t, f, o) => `<div class="eis ${col(t, o)}"><div class="eisk"><i class="sw ${k.toLowerCase()}"></i>${k} · ${nm}</div><div class="eisn">${t}<small>번</small></div>
    <div class="eisb"><span style="width:${t / mx * 100}%"></span></div><div class="eisf">넘어짐 ${f}번</div></div>`;
  const gLine = gA != null && gB != null ? `모이는 데 평균 A ${Math.round(gA)}초 · B ${Math.round(gB)}초` : '';
  // 자세한 분석: 10번 반복 표 + 이번 이벤트(화면에서 본 것) 분석
  const rrow = (l, va, vb, unit = '', low = true) => { const w = va == null || vb == null || Math.abs(va - vb) < 1e-9 ? '' : (low ? (vb < va ? 'b' : 'a') : (vb > va ? 'b' : 'a')), v = x => x == null ? '—' : (Math.round(x * 10) / 10) + unit;
    return `<tr><td>${l}</td><td class="${w === 'a' ? 'win' : ''}">${v(va)}</td><td class="${w === 'b' ? 'win' : ''}">${v(vb)}</td></tr>`; };
  const anyRisk = L => L.filter(e => risk(e) > 0).length;
  const rtbl = `<table class="eit"><tr><th>${quick ? '이번 이벤트' : `${reps}번 반복 (한 번 평균)`}</th><th><i class="sw a"></i>A 일반 계단</th><th><i class="sw b"></i>B 손잡이 레일</th></tr>
    ${rrow('위험한 순간이 있었던 횟수', anyRisk(RA), anyRisk(RB), quick ? '회' : `/${reps}번`)}${rrow('위험한 순간 (휘청임 + 넘어짐)', tA / reps, tB / reps, '번')}${rrow('넘어짐', fA / reps, fB / reps, '번')}
    ${rrow('계단이 멈춘 시간', avg(RA, e => e.stopT), avg(RB, e => e.stopT), '초')}${rrow('모이는 데 걸린 시간', gA, gB, '초')}${rrow('계단 위 최대 인원', avg(RA, e => e.peakOnStair), avg(RB, e => e.peakOnStair), '명', null)}
    ${rrow('계단 앞 최대 대기 줄', avg(RA, e => e.peakQueue), avg(RB, e => e.peakQueue), '명')}${rrow('계단이 붐빈 시간 (6명 이상)', avg(RA, e => e.crowdT), avg(RB, e => e.crowdT), '초')}
    ${rrow('아무것도 안 잡고 계단에 있던 시간', avg(RA, e => e.unsupT), avg(RB, e => e.unsupT), '명·초')}</table>`;
  const rmom = [...RA.flatMap(e => e.moments.map(x => ({ ...x, sc: 'A' }))), ...RB.flatMap(e => e.moments.map(x => ({ ...x, sc: 'B' })))];
  const rins = [];
  if (rmom.length) { const g = rmom.filter(x => x.phase === 'gather').length, cr = rmom.filter(x => x.crowd || x.onStair >= 6).length, dn = rmom.filter(x => x.dir === 'down').length, ma = rmom.filter(x => x.sc === 'A'), none = ma.filter(x => x.sup === 'none').length;
    rins.push(`${quick ? '이번 이벤트에서' : `${reps}번 동안`} 위험한 순간 ${rmom.length}번 중 <b>${Math.round(g / rmom.length * 100)}%가 모이는 중</b>에, ${Math.round(cr / rmom.length * 100)}%가 앞사람과 너무 가깝거나 계단 위에 6명 이상일 때, ${Math.round(dn / rmom.length * 100)}%가 내려가는 중에 일어났어요.`);
    if (ma.length) rins.push(`A에서 휘청인 아이의 <b>${Math.round(none / ma.length * 100)}%는 아무것도 잡지 않고</b> 있었어요. 나머지는 벽 난간을 잡느라 몸이 틀어져 있었어요.`);
    const cnt = {}; for (const x of rmom) if (x.step) cnt[x.step] = (cnt[x.step] || 0) + 1; const top = Object.entries(cnt).sort((p, q) => q[1] - p[1])[0]; if (top && top[1] > 1) rins.push(`가장 많이 휘청인 곳은 <b>${top[0]}</b>이에요 (${top[1]}번).`); }
  if (gA != null && gB != null) rins.push(Math.abs(gB - gA) < 3 ? '모이는 시간은 A와 B가 거의 같아요. 안전해진 만큼 시간이 더 들지 않아요.' : gB > gA ? `대신 B는 모이는 데 평균 <b>${Math.round(gB - gA)}초 더</b> 걸려요. 손잡이를 기다리고 펴는 시간만큼이에요.` : `B가 모이는 데 평균 <b>${Math.round(gA - gB)}초 덜</b> 걸려요.`);
  $('eiTitle').textContent = `${a.name} · 이벤트 분석`;
  $('eiText').innerHTML = `<div class="eisimple">
    <div class="eiv ${verdict[0]}">${verdict[1]}</div><p class="eivs">${quick ? '건너뛰기로 아이들을 목적지에 이동시킨 이번 이벤트 결과' : `${a.name} 이벤트를 A와 B에서 ${reps}번씩 반복했을 때 위험한 순간 (휘청임 + 넘어짐)`}</p>
    <div class="eiss">${big('A', '일반 계단', tA, fA, tB)}${big('B', '손잡이 레일', tB, fB, tA)}</div>${gLine ? `<p class="eivs">${gLine}</p>` : ''}</div>
    <button class="btn eimorebtn" id="eiMore" aria-expanded="false">자세한 분석 보기 <svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
    <div class="eidetail" id="eiDetail"><div>
    <h4>${quick ? '이번 이벤트 결과' : `${reps}번 반복 분석`}</h4><ul class="eiins">${rins.map(x => `<li>${x}</li>`).join('') || `<li>${quick ? '이번 이벤트에서' : '반복하는 동안'} 위험한 순간이 없었어요.</li>`}</ul>${rtbl}
    <h4>이번 이벤트 (화면에서 본 것)</h4><ul class="eiins">${ins.map(x => `<li>${x}</li>`).join('')}</ul>
    <h4>위험했던 순간</h4>${line(a, 'A')}${line(b, 'B')}<div class="eilg"><span><i></i>휘청임</span><span><i class="f"></i>넘어짐</span><span><em></em>모두 모임</span><span>0초 → ${Math.round(D)}초</span></div>
    ${list ? `<ul class="eimo">${list}</ul>` : '<p class="note">이번 이벤트에서는 기록된 위험한 순간이 없어요.</p>'}
    <h4>이번 이벤트 전체 수치</h4>${tbl}</div></div>`;
  $('eiMore').addEventListener('click', e => { const d = $('eiDetail'), on = !d.classList.contains('on'); d.classList.toggle('on', on); e.currentTarget.setAttribute('aria-expanded', on);
    e.currentTarget.firstChild.textContent = on ? '자세한 분석 접기 ' : '자세한 분석 보기 '; if (on) setTimeout(() => $('eventInsight').scrollTo({ top: $('eiMore').offsetTop - 12, behavior: 'smooth' }), 60); });
  openInsight();
}
// 팝업은 갑자기 뜨지 않게: 배경이 먼저 흐려지고, 카드가 살짝 떠오르며 나타남 (닫을 때도 서서히)
let eiTimer = 0;
function openInsight() {
  const el = $('eventInsight'), bk = $('eiBack'); clearTimeout(eiTimer);
  el.hidden = false; bk.hidden = false; el.scrollTop = 0; void el.offsetWidth;
  bk.classList.add('on'); el.classList.add('on'); $('eiClose').focus({ preventScroll: true });
}
function closeInsight() {
  const el = $('eventInsight'), bk = $('eiBack'); if (el.hidden) return;
  el.classList.remove('on'); bk.classList.remove('on'); clearTimeout(eiTimer);
  eiTimer = setTimeout(() => { el.hidden = true; bk.hidden = true; }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420);
}
$('eiClose').addEventListener('click', closeInsight);
$('eiBack').addEventListener('click', closeInsight);
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('eventInsight').hidden) closeInsight(); });

/* ---------------- 선택·툴팁·카메라 조작 */
const cv = view.cv; let drag = null;
const mpos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (_) {} drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false }; });
cv.addEventListener('pointermove', e => {
  if (drag) { if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) { drag.moved = true; cv.classList.add('drag'); } if (drag.moved) { view.dragBy(e.clientX - drag.lx, e.clientY - drag.ly); drag.lx = e.clientX; drag.ly = e.clientY; } return; }
  if (e.pointerType === 'mouse') { const [mx, my] = mpos(e); hoverId = view.pick(mx, my); const onStair = !hoverId && view.pickStair(mx, my); cv.style.cursor = onStair ? 'pointer' : ''; cv.title = onStair ? '계단 · 눌러서 디자인 원리 보기' : ''; view.hover = hoverId; }
});
// 계단(단·레일·손잡이, A·B 모두)을 누르면 '디자인 원리' 페이지로: 누른 자리를 중심으로 확대되며 넘어감
let leaving = false;
function goDesign(x, y) {
  if (leaving) return; leaving = true;
  const url = './design.html', root = document.documentElement;
  try { sessionStorage.setItem('kfFrom', JSON.stringify({ x: x / innerWidth, y: y / innerHeight, t: Date.now() })); } catch (_) {}
  root.style.setProperty('--kf-ox', x + 'px'); root.style.setProperty('--kf-oy', y + 'px');
  // 문서 간 View Transition을 지원하면 브라우저가 겹쳐 주고, 아니면 직접 확대·흐리게 한 뒤 넘어감
  const vt = location.protocol !== 'file:' && 'onpagereveal' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (vt) { location.href = url; return; }
  root.classList.add('kf-leave'); setTimeout(() => { location.href = url; }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320);
}
addEventListener('pageshow', e => { if (e.persisted) { leaving = false; document.documentElement.classList.remove('kf-leave'); } });
cv.addEventListener('pointerup', e => { cv.classList.remove('drag'); if (drag && !drag.moved) { const [mx, my] = mpos(e); const id = view.pick(mx, my); if (!id && view.pickStair(mx, my)) { drag = null; goDesign(e.clientX, e.clientY); return; } view.selected = id === view.selected ? null : id; renderWho(); } drag = null; });
cv.addEventListener('pointerleave', () => { hoverId = null; view.hover = null; });
cv.addEventListener('wheel', e => { e.preventDefault(); const [mx, my] = mpos(e); view.zoomAt(mx, my, e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });

/* ---------------- 지금 보고 있는 계단 (왼쪽 카드) */
const fmtT = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function paintStats() {
  const f = stats.safety;
  $('lOn').textContent = f.onKids; $('lTw').textContent = f.twisted; $('lNurse').textContent = `${f.nurseNow}/4`;
  paintIncident(f);
  $('cClock').textContent = speed ? fmtT(sims.A.time) : fmtT(sims.A.time) + ' · 일시정지';
  $('cKids').textContent = stats.total + '명'; $('cTeach').textContent = stats.teachers + '명';
  if (replay) paintReplay();
  paintBanner(); paintEvents(); paintEvLog();
  checkEventInsight();
}

// 계단 정지 알림: 누가 넘어졌고 선생님이 어디쯤 오고 있는지
const PH = { wait: '선생님을 기다리는 중', come: '오는 중', lift: '아이를 일으키는 중', escort: '아이와 2층 보건실로 가는 중' };
function paintIncident(f) {
  const r = f.rescues.filter(q => PH[q.ph]), el = $('inc');
  if (!r.length || !f.frozen) { el.hidden = true; return; }
  el.hidden = false;
  const q = r[0], who = q.teacher && q.ph !== 'wait' ? `${q.teacher} ${PH[q.ph]}` : PH[q.ph];
  const h = `<b>계단 정지</b> <span>${ga(q.kid)} 넘어졌어요 · ${who} · ${Math.round(q.t)}초${r.length > 1 ? ` · 외 ${r.length - 1}명` : ''}</span>`;
  if ($('incText').innerHTML !== h) $('incText').innerHTML = h;
}

/* ---------------- A vs B 안전성 비교 (오른쪽 카드) */
function cmpData() {
  const o = {};
  for (const k of ['A', 'B']) {
    const s = sims[k], sf = s.safe, su = s.summary(), dTot = sf.dist.none + sf.dist.wall + sf.dist.handle;
    const near = Math.max(0, sf.near - forced[k].near), falls = Math.max(0, sf.falls - forced[k].falls);
    o[k] = { s, su, near, falls, trips: sf.trips, exp: sf.expTotal, expPer100: su.safety.expPer100, per100: sf.trips ? (near + falls) / sf.trips * 100 : null,
      handleShare: dTot ? sf.dist.handle / dTot : null, fallBlock: sf.fallBlock };
  }
  return o;
}
// 두 막대: A(보라)와 B(노랑). 값과 글자 A/B를 늘 함께 보여서 색만으로 구분하지 않아요.
const nf = (v, d = 1) => v == null ? '—' : v.toFixed(d);
function pair(label, a, b, o = {}) {
  const fmt = o.fmt || (v => nf(v)), max = o.max ?? Math.max(a || 0, b || 0, 1e-9);
  const w = v => v == null ? 0 : Math.max(v > 0 ? 2 : 0, Math.min(100, v / max * 100));
  let dl = '';
  if (a != null && b != null) {
    const hi = o.better === 'high', diff = b - a;
    if (o.pp) { const p = Math.round(diff * 100); dl = p === 0 ? '<em>차이 없음</em>' : `<em class="${(p < 0) !== hi ? 'good' : 'bad'}">B ${p < 0 ? '▼' : '▲'} ${Math.abs(p)}%p</em>`; }
    else if (a > 0) { const r = Math.round(diff / a * 100); dl = r === 0 ? '<em>차이 없음</em>' : `<em class="${(r < 0) !== hi ? 'good' : 'bad'}">B ${r < 0 ? '▼' : '▲'} ${Math.abs(r)}%</em>`; }
  }
  return `<div class="pr"><div class="prh"><span>${label}</span>${dl}</div>` +
    `<div class="br a"><span>A</span><div class="t"><i style="width:${w(a)}%"></i></div><b>${fmt(a)}</b></div>` +
    `<div class="br b"><span>B</span><div class="t"><i style="width:${w(b)}%"></i></div><b>${fmt(b)}</b></div></div>`;
}
const pc = v => v == null ? '—' : Math.round(v * 100) + '%';
const setHTML = (id, h) => { const el = $(id); if (el.innerHTML !== h) el.innerHTML = h; };
function dots(n, f) { const cap = 40, show = Math.min(cap, n + f), ff = Math.min(f, show); let h = ''; for (let i = 0; i < show; i++) h += `<i class="${i < ff ? 'f' : 'n'}"></i>`; if (n + f > cap) h += `<small>+${n + f - cap}</small>`; return h || '<small>아직 없음</small>'; }

let C = null;
function paintCompare() {
  C = cmpData(); const A = C.A, B = C.B, n = Math.min(A.trips, B.trips);
  // 1. 휘청일 위험
  if (n >= 1 && A.expPer100 > 0 && B.expPer100 != null) {
    const red = 1 - B.expPer100 / A.expPer100;
    $('hBig').textContent = Math.abs(Math.round(red * 100)) + '%';
    $('hBigSub').textContent = (red >= 0 ? 'B에서 줄어듦' : 'B에서 늘어남') + (n < 10 ? ' · 초기값' : '');
    $('hVal').style.strokeDasharray = `${Math.min(1, Math.abs(red)) * 2 * Math.PI * 50} 400`; $('hVal').parentNode.parentNode.classList.toggle('up', red < 0);
  } else { $('hBig').textContent = '—'; $('hBigSub').textContent = ''; $('hVal').style.strokeDasharray = '0 400'; }
  setHTML('hBars', pair('예상 휘청임 · 100회당', A.expPer100, B.expPer100) + pair('실제 휘청임·넘어짐 · 100회당', A.per100, B.per100));
  // 왼쪽: B가 A보다 얼마나 안전한지 (예상 휘청임 + 예상 넘어짐, 100회 이동당)
  const fa = A.su.safety.expFallPer100, fb = B.su.safety.expFallPer100;
  if (n >= 1 && A.expPer100 > 0 && B.expPer100 > 0) {
    const x = A.expPer100 / B.expPer100;
    $('sX').textContent = x >= 10 ? '10배+' : x.toFixed(1) + '배'; $('sXu').textContent = x >= 1 ? '더 안전' : '덜 안전'; $('sXu').style.color = x >= 1 ? '' : 'var(--red)';
    setHTML('sRed', `위험 <b>${x >= 1 ? '−' : '+'}${Math.abs(Math.round((1 - 1 / x) * 100))}%</b> · 넘어짐 ${fa.toFixed(2)} → <b>${fb.toFixed(2)}</b>${n < 10 ? ' · 초기값' : ''}`);
    const grp = (title, a, b, d) => { const m = Math.max(a, b, 1e-9), h = v => Math.max(2, v / m * 64).toFixed(1);
      return `<div class="vg"><h4>${title}</h4><div class="vplot"><div class="vcol a"><b>${a.toFixed(d)}</b><i style="height:${h(a)}px"></i></div><div class="vcol b"><b>${b.toFixed(d)}</b><i style="height:${h(b)}px"></i></div></div><div class="vlab"><span>A</span><span>B</span></div></div>`; };
    setHTML('sStk', `<div class="vb2">${grp('휘청임', A.expPer100, B.expPer100, 1)}${grp('넘어짐', fa, fb, 2)}</div>`);
  } else { $('sX').textContent = '—'; setHTML('sRed', ''); setHTML('sStk', ''); }
  // 오른쪽 링: 지도에 보이는 계단의 휘청일 확률 (계단 1회 이동당, 0~10% 눈금)
  const me = C[scen], ot = C[scen === 'A' ? 'B' : 'A'];
  $('rPct').textContent = me.trips >= 1 && me.expPer100 != null ? me.expPer100.toFixed(1) + '%' : '—';
  setHTML('rOther', ot.trips >= 1 && ot.expPer100 != null ? `<i class="sw ${scen === 'A' ? 'b' : 'a'}"></i>${scen === 'A' ? 'B' : 'A'} ${ot.expPer100.toFixed(1)}%` : '');
  // 2. 실제로 일어난 일
  $('dSub').textContent = `이동 A ${A.trips} · B ${B.trips}`;
  setHTML('dA', dots(A.near, A.falls)); setHTML('dB', dots(B.near, B.falls));
  $('dAn').textContent = `넘어짐 ${A.falls}`; $('dBn').textContent = `넘어짐 ${B.falls}`;
  setHTML('dBlock', pair('계단 멈춘 시간', A.fallBlock, B.fallBlock, { fmt: v => Math.round(v) + '초' }));
  setHTML('dNurse', pair('보건실', A.su.safety.nurseVisits, B.su.safety.nurseVisits, { fmt: v => v + '명' }) +
    pair('선생님 도착 (평균)', A.su.safety.respAvg, B.su.safety.respAvg, { fmt: v => v == null ? '—' : v.toFixed(1) + '초' }));
  // 3. 가장 위험한 단 (A 기준 상위 3개, 같은 단을 B에서)
  const top = A.s.riskySteps(3), bs = B.s.safe;
  setHTML('stepBars', top.length ? top.map(o => { const b = bs.riskN[o.k] >= 3 ? bs.riskSum[o.k] / bs.riskN[o.k] * 100 : null; return pair(stepName(A.s.world.stair, o.k), o.per100, b, { fmt: v => nf(v, 2), max: Math.max(top[0].per100, b || 0) }); }).join('') : '<p class="note">—</p>');
  // 4. 안전의 대가: 시간
  const ok3 = n >= 3, g = v => ok3 ? v : null;   // 이동이 너무 적으면 시간 비교는 아직 숨김
  setHTML('tBars', pair('계단 이동 (초)', g(A.su.avgStairTime), g(B.su.avgStairTime)) + pair('대기 (초)', g(A.su.avgWait), g(B.su.avgWait)) +
    pair('통과 (명/시간)', g(A.su.throughputHour), g(B.su.throughputHour), { fmt: v => v == null ? '—' : Math.round(v), better: 'high' }));
  $('repSub').textContent = fmtT(sims.A.time);
  drawCum();
}
function sampleHist() {
  if (sims.A.time < histNext) return; histNext = sims.A.time + histDt;
  hist.push({ t: sims.A.time, a: sims.A.safe.expTotal, b: sims.B.safe.expTotal });
  if (hist.length > 240) { hist = hist.filter((_, i) => i % 2 === 0 || i === hist.length - 1); histDt *= 2; }
}
let cumGeo = null;
function drawCum() {
  const svg = $('cum'), W = svg.clientWidth || 300, H = 120, m = { l: 26, r: 40, t: 8, b: 20 };
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  if (hist.length < 2) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="12" fill="var(--mute)">기록 모으는 중…</text>`; cumGeo = null; return; }
  const t1 = hist[hist.length - 1].t, ym = Math.max(0.5, ...hist.map(p => Math.max(p.a, p.b))) * 1.1;
  const X = t => m.l + t / t1 * (W - m.l - m.r), Y = v => m.t + (1 - v / ym) * (H - m.t - m.b);
  let g = '';
  for (let i = 0; i <= 2; i++) { const v = ym * i / 2, y = Y(v); g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${m.l - 5}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="var(--mute)">${v < 10 ? v.toFixed(1) : Math.round(v)}</text>`; }
  g += `<text x="${m.l}" y="${H - 4}" font-size="10.5" fill="var(--mute)">0:00</text><text x="${W - m.r}" y="${H - 4}" text-anchor="end" font-size="10.5" fill="var(--mute)">${fmtT(t1)}</text>`;
  const path = k => hist.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)},${Y(p[k]).toFixed(1)}`).join('');
  const la = hist[hist.length - 1];
  g += `<path d="${path('a')}" fill="none" stroke="var(--cA)" stroke-width="2" stroke-linejoin="round"/><path d="${path('b')}" fill="none" stroke="var(--cB)" stroke-width="2" stroke-linejoin="round"/>`;
  // 끝점 이름표 (겹치지 않게 벌림)
  let ya = Y(la.a), yb = Y(la.b); if (Math.abs(ya - yb) < 13) { const mid = (ya + yb) / 2, s = ya <= yb ? -1 : 1; ya = mid + s * 6.5; yb = mid - s * 6.5; }
  g += `<circle cx="${X(la.t)}" cy="${Y(la.a)}" r="3.5" fill="var(--cA)"/><circle cx="${X(la.t)}" cy="${Y(la.b)}" r="3.5" fill="var(--cB)"/>`;
  g += `<text x="${X(la.t) + 7}" y="${ya + 4}" font-size="11.5" font-weight="700" fill="var(--ink)">A ${la.a.toFixed(1)}</text><text x="${X(la.t) + 7}" y="${yb + 4}" font-size="11.5" font-weight="700" fill="var(--ink)">B ${la.b.toFixed(1)}</text>`;
  g += `<g id="cumX" style="display:none"><line y1="${m.t}" y2="${H - m.b}" stroke="var(--mute)" stroke-dasharray="3 3"/><circle r="4" fill="var(--cA)" stroke="var(--solid)" stroke-width="2"/><circle r="4" fill="var(--cB)" stroke="var(--solid)" stroke-width="2"/></g>`;
  g += `<rect x="${m.l}" y="0" width="${W - m.l - m.r}" height="${H}" fill="transparent"/>`;
  svg.innerHTML = g; cumGeo = { X, Y, W, pts: hist.slice() };
  if (cumHover != null) cumMove(cumHover);
}
let cumHover = null;
function cumMove(clientX) {
  cumHover = clientX; if (!cumGeo) return;
  const svg = $('cum'), r = svg.getBoundingClientRect(), k = r.width / cumGeo.W, x = (clientX - r.left) / k;
  let best = cumGeo.pts[0]; for (const p of cumGeo.pts) if (Math.abs(cumGeo.X(p.t) - x) < Math.abs(cumGeo.X(best.t) - x)) best = p;
  const gx = svg.querySelector('#cumX'); if (!gx) return; gx.style.display = '';
  const px = cumGeo.X(best.t), [ln, ca, cb] = gx.children;
  ln.setAttribute('x1', px); ln.setAttribute('x2', px); ca.setAttribute('cx', px); ca.setAttribute('cy', cumGeo.Y(best.a)); cb.setAttribute('cx', px); cb.setAttribute('cy', cumGeo.Y(best.b));
  const tip = $('cumTip'); tip.innerHTML = `<b>${fmtT(best.t)}</b><br>A 일반 계단 ${best.a.toFixed(1)}회<br>B 손잡이 레일 ${best.b.toFixed(1)}회`;
  tip.style.left = px * k + 'px'; tip.style.top = cumGeo.Y(Math.max(best.a, best.b)) * k + 'px'; tip.classList.add('on');
}
$('cum').addEventListener('pointermove', e => cumMove(e.clientX));
$('cum').addEventListener('pointerleave', () => { cumHover = null; $('cumTip').classList.remove('on'); const gx = $('cum').querySelector('#cumX'); if (gx) gx.style.display = 'none'; });

/* ---------------- 넘어짐 재현 */
const ga = n => { const c = n.charCodeAt(n.length - 1) - 0xac00; return n + (c >= 0 && c % 28 ? '이가' : '가'); };
let replay = null;
function doReplay() {
  const sf = sim.safe, n0 = sf.near, f0 = sf.falls;
  const a = sim.forceStumble();
  if (!a) { showToast('계단 위에 아이가 없어요. 아이가 계단에 오르면 다시 눌러 주세요.', false); return; }
  forced[scen].near += sf.near - n0; forced[scen].falls += sf.falls - f0;
  view.focusStair(); view.selected = a.id; renderWho();
  replay = { id: a.id, t: 0, prev: speed, sup: a.sup }; setSpeed(0.5);
  paintReplay();
}
function paintReplay() {
  if (!replay) return; const a = sim.agents.find(b => b.id === replay.id); if (!a) { replay = null; return; }
  const blocked = sim.onStair.filter(b => b.stopped).length, other = scen === 'B' ? 'A · 일반 계단' : 'B · 손잡이 레일';
  const msg = replay.sup === 'handle'
    ? `<b>${ga(a.name)}</b> 휘청였지만 <span class="good">앞의 손잡이를 짚고 바로 버텼어요.</span> 몸이 이동 방향을 보고 있어서 손이 바로 앞에 있어요.`
    : `<b>${ga(a.name)}</b> 휘청였어요. ${SUPPORT_NAME[replay.sup]} 상태라 <span class="bad">버티지 못하고 넘어졌어요.</span> 계단이 멈추고` + (blocked ? ` <b>${blocked}명</b>이 그 자리에서` : '') + ` 선생님을 기다려요. 선생님이 아이를 2층 보건실로 데려가요.`;
  showToast(msg, true, `${other}에서 같은 장면 보기`);
}
function showToast(html, other, otherLabel) { $('sText').innerHTML = html; $('sOther').style.display = other ? '' : 'none'; if (otherLabel) $('sOther').textContent = otherLabel; $('sToast').classList.add('on'); }
function hideToast() { $('sToast').classList.remove('on'); }
let pendingReplay = false;
$('replay').addEventListener('click', doReplay);
$('sClose').addEventListener('click', () => { hideToast(); if (replay) { setSpeed(replay.prev || lastSpeed); replay = null; } });
$('sOther').addEventListener('click', () => { const sc = scen === 'B' ? 'A' : 'B'; if (replay) setSpeed(replay.prev || lastSpeed); replay = null; hideToast(); switchScen(sc); pendingReplay = true; showToast('아이가 계단 가운데에 올 때까지 잠시 기다리는 중…', false); });
function replayTick(dt) {
  if (pendingReplay && sim.onStair.some(a => a.kind === 'kid' && !a.wob && !a.fall && a.s > 0.8 && a.s < sim.world.stair.run - 0.8)) { pendingReplay = false; doReplay(); }
  if (replay) { replay.t += dt; if (replay.t > 7 && replay.prev != null) { setSpeed(replay.prev || lastSpeed); replay.prev = null; } }
}

/* ---------------- 처음 안내 (문제 → 디자인 → 비교) */
const GUIDE = [
  { t: '문제: 어른 높이 난간은 아이 몸을 틀게 해요', p: '벽 난간(850mm)을 잡으려면 아이는 <b>몸을 옆으로 틀어야</b> 해요. 그러면 시선, 몸 방향, 이동 방향이 어긋나요(<b>빨간 화살표</b>). 키가 작아 난간에 손이 닿지 않는 아이는 발 두 개로만 버텨요.', b: '다음: 디자인', go: () => switchScen('A') },
  { t: '디자인: 앞에 있는 손잡이를 밀며 오르내려요', p: '700mm 높이 손잡이가 아이 <b>바로 앞</b>에 있어요. 손잡이를 밀면서 걸으니 세 방향이 하나로 겹치고(<b>노란 화살표</b>), 발·발·손 3점으로 몸을 받쳐요.<br><b>계단을 눌러 보세요.</b> A든 B든 계단·레일·손잡이 어디를 눌러도 디자인 원리 페이지로 넘어가서, 손잡이 레일이 어떻게 움직이는지 3D로 알려 줘요.', b: '다음: 비교', go: () => switchScen('B') },
  { t: '비교: A와 B는 지금 동시에 돌아가요', p: '같은 아이들이 두 계단을 동시에 오르내려요. 오른쪽 <b>비교 패널</b>(위쪽 차트 아이콘)에서 휘청임·넘어짐이 얼마나 줄고 시간은 얼마나 드는지 실시간으로 비교해요.', b: '시작하기', go: () => setPanel(true) }
];
let gi = 0;
function openGuide() { gi = 0; $('guide').hidden = false; GUIDE[0].go(); view.focusStair(); if (!view.safeOn) $('tSafe').click(); paintGuide(); }
function paintGuide() { const g = GUIDE[gi]; $('gTitle').textContent = g.t; $('gText').innerHTML = g.p; $('gNext').textContent = g.b; document.querySelectorAll('.gsteps span').forEach(x => x.classList.toggle('on', +x.dataset.g === gi)); }
function closeGuide() { $('guide').hidden = true; }
$('gNext').addEventListener('click', () => { if (gi === GUIDE.length - 1) { closeGuide(); view.home(); return; } gi++; if (GUIDE[gi].go) GUIDE[gi].go(); paintGuide(); });
$('gSkip').addEventListener('click', closeGuide);
$('gOpen').addEventListener('click', openGuide);
openGuide();

/* ---------------- 유저 저니 (아이를 누르면 지도 위 카드) */
const zoneName = id => id === 'stair' ? '계단' : id === 'sliderun' ? '미끄럼틀 타기' : id.startsWith('ev:') ? (EVENTS[id.slice(3)]?.name || '이벤트') : (sim.world.zones.find(z => z.id === id)?.name || id);
function renderWho() {
  const a = sim.agents.find(b => b.id === view.selected), box = $('who');
  if (!a) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  const T = a.kind === 'teacher';
  box.innerHTML = `<div class="wh"><div class="av"></div><div><b id="wName"></b><p id="wState"></p></div><button class="go" id="wClear" aria-label="선택 해제" style="border:0;background:transparent;cursor:pointer;width:28px;height:28px;border-radius:8px;font-size:16px;color:var(--ink)">✕</button></div>` + (T ? '' : `<div class="facts"><div>계단 상행<b id="wUp"></b></div><div>계단 하행<b id="wDown"></b></div><div>휘청임<b id="wStum"></b></div></div><div class="sect" id="wSect"></div><div class="jr" id="wJr"></div><table id="wDwell"></table>`);
  box.querySelector('.av').textContent = a.name[0]; $('wName').textContent = T ? a.name : `${a.name} · 만 ${a.age}세 · ${scen}`;
  $('wClear').addEventListener('click', () => { view.selected = null; renderWho(); });
  updWho();
}
function updWho() {
  const a = sim.agents.find(b => b.id === view.selected); if (!a) { if (view.selected != null) { view.selected = null; renderWho(); } return; } if (!$('wName')) return;
  const z = sim.inZone(a);
  $('wState').textContent = STATES[a.state] + (a.doing ? ' · ' + a.doing : '') + (a.handle ? ' · 손잡이 사용' : '') + (z ? ' · ' + z.name : a.mode === 'stair' ? ' · 계단 위' : '');
  if (a.kind === 'teacher') return;
  $('wUp').textContent = a.up + '회'; $('wDown').textContent = a.down + '회'; $('wStum').textContent = (a.stumbles || 0) + '회';
  $('wSect').innerHTML = sectionSVG(a);
  const jr = $('wJr'); jr.innerHTML = '';
  a.journey.slice(-10).forEach((j, i) => {
    if (i) jr.append(Object.assign(document.createElement('em'), { textContent: '→' }));
    const s = document.createElement('span'); s.className = j.zone === 'stair' ? j.dir : j.zone === 'sliderun' ? 'sl' : j.zone.startsWith('ev:') ? 'ev' : '';
    const dur = (j.t1 ?? sim.time) - j.t0;
    s.textContent = zoneName(j.zone) + (j.zone === 'stair' ? (j.dir === 'up' ? ' ↑' : ' ↓') + (j.handle ? ' 손잡이' : '') : '') + (dur >= 1 ? ` ${Math.round(dur)}초` : ''); jr.append(s);
  });
  const dw = Object.entries(a.dwell).sort((p, q) => q[1] - p[1]).slice(0, 4);
  $('wDwell').innerHTML = dw.length ? `<tr><th>구역별 머문 시간</th><th>누적</th></tr>` + dw.map(([k, v]) => `<tr><td>${zoneName(k)}</td><td>${Math.round(v)}초</td></tr>`).join('') : '';
}

/* ---------------- 아이 단면 보기 (옆에서 본 계단·아이·손잡이, 위에서 본 몸 방향) */
const AGE_H = { 3: 0.96, 4: 1.03, 5: 1.10, 6: 1.16 };   // 만 나이별 평균 키 (m, 어림값)
function sectionSVG(a) {
  if (a.mode !== 'stair' || !a.sup) return `<p style="margin:2px">계단에 있을 때 이 아이를 옆에서 본 단면이 나와요. 지금은 ${STATES[a.state]} 중.</p>`;
  const S = sim.world.stair, k = 118, up = a.dir === 'up', H = AGE_H[a.age] || 1.08, r = S.r * k, t = S.T * k;
  const ox = 150, oy = 175;   // 아이가 선 단 코 위치
  let steps = `M${ox - 4 * t},${oy + 3 * r}`; for (let i = -3; i <= 3; i++) { const x = ox + i * t, y = oy - i * r; steps += ` L${x},${y + r} L${x},${y}`; } steps += ` L${ox + 4 * t},${oy - 3 * r} L${ox + 4 * t},${oy + 4 * r} L${ox - 4 * t},${oy + 4 * r}Z`;
  const fx = up ? 1 : -1, slope = r / t, railH = (a.sup === 'handle' ? 0.70 : 0.85) * k;
  const railY = x => oy - (x - ox) * slope - railH, x0 = ox - 4 * t, x1 = ox + 4 * t;
  const fall = a.fall > 0, wob = a.wob > 0, lean = fall ? 70 : wob ? 14 * Math.sin(sim.time * 30) : 0;
  const bx = ox + t * 0.5, by = oy, hipY = by - H * 0.5 * k, shY = by - H * 0.8 * k, headY = by - H * 0.92 * k;
  const rot = `rotate(${lean * fx} ${bx} ${by})`;
  const gx = a.sup === 'handle' ? bx + fx * 0.32 * k : bx + fx * 0.05 * k, gy = railY(gx);
  const hand = a.sup !== 'none' && !fall ? `<line x1="${bx}" y1="${shY}" x2="${gx}" y2="${gy}" stroke="#57525f" stroke-width="4" stroke-linecap="round"/>` : `<line x1="${bx}" y1="${shY}" x2="${bx - fx * 8}" y2="${shY + 28}" stroke="#57525f" stroke-width="4" stroke-linecap="round"/>`;
  const rail = a.sup === 'handle' ? `<line x1="${x0}" y1="${railY(x0)}" x2="${x1}" y2="${railY(x1)}" stroke="#9a92ab" stroke-width="3"/><circle cx="${gx}" cy="${gy}" r="5" fill="#f2c418" stroke="#b88f00"/>`
    : `<line x1="${x0}" y1="${railY(x0)}" x2="${x1}" y2="${railY(x1)}" stroke="#9a92ab" stroke-width="3" stroke-dasharray="${a.sup === 'wall' ? '0' : '5 4'}" opacity="${a.sup === 'wall' ? 1 : 0.5}"/>`;
  const railLbl = a.sup === 'handle' ? '손잡이 700mm' : a.sup === 'wall' ? '벽 난간 850mm' : '난간 없음 (이 레인)';
  const tw = (a.twist || 0) * Math.PI / 180, cx = 340, cy = 70, L = 30, mx = cx + L, bxx = cx + L * Math.cos(tw), byy = cy - a.twSide * L * Math.sin(tw);
  const ok = (a.twist || 0) < 10, bodyCol = ok ? '#f2c418' : '#e24a3a';
  const svg = `<svg viewBox="0 0 400 210" role="img" aria-label="${a.name} 단면"><path d="${steps}" fill="#dcd6e8" stroke="#b9b0cc"/>${rail}
  <text x="${x1 - 4}" y="${railY(x1) - 8}" text-anchor="end" font-size="12" fill="#6b6776">${railLbl}</text>
  <g transform="${rot}"><line x1="${bx - 5}" y1="${by}" x2="${bx}" y2="${hipY}" stroke="${a.tone}" stroke-width="5" stroke-linecap="round"/><line x1="${bx + 5 * fx}" y1="${by - r}" x2="${bx}" y2="${hipY}" stroke="${a.tone}" stroke-width="5" stroke-linecap="round"/>
  <line x1="${bx}" y1="${hipY}" x2="${bx}" y2="${shY}" stroke="${a.tone}" stroke-width="9" stroke-linecap="round"/>${hand}<circle cx="${bx}" cy="${headY}" r="${0.1 * k}" fill="#57525f"/></g>
  <line x1="${bx + 28}" y1="${by}" x2="${bx + 28}" y2="${shY}" stroke="#c4bfcf"/><text x="${bx + 32}" y="${shY + 4}" font-size="11" fill="#6b6776">어깨 ${Math.round(H * 80)}cm</text>
  <g transform="scale(${fx > 0 ? 1 : -1} 1)" transform-origin="${cx} ${cy}"><circle cx="${cx}" cy="${cy}" r="38" fill="#fff" stroke="#e3e0e8"/><line x1="${cx}" y1="${cy}" x2="${mx}" y2="${cy}" stroke="#1d1c22" stroke-width="3" opacity=".55"/><polygon points="${mx + 6},${cy} ${mx - 3},${cy - 5} ${mx - 3},${cy + 5}" fill="#1d1c22" opacity=".55"/>
  <line x1="${cx}" y1="${cy}" x2="${bxx}" y2="${byy}" stroke="${bodyCol}" stroke-width="3"/><circle cx="${bxx}" cy="${byy}" r="4" fill="${bodyCol}"/></g>
  <text x="${cx}" y="${cy + 56}" text-anchor="middle" font-size="12" fill="#6b6776">위에서 본 몸 방향</text>
  <text x="${cx}" y="${cy + 72}" text-anchor="middle" font-size="13" font-weight="700" fill="${ok ? '#2e9b68' : '#e24a3a'}">${ok ? '이동 방향과 일치' : '몸 틀어짐 ' + Math.round(a.twist) + '°'}</text></svg>`;
  return svg + `<p>${SUPPORT_NAME[a.sup]} · 만 ${a.age}세${fall ? ' · <b style="color:#e24a3a">넘어짐</b>' : wob ? ' · <b style="color:#f08a24">휘청임</b>' : ''}</p>`;
}

/* ---------------- 정밀 A/B 비교 (처음부터 따로 돌림) */
let busy = false;
$('cmpRun').addEventListener('click', async () => {
  if (busy) return; busy = true; const btn = $('cmpRun'); btn.disabled = true; btn.textContent = '비교 중…';
  const prog = $('cmpProg'); prog.style.display = 'block';
  const secs = +$('cmpDur').value, script = $('cmpEv').checked ? [{ t: secs * 0.25, ev: 'story' }, { t: secs * 0.6, ev: 'lunch' }] : [];
  const params = JSON.parse(JSON.stringify({ ...sim.P, scenario: 'A' }));
  const r = await runComparison(params, secs, p => { prog.firstElementChild.style.width = (p * 100).toFixed(1) + '%'; }, script);
  prog.style.display = 'none'; busy = false; cmpDone = true; btn.disabled = false; btn.textContent = '다시 실행';
  const F = { f1: v => v == null ? '—' : v.toFixed(1), f2: v => v == null ? '—' : v.toFixed(2), f0: v => v == null ? '—' : Math.round(v), pc: v => v == null ? '—' : Math.round(v * 100) + '%', txt: v => v == null ? '—' : v };
  const evT = (s, t) => { const e = s.events.find(x => x.type === t); return e ? e.gatherTime : null; };
  const rows = [
    ['안전'], ['휘청임 (100회 이동당, 예상)', s => s.safety.expPer100, 'f1'], ['실제로 휘청인 횟수 (100회 이동당)', s => s.safety.stumblesPer100, 'f1'], ['넘어짐 (100회 이동당)', s => s.safety.fallsPer100, 'f2'],
    ['손 지지 없이 이동한 거리', s => s.safety.unsupportedShare, 'pc'], ['몸이 틀어진 채 이동한 시간', s => s.safety.twistShare, 'pc'], ['넘어짐 때문에 계단이 멈춘 시간 (초/시간)', s => s.safety.fallBlockHour, 'f0'], ['보건실에 간 아이 (명)', s => s.safety.nurseVisits, 'f0'], ['선생님이 도착하기까지 (초, 평균)', s => s.safety.respAvg, 'f1'],
    ['가장 위험한 단', s => s.safety.top[0] ? s.safety.top[0].name : null, 'txt'],
    ['안전의 대가: 시간'], ['평균 계단 이동 시간 (초)', s => s.avgStairTime, 'f1'], ['평균 계단 대기 시간 (초)', s => s.avgWait, 'f1'], ['시간당 계단 통과 인원', s => s.throughputHour, 'f0'],
    ['계단'], ['계단 주변 혼잡도 (명/m²)', s => s.density, 'f2'], ['최대 동시 계단 인원', s => s.peakOnStair, 'f0'], ['상행 비율', s => s.upShare, 'pc'], ['계단 마주침 (회/시간)', s => s.encountersHour, 'f0'],
    ['손잡이 레일'], ['손잡이 이용률 (계단 진입 대비)', s => s.handleUseRate, 'pc'], ['손잡이로 이동한 시간 (초)', s => s.avgStairTimeH, 'f1'], ['손잡이 없이 이동한 시간 (초)', s => s.avgStairTimeN, 'f1'],
    ['손잡이 호출 (회/시간)', s => s.callsHour, 'f0'], ['손잡이 자동 귀환 (회/시간)', s => s.returnsHour, 'f0'], ['줄 맨 앞에서 손잡이 기다린 시간 (초)', s => s.handleWaitAvg, 'f1'],
    ['동선'], ...(script.length ? [['이야기 시간 모이는 데 (초)', s => evT(s, 'story'), 'f0'], ['점심시간 모이는 데 (초)', s => evT(s, 'lunch'), 'f0']] : []),
    ['어린이 1명당 방문 구역 수', s => s.zonesPerChild, 'f1'], ['내려갈 때 미끄럼틀 비율', s => s.slideShare, 'pc']
  ];
  const diff = (a, b, k) => { if (a == null || b == null || k === 'txt') return ''; const d = b - a; const s = k === 'pc' ? Math.round(d * 100) + '%p' : k === 'f2' ? d.toFixed(2) : k === 'f0' ? Math.round(d) : d.toFixed(1); return (d > 0 ? '+' : '') + s; };
  const a = r.A.safety.expPer100, b = r.B.safety.expPer100;
  const head = a && b != null ? `<p style="margin:12px 0 0;font-size:15px">${secs / 60}분 동안 B의 예상 휘청임은 A의 <b>${Math.round(b / a * 100)}%</b>예요. 넘어짐 A <b>${r.A.safety.falls}회</b> · B <b>${r.B.safety.falls}회</b>.</p>` : '';
  $('cmpOut').innerHTML = head + `<table><tr><th>${secs / 60}분 · 어린이 ${sim.P.childCount}명</th><th>A</th><th>B</th><th>B−A</th></tr>` + rows.map(r0 => r0.length === 1 ? `<tr class="grp"><td colspan="4">${r0[0]}</td></tr>` : `<tr><td>${r0[0]}</td><td>${F[r0[2]](r0[1](r.A))}</td><td>${F[r0[2]](r0[1](r.B))}</td><td class="d">${diff(r0[1](r.A), r0[1](r.B), r0[2])}</td></tr>`).join('') + `</table><p class="note">지금 설정과 같은 랜덤 시드로 두 환경을 각각 시뮬레이션한 값입니다. '예상' 휘청임은 아이가 지난 단마다의 휘청일 확률을 더한 값이라 짧은 비교에서도 흔들림이 적어요. 실제 휘청임·넘어짐 횟수는 드물게 생겨서 돌릴 때마다 달라질 수 있어요. 모이는 시간이 비어 있으면 제한 시간 안에 다 모이지 못한 경우예요.</p>`;
});

/* ---------------- 손잡이 개수별 안전·효율 그래프 */
// 가로: 시간당 계단 통과 인원(효율), 세로: 100회 이동당 예상 휘청임(위험). 오른쪽 아래가 좋은 설계.
let swBusy = false;
$('swRun').addEventListener('click', async () => {
  if (swBusy) return; swBusy = true; const btn = $('swRun'); btn.disabled = true; btn.textContent = '계산 중…';
  const prog = $('swProg'); prog.style.display = 'block';
  const secs = +$('cmpDur').value, params = JSON.parse(JSON.stringify(sim.P));
  const V = [{ label: 'A', scenario: 'A' }, ...[1, 2, 3, 4, 6, 8].map(n => ({ label: 'B·' + n, scenario: 'B', handles: n }))];
  const R = await runSweep(params, secs, V, p => { prog.firstElementChild.style.width = (p * 100).toFixed(1) + '%'; });
  prog.style.display = 'none'; swBusy = false; btn.disabled = false; btn.textContent = '손잡이 개수별 안전·효율 그래프';
  drawSweep(R, secs);
});
function drawSweep(R, secs) {
  const W = 400, H = 250, m = { l: 44, r: 14, t: 14, b: 40 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
  const P = R.map(o => ({ ...o, x: o.s.throughputHour, y: o.s.safety.expPer100 ?? 0, w: o.s.avgWait }));
  const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(v))); return Math.ceil(v / p * 2) / 2 * p; };
  const xm = nice(Math.max(...P.map(p => p.x)) * 1.08), ym = nice(Math.max(...P.map(p => p.y)) * 1.1);
  const X = v => m.l + v / xm * pw, Y = v => m.t + ph - v / ym * ph;
  let g = '';
  for (let i = 0; i <= 4; i++) { const yv = ym * i / 4, y = Y(yv); g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${m.l - 6}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${yv.toFixed(1)}</text>`; }
  for (let i = 0; i <= 4; i++) { const xv = xm * i / 4, x = X(xv); g += `<text x="${x}" y="${H - m.b + 16}" text-anchor="middle" font-size="11" fill="var(--mute)">${Math.round(xv)}</text>`; }
  g += `<text x="${m.l + pw / 2}" y="${H - 6}" text-anchor="middle" font-size="12" fill="var(--mute)">시간당 계단 통과 인원 →</text>`;
  const bs = P.filter(p => p.scenario === 'B').sort((a, b) => a.handles - b.handles);
  g += `<path d="${bs.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1)).join('')}" fill="none" stroke="var(--cB)" stroke-width="2" opacity=".5"/>`;
  const groups = [];
  P.forEach(p => { const x = X(p.x), y = Y(p.y), g0 = groups.find(q => q.sc === p.scenario && Math.hypot(q.x - x, q.y - y) < 24); if (g0) g0.n.push(p.handles); else groups.push({ sc: p.scenario, x, y, n: [p.handles] }); });
  for (const q of groups) g += `<text x="${q.x}" y="${q.y - 10}" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--ink)" pointer-events="none">${q.sc === 'A' ? 'A' : q.n.join('·') + '개'}</text>`;
  P.forEach((p, i) => { const col = p.scenario === 'A' ? 'var(--cA)' : 'var(--cB)', x = X(p.x), y = Y(p.y);
    g += `<circle cx="${x}" cy="${y}" r="5" fill="${col}" stroke="var(--solid)" stroke-width="2"/><circle cx="${x}" cy="${y}" r="13" fill="transparent" data-i="${i}" style="cursor:pointer"/>`;
  });
  const rows = P.map(p => `<tr><td>${p.scenario === 'A' ? 'A · 일반 계단' : 'B · 손잡이 ' + p.handles + '개'}</td><td>${Math.round(p.x)}</td><td>${p.y.toFixed(1)}</td><td>${p.w == null ? '—' : p.w.toFixed(1)}</td></tr>`).join('');
  const a = P[0], best = bs.filter(p => p.x >= a.x * 0.95).sort((p, q) => p.handles - q.handles)[0];
  const msg = best ? `손잡이 <b>${best.handles}개</b>부터 A만큼 많이 지나가면서(시간당 ${Math.round(best.x)}명) 휘청임 위험은 A의 <b>${Math.round(best.y / a.y * 100)}%</b>예요.` : `이 조건에서는 손잡이를 늘려도 A만큼 많이 지나가지 못해요. 대기 시간을 함께 보세요.`;
  $('swOut').innerHTML = `<div class="swv"><h3 style="margin:12px 0 2px;font-size:14px">안전과 효율: 손잡이 개수별 (${secs / 60}분씩)</h3><p class="note" style="margin:0 0 4px">세로: 100회 이동당 예상 휘청임 (낮을수록 안전) · 오른쪽 아래일수록 좋아요</p>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="손잡이 개수별 안전과 효율 산점도">${g}</svg><div class="swtip" id="swTip"></div></div>
    <div class="swlg"><span><i style="background:var(--cA)"></i>A · 일반 계단</span><span><i style="background:var(--cB)"></i>B · 손잡이 레일 (점 위 숫자 = 레일당 손잡이)</span></div>
    <p class="note">${msg}</p>
    <details class="tbl"><summary>표로 보기</summary><table><tr><th>설정</th><th>통과/시간</th><th>휘청임/100회</th><th>평균 대기(초)</th></tr>${rows}</table></details>`;
  const svg = $('swOut').querySelector('svg'), tip = $('swTip');
  svg.addEventListener('pointermove', e => { const i = e.target.dataset && e.target.dataset.i; if (i == null) { tip.classList.remove('on'); return; } const p = P[+i], r = svg.getBoundingClientRect(), k = r.width / W;
    tip.innerHTML = `<b>${p.scenario === 'A' ? 'A · 일반 계단' : 'B · 손잡이 ' + p.handles + '개'}</b><br>통과 ${Math.round(p.x)}명/시간 · 휘청임 ${p.y.toFixed(1)}/100회<br>평균 대기 ${p.w == null ? '—' : p.w.toFixed(1) + '초'} · 넘어짐 ${p.s.safety.falls}회`;
    tip.style.left = (svg.offsetLeft + X(p.x) * k) + 'px'; tip.style.top = (svg.offsetTop + Y(p.y) * k) + 'px'; tip.classList.add('on'); });
  svg.addEventListener('pointerleave', () => tip.classList.remove('on'));
}

/* ---------------- 외부 제어 명령 */
window.KinderFlow = {
  SetChildCount: n => { $('childCount').value = n; $('childCount').dispatchEvent(new Event('input')); },
  SetTeacherCount: n => { $('teachers').value = n; $('teachers').dispatchEvent(new Event('input')); },
  SetWalkingSpeed: v => { $('walkSpeed').value = v; $('walkSpeed').dispatchEvent(new Event('input')); },
  SetSpawnRate: v => { $('spawnRate').value = v; $('spawnRate').dispatchEvent(new Event('input')); },
  SetActivityDistribution: d => setParam('dist', d),
  SetSimulationSpeed: v => setSpeed(+v), PlaySimulation: () => setSpeed(lastSpeed), PauseSimulation: () => setSpeed(0),
  ResetSimulation: resetAll,
  SetFloorView: f => { view.setFloor(f); press('floorSeg', 'f', f); },
  SetJourneyMode: on => { view.journey = !!on; $('tJourney').setAttribute('aria-pressed', String(!!on)); },
  SetScenario: s => switchScen(s),
  StartEvent: t => { sims.A.startEvent(t); sims.B.startEvent(t); paintEvents(); },
  SelectChild: id => { view.selected = id; renderWho(); }, FocusStair: () => view.focusStair(),
  SetAge: v => { setParam('age', String(v)); press('ageSeg', 'a', String(v)); }, ReplayFall: () => doReplay(), SetSafetyView: on => { if (view.safeOn !== !!on) $('tSafe').click(); },
  GetStats: () => sim.stats(), GetComparison: () => { const c = cmpData(); return { A: c.A.su, B: c.B.su, forced: JSON.parse(JSON.stringify(forced)) }; },
  sims, get sim() { return sim; }, view
};
window.Kinderail = window.KinderFlow;

/* ---------------- 루프 */
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  replayTick(dt);
  if (speed) { let s = dt * speed; while (s > 1e-6) { const h = Math.min(0.05, s); sims.A.step(h); sims.B.step(h); s -= h; } sampleHist(); }
  statsAcc += dt; if (statsAcc > 0.25) { statsAcc = 0; stats = sim.stats(); view.stats = stats; paintStats(); updWho(); }
  cmpAcc += dt; if (cmpAcc > 0.6) { cmpAcc = 0; paintCompare(); }
  view.frame(dt, speed ? dt * speed : 0);
  const tip = $('tip'), a = hoverId != null && sim.agents.find(b => b.id === hoverId);
  if (a) { const p = view.screenOf(a.id); if (p) { tip.classList.add('on'); tip.style.left = p.x + 'px'; tip.style.top = p.y + 'px'; tip.textContent = `${a.name} · ${a.doing || STATES[a.state]}${a.handle ? ' · 손잡이' : ''}${a.stopped ? ' · 멈춰서 기다림' : ''}`; } } else tip.classList.remove('on');
  requestAnimationFrame(loop);
}
view.stats = stats; paintStats(); paintCompare();
requestAnimationFrame(loop);
