// KINDER FLOW — 대시보드 UI와 실행 루프
import { Sim, STATES, EVENTS, runComparison } from './sim.js';
import { RAIL_SIDES } from './product.js';
import { View } from './view.js';

const $ = id => document.getElementById(id);
const sim = new Sim();
const view = new View($('stage'), sim);
let speed = 1, lastSpeed = 1, last = performance.now(), statsAcc = 0, stats = sim.stats(), hoverId = null;

function setParam(k, v) { const before = sim.world; sim.set(k, v); if (sim.world !== before) afterReset(); }
function afterReset() { view.selected = null; view.build(); renderWho(); stairInfo(); stats = sim.stats(); paintScen(); }

/* ---------------- 슬라이더 */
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
  pUse: { get: () => sim.P.product.useProb, set: v => setParam('product', { useProb: +v }), fmt: v => v + '%' },
  pCall: { get: () => sim.P.product.callSpeed, set: v => setParam('product', { callSpeed: +v }), fmt: v => (+v).toFixed(1) + ' m/s' },
  pWait: { get: () => sim.P.product.maxWait, set: v => setParam('product', { maxWait: +v }), fmt: v => v + '초' },
  pSpeed: { get: () => sim.P.product.speedFactor, set: v => setParam('product', { speedFactor: +v }), fmt: v => (+v).toFixed(2) + '×' }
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

/* ---------------- 활동 분포 */
const DIST = [['stair', '계단 이용 (다른 층으로)', '#d8a400'], ['slide', '미끄럼틀', '#f08a24'], ['read', '독서', '#7f72b0'], ['toy', '장난감·블록 놀이', '#e8d27a'], ['rest', '휴식', '#c9c2d6']];
$('distRows').innerHTML = DIST.map(([k, n]) => `<div class="row"><label for="d_${k}">${n} <output id="od_${k}"></output></label><input type="range" id="d_${k}" min="0" max="100" step="1"></div>`).join('');
function paintDist() { const d = sim.P.dist, tot = DIST.reduce((s, [k]) => s + d[k], 0) || 1; $('distBar').innerHTML = DIST.map(([k, , c]) => `<i style="width:${d[k] / tot * 100}%;background:${c}"></i>`).join(''); for (const [k] of DIST) $('od_' + k).textContent = Math.round(d[k] / tot * 100) + '%'; }
for (const [k, , c] of DIST) { const el = $('d_' + k); el.value = sim.P.dist[k]; el.style.setProperty('--c', c); paint(el); el.addEventListener('input', () => { paint(el); setParam('dist', { [k]: +el.value }); paintDist(); }); }
paintDist();

/* ---------------- 제품·시나리오 */
$('pSide').innerHTML = Object.entries(RAIL_SIDES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
$('pSide').value = sim.P.product.railSide;
$('pSide').addEventListener('change', e => setParam('product', { railSide: e.target.value }));
$('pButton').addEventListener('change', e => setParam('product', { callButton: e.target.checked }));
function paintScen() { const B = sim.P.scenario === 'B'; $('cScen').textContent = B ? 'B · 손잡이 레일' : 'A · 일반 계단'; $('cScenChip').classList.toggle('live', B); $('prodBox').style.opacity = B ? 1 : 0.55; }
paintScen();

/* ---------------- 세그먼트·토글 */
function seg(id, attr, cb) { const box = $(id); box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); cb(b.dataset[attr]); }); }
const press = (id, attr, v) => $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset[attr] === String(v))));
seg('floorSeg', 'f', v => view.setFloor(v));
seg('speedSeg', 's', v => setSpeed(+v));
seg('scenSeg', 'sc', v => setParam('scenario', v));
function setSpeed(v) { speed = v; if (v) lastSpeed = v; sim.P.simSpeed = v || lastSpeed; press('speedSeg', 's', v); }
function toggle(id, cb) { const b = $(id); b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); cb(on); }); }
toggle('tJourney', on => { view.journey = on; });
toggle('tHeat', on => { view.heatOn = on; });
$('tStair').addEventListener('click', () => view.focusStair());
$('zin').addEventListener('click', () => view.zoomAt(view.cw / 2, view.ch / 2, 1.25));
$('zout').addEventListener('click', () => view.zoomAt(view.cw / 2, view.ch / 2, 0.8));
$('zfit').addEventListener('click', () => view.home());
$('reset').addEventListener('click', () => { sim.reset(); afterReset(); });
window.addEventListener('keydown', e => { if (e.code === 'Space' && !/INPUT|SELECT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); setSpeed(speed ? 0 : lastSpeed); } });

/* ---------------- 이벤트 */
for (const k of Object.keys(EVENTS)) $('ev_' + k).addEventListener('click', () => { sim.startEvent(k); paintEvents(); });
function paintEvents() { for (const k of Object.keys(EVENTS)) $('ev_' + k).setAttribute('aria-pressed', String(!!sim.ev && sim.ev.type === k)); }
function paintBanner() {
  const e = stats.ev, b = $('banner');
  if (!e) { b.classList.remove('on'); return; }
  b.classList.add('on');
  if (e.phase === 'gather') { $('bText').innerHTML = `<b>${e.name}</b> · 모이는 중 ${e.arrived}/${e.joined}명 · ${Math.round(e.elapsed)}초 경과`; $('bBar').style.width = (e.joined ? e.arrived / e.joined * 100 : 0) + '%'; }
  else { $('bText').innerHTML = `<b>${e.name}</b> · 모두 모였어요 (${Math.round(e.gatherTime)}초 걸림) · ${Math.max(0, Math.ceil(e.holdT))}초 뒤 자유 놀이`; $('bBar').style.width = (100 - e.holdT / e.hold * 100) + '%'; }
}
let evLogN = 0;
function paintEvLog() {
  if (sim.evLog.length === evLogN) return; evLogN = sim.evLog.length;
  const rows = sim.evLog.slice(-4).reverse().map(e => `<tr><td>${e.name}</td><td>${e.gatherTime == null ? '중단' : Math.round(e.gatherTime) + '초'}</td><td>${e.arrived}/${e.joined}명</td></tr>`).join('');
  $('evLog').innerHTML = rows ? `<table><tr><th>최근 이벤트</th><th>모이는 데</th><th>도착</th></tr>${rows}</table>` : '';
}

/* ---------------- 선택·툴팁·카메라 조작 */
const cv = view.cv; let drag = null;
const mpos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (_) {} drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false }; });
cv.addEventListener('pointermove', e => {
  if (drag) { if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) { drag.moved = true; cv.classList.add('drag'); } if (drag.moved) { view.dragBy(e.clientX - drag.lx, e.clientY - drag.ly); drag.lx = e.clientX; drag.ly = e.clientY; } return; }
  if (e.pointerType === 'mouse') { const [mx, my] = mpos(e); hoverId = view.pick(mx, my); view.hover = hoverId; }
});
cv.addEventListener('pointerup', e => { cv.classList.remove('drag'); if (drag && !drag.moved) { const [mx, my] = mpos(e); const id = view.pick(mx, my); view.selected = id === view.selected ? null : id; renderWho(); } drag = null; });
cv.addEventListener('pointerleave', () => { hoverId = null; view.hover = null; });
cv.addEventListener('wheel', e => { e.preventDefault(); const [mx, my] = mpos(e); view.zoomAt(mx, my, e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });

/* ---------------- 통계 카드 */
const f1 = s => s == null ? '—' : s.toFixed(1);
const CARDS = [
  ['total', '전체 어린이', s => s.total, '명', 'key'], ['onStair', '계단 이용 중', s => s.onStair, '명', 'key'],
  ['up', '상행 중', s => s.up, '명', 'up'], ['down', '하행 중', s => s.down, '명', 'down'],
  ['waiting', '대기 중', s => s.waiting, '명', ''], ['playing', '놀이 중', s => s.playing, '명', ''],
  ['reading', '독서 중', s => s.reading, '명', ''], ['avgWait', '계단 평균 대기', s => f1(s.avgWait), '초', ''],
  ['avgStairTime', '계단 평균 이동', s => f1(s.avgStairTime), '초', ''], ['thr', '최근 1분 계단 통과', s => s.throughputMin == null ? '—' : Math.round(s.throughputMin), '명/분', ''],
  ['dens', '계단 주변 혼잡도', s => s.density.toFixed(2), '명/m²', ''], ['handle', '손잡이 사용 누적', s => sim.rails.length ? s.handleUses : '—', sim.rails.length ? '회' : '', '']
];
$('stats').innerHTML = CARDS.map(([k, n, , u, c]) => `<div class="st ${c}"><small id="sl_${k}">${n}</small><b><span id="sv_${k}">0</span><em id="su_${k}">${u}</em></b></div>`).join('');
function paintStats() {
  for (const [k, , f] of CARDS) { const v = String(f(stats)); const el = $('sv_' + k); if (el.textContent !== v) el.textContent = v; }
  $('su_handle').textContent = sim.rails.length ? '회' : '';
  $('sl_waiting').textContent = `대기 (계단 ${stats.waitStair}·손잡이 ${stats.waitHandle})`;
  $('sl_dens').textContent = '계단 혼잡 · ' + (stats.density < 0.15 ? '낮음' : stats.density < 0.35 ? '보통' : stats.density < 0.6 ? '높음' : '매우 높음');
  $('sl_handle').textContent = sim.rails.length ? `손잡이 (호출 ${stats.calls}·포기 ${stats.gaveUp})` : '손잡이 (시나리오 B)';
  const t = 9 * 60 + Math.floor(sim.time) % 600, hh = Math.floor(t / 60), mm = t % 60;
  $('cClock').textContent = (hh < 12 ? '오전 ' : '오후 ') + ((hh - 1) % 12 + 1) + ':' + String(mm).padStart(2, '0');
  $('cKids').textContent = stats.total + '명'; $('cTeach').textContent = stats.teachers + '명';
  spark(); paintBanner(); paintEvents(); paintEvLog();
}
function spark() {
  const svg = $('spark'), H = sim.history, w = svg.clientWidth || 600, h = svg.clientHeight || 70;
  if (H.length < 2) { svg.innerHTML = ''; return; }
  const max = Math.max(4, ...H.map(p => Math.max(p.on, p.wait))), n = 150;
  const path = key => H.map((p, i) => `${i ? 'L' : 'M'}${((i + n - H.length) / (n - 1) * w).toFixed(1)},${(h - 6 - p[key] / max * (h - 16)).toFixed(1)}`).join('');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.innerHTML = `<line x1="0" x2="${w}" y1="${h - 6}" y2="${h - 6}" stroke="#e3e0e8"/><text x="${w - 4}" y="12" text-anchor="end" font-size="12" fill="#6b6776">최대 ${max}명</text><path d="${path('on')}" fill="none" stroke="#d8a400" stroke-width="2"/><path d="${path('wait')}" fill="none" stroke="#7f72b0" stroke-width="2"/>`;
}

/* ---------------- 유저 저니 */
const zoneName = id => id === 'stair' ? '계단' : id === 'sliderun' ? '미끄럼틀 타기' : id.startsWith('ev:') ? (EVENTS[id.slice(3)]?.name || '이벤트') : (sim.world.zones.find(z => z.id === id)?.name || id);
function renderWho() {
  const a = sim.agents.find(b => b.id === view.selected), box = $('who');
  if (!a) { box.innerHTML = '<p class="note" style="margin:0">지도에서 아이를 누르면 지나온 길이 노란 선(상행)과 보라 선(하행)으로 표시되고, 방문 순서와 구역별 머문 시간이 나옵니다.</p>'; return; }
  const T = a.kind === 'teacher';
  box.innerHTML = `<div class="who"><div class="av"></div><div><b id="wName"></b><p id="wState"></p></div></div>` + (T ? '' : `<div class="facts"><div>계단 상행<b id="wUp"></b></div><div>계단 하행<b id="wDown"></b></div><div>미끄럼틀<b id="wSlide"></b></div></div><div class="jr" id="wJr"></div><table id="wDwell"></table>`) + `<button class="btn full" id="wClear" style="width:100%;margin-top:10px">선택 해제</button>`;
  box.querySelector('.av').textContent = a.name[0]; $('wName').textContent = T ? a.name : `${a.name} · 만 ${a.age}세`;
  $('wClear').addEventListener('click', () => { view.selected = null; renderWho(); });
  updWho();
}
function updWho() {
  const a = sim.agents.find(b => b.id === view.selected); if (!a) { if (view.selected != null) { view.selected = null; renderWho(); } return; } if (!$('wName')) return;
  const z = sim.inZone(a);
  $('wState').textContent = STATES[a.state] + (a.handle ? ' · 손잡이 사용' : '') + (z ? ' · ' + z.name : a.mode === 'stair' ? ' · 계단 위' : '');
  if (a.kind === 'teacher') return;
  $('wUp').textContent = a.up + '회'; $('wDown').textContent = a.down + '회'; $('wSlide').textContent = a.slides + '회';
  const jr = $('wJr'); jr.innerHTML = '';
  a.journey.slice(-12).forEach((j, i) => {
    if (i) jr.append(Object.assign(document.createElement('em'), { textContent: '→' }));
    const s = document.createElement('span'); s.className = j.zone === 'stair' ? j.dir : j.zone === 'sliderun' ? 'sl' : j.zone.startsWith('ev:') ? 'ev' : '';
    const dur = (j.t1 ?? sim.time) - j.t0;
    s.textContent = zoneName(j.zone) + (j.zone === 'stair' ? (j.dir === 'up' ? ' ↑' : ' ↓') + (j.handle ? ' 손잡이' : '') : '') + (dur >= 1 ? ` ${Math.round(dur)}초` : ''); jr.append(s);
  });
  const dw = Object.entries(a.dwell).sort((p, q) => q[1] - p[1]).slice(0, 5);
  $('wDwell').innerHTML = dw.length ? `<tr><th>구역별 머문 시간</th><th>누적</th></tr>` + dw.map(([k, v]) => `<tr><td>${zoneName(k)}</td><td>${Math.round(v)}초</td></tr>`).join('') : '';
}

/* ---------------- A/B 비교 */
let busy = false;
$('cmpRun').addEventListener('click', async () => {
  if (busy) return; busy = true; const btn = $('cmpRun'); btn.disabled = true; btn.textContent = '비교 중…';
  const prog = $('cmpProg'); prog.style.display = 'block';
  const secs = +$('cmpDur').value, script = $('cmpEv').checked ? [{ t: secs * 0.25, ev: 'story' }, { t: secs * 0.6, ev: 'lunch' }] : [];
  const params = JSON.parse(JSON.stringify({ ...sim.P, scenario: 'A' }));
  const r = await runComparison(params, secs, p => { prog.firstElementChild.style.width = (p * 100).toFixed(1) + '%'; }, script);
  prog.style.display = 'none'; busy = false; btn.disabled = false; btn.textContent = 'A/B 비교 실행';
  const F = { f1: v => v == null ? '—' : v.toFixed(1), f2: v => v == null ? '—' : v.toFixed(2), f0: v => v == null ? '—' : Math.round(v), pc: v => v == null ? '—' : Math.round(v * 100) + '%' };
  const evT = (s, t) => { const e = s.events.find(x => x.type === t); return e ? e.gatherTime : null; };
  const rows = [
    ['계단'], ['평균 계단 이동 시간 (초)', s => s.avgStairTime, 'f1'], ['평균 계단 대기 시간 (초)', s => s.avgWait, 'f1'], ['시간당 계단 통과 인원', s => s.throughputHour, 'f0'],
    ['계단 주변 혼잡도 (명/m²)', s => s.density, 'f2'], ['최대 동시 계단 인원', s => s.peakOnStair, 'f0'], ['상행 비율', s => s.upShare, 'pc'], ['계단 마주침 (회/시간)', s => s.encountersHour, 'f0'],
    ['손잡이 레일'], ['손잡이 이용률 (계단 진입 대비)', s => s.handleUseRate, 'pc'], ['손잡이로 이동한 시간 (초)', s => s.avgStairTimeH, 'f1'], ['손잡이 없이 이동한 시간 (초)', s => s.avgStairTimeN, 'f1'],
    ['손잡이 호출 (회/시간)', s => s.callsHour, 'f0'], ['손잡이 평균 대기 (초)', s => s.handleWaitAvg, 'f1'], ['기다리다 포기', s => s.gaveUp, 'f0'],
    ['동선'], ...(script.length ? [['이야기 시간 모이는 데 (초)', s => evT(s, 'story'), 'f0'], ['점심시간 모이는 데 (초)', s => evT(s, 'lunch'), 'f0']] : []),
    ['어린이 1명당 방문 구역 수', s => s.zonesPerChild, 'f1'], ['내려갈 때 미끄럼틀 비율', s => s.slideShare, 'pc']
  ];
  const diff = (a, b, k) => { if (a == null || b == null) return '—'; const d = b - a; const s = k === 'pc' ? Math.round(d * 100) + '%p' : k === 'f2' ? d.toFixed(2) : k === 'f0' ? Math.round(d) : d.toFixed(1); return (d > 0 ? '+' : '') + s; };
  $('cmpOut').innerHTML = `<table><tr><th>${secs / 60}분 · 어린이 ${sim.P.childCount}명</th><th>A</th><th>B</th><th>B−A</th></tr>` + rows.map(r0 => r0.length === 1 ? `<tr class="grp"><td colspan="4">${r0[0]}</td></tr>` : `<tr><td>${r0[0]}</td><td>${F[r0[2]](r0[1](r.A))}</td><td>${F[r0[2]](r0[1](r.B))}</td><td class="d">${diff(r0[1](r.A), r0[1](r.B), r0[2])}</td></tr>`).join('') + `</table><p class="note">지금 설정과 같은 랜덤 시드로 두 환경을 각각 시뮬레이션한 값입니다. 모이는 시간이 비어 있으면 제한 시간 안에 다 모이지 못한 경우예요.</p>`;
});

/* ---------------- 외부 제어 명령 */
window.KinderFlow = {
  SetChildCount: n => { $('childCount').value = n; $('childCount').dispatchEvent(new Event('input')); },
  SetTeacherCount: n => { $('teachers').value = n; $('teachers').dispatchEvent(new Event('input')); },
  SetWalkingSpeed: v => { $('walkSpeed').value = v; $('walkSpeed').dispatchEvent(new Event('input')); },
  SetSpawnRate: v => { $('spawnRate').value = v; $('spawnRate').dispatchEvent(new Event('input')); },
  SetActivityDistribution: d => { for (const k in d) { const el = $('d_' + k); if (el) { el.value = d[k]; el.dispatchEvent(new Event('input')); } } },
  SetSimulationSpeed: v => setSpeed(+v), PlaySimulation: () => setSpeed(lastSpeed), PauseSimulation: () => setSpeed(0),
  ResetSimulation: () => { sim.reset(); afterReset(); },
  SetFloorView: f => { view.setFloor(f); press('floorSeg', 'f', f); },
  SetJourneyMode: on => { view.journey = !!on; $('tJourney').setAttribute('aria-pressed', String(!!on)); },
  SetScenario: s => { setParam('scenario', s); press('scenSeg', 'sc', s); },
  StartEvent: t => { sim.startEvent(t); paintEvents(); },
  SelectChild: id => { view.selected = id; renderWho(); }, FocusStair: () => view.focusStair(),
  GetStats: () => sim.stats(), sim, view
};

/* ---------------- 루프 */
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (speed) { let s = dt * speed; while (s > 1e-6) { const h = Math.min(0.05, s); sim.step(h); s -= h; } }
  statsAcc += dt; if (statsAcc > 0.25) { statsAcc = 0; stats = sim.stats(); view.stats = stats; paintStats(); updWho(); }
  view.frame(dt, speed ? dt * speed : 0);
  const tip = $('tip'), a = hoverId != null && sim.agents.find(b => b.id === hoverId);
  if (a) { const p = view.screenOf(a.id); if (p) { tip.classList.add('on'); tip.style.left = p.x + 'px'; tip.style.top = p.y + 'px'; tip.textContent = `${a.name} · ${STATES[a.state]}${a.handle ? ' · 손잡이' : ''}`; } } else tip.classList.remove('on');
  requestAnimationFrame(loop);
}
view.stats = stats; paintStats();
requestAnimationFrame(loop);
