// Kinderail — 시뮬레이션 엔진 (화면과 분리된 순수 로직, 단위: m, 초)
// 브라우저(view.js·app.js)와 node 테스트(test.mjs)가 같은 코드를 씁니다.
import { PRODUCT_DEFAULTS, HANDLE, buildRails, restack, endS } from './product.js';
import { SAFETY, stepKey, stepName, isEdgeStep } from './safety.js';

export function mulberry32(a) {
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export const CONFIG = {
  W: 16, D: 11, FH: 3.0, G: 0.4, mezzD: 5.0, platX2: 12.6, stairX0: 4.0, stairZIn: 5.05, tread: 0.28, landing: 1.2,
  gapMin: 0.56,                               // 같은 레인 앞사람과의 최소 간격 (약 2단)
  queueSpacing: 0.5,
  stairSpeed: { up: 0.34, down: 0.44 },       // 평지 보행 속도 대비 계단 수평 이동 비율 (어린이)
  teacherStair: 1.5,                          // 선생님은 어린이보다 계단을 빨리 이동
  slideTime: 2.4,
  actDur: { toy: [10, 28], read: [16, 40], rest: [8, 20], slideStay: [2, 4], wc: [6, 12] },
  needEvery: [420, 900],                      // 화장실에 가고 싶어지는 간격 (시뮬레이션 초)
  entrance: { x: 1.6, zIn: 10.2, zOut: 11.7 },
  slide: { x: 13.7, zTop: 5.0, zEnd: 9.0, land: { x: 13.7, z: 9.5 } },
  // 보건실: 넘어진 아이는 선생님과 함께 와서 치료를 받고 나감 (값은 예시)
  nurse: { cap: 4, treat: [40, 80], liftTime: 2.5, escortSpeed: 0.22, rushWalk: 1.35, selfWait: 8,
    spots: [[8.9, 1.25], [9.5, 1.25], [8.9, 2.25], [9.5, 2.25]], wait: [[9.2, 4.25], [8.7, 4.25], [9.7, 4.25], [10.2, 4.25]] }
};

export const DEFAULTS = {
  childCount: 35, teachers: 2, walkSpeed: 1.0, spawnRate: 20, simSpeed: 2,
  dist: { stair: 30, slide: 15, read: 15, toy: 25, rest: 15 }, // stair = 다른 층 공간으로 옮겨 갈 의향(%), 나머지 = 활동 선호도
  stairWidth: 1.6, riser: 0.15, stairCap: 14,
  age: 'mix',                                 // 'mix' = 만 3~6세 섞임, 또는 3·4·5·6
  scenario: 'A', product: { ...PRODUCT_DEFAULTS }, seed: 20261130
};

export const STATES = {
  spawn: '등장', walking: '이동', waiting: '대기', climbing: '계단 오르기', descending: '계단 내려가기',
  playing: '놀이', reading: '독서', sliding: '미끄럼틀', idle: '휴식', restroom: '화장실', leaving: '귀가',
  grabbing: '손잡이 잡는 중', wobbling: '휘청임', fallen: '넘어짐', crafting: '만들기 활동', eating: '점심 먹기', listening: '이야기 듣기', lining: '하원 줄서기', supervising: '아이들 돌보기',
  rescuing: '넘어진 아이에게 가는 중', helping: '아이 일으키기', escorting: '아이와 보건실로', helped: '선생님과 보건실로', treated: '보건실 치료', treating: '보건실에서 치료', nwait: '보건실 자리 기다림'
};

export const EVENTS = {
  lunch: { name: '점심시간', zone: 'dine', act: 'eat', hold: 25, note: '모두 1층 식사 공간으로' },
  story: { name: '이야기 시간', zone: 'read', act: 'listen', hold: 20, note: '모두 2층 독서 공간으로' },
  home: { name: '하원 준비', zone: 'entrance', act: 'line', hold: 12, note: '모두 1층 출입구 앞으로' }
};

// 공간별로 아이가 하는 일. dur = 머무는 시간(초), energy = 1분당 기운 변화(+는 회복, −는 소모).
export const ACTIVITIES = {
  toy1:  { act: 'toy',   pref: 'toy',   dur: [70, 180],  energy: -0.12, doing: ['자동차 놀이', '역할 놀이', '인형 놀이', '소꿉놀이'] },
  dine:  { act: 'craft', pref: 'craft', dur: [90, 210],  energy: -0.02, doing: ['그림 그리기', '점토 만들기', '색종이 접기', '스티커 붙이기'] },
  rest1: { act: 'rest',  pref: 'rest',  dur: [40, 100],  energy: 0.35,  doing: ['쿠션에 기대 쉬기', '친구와 이야기하기', '물 마시기'] },
  read:  { act: 'read',  pref: 'read',  dur: [80, 200],  energy: 0.10,  doing: ['그림책 보기', '책 고르기', '친구와 같이 책 보기'] },
  block: { act: 'toy',   pref: 'block', dur: [90, 200],  energy: -0.08, doing: ['블록 쌓기', '기찻길 만들기', '성 만들기'] },
  slide: { act: 'toy',   pref: 'slide', dur: [3, 8],     energy: 0,     doing: ['미끄럼틀 타기'] }
};
const PREF_KEYS = ['toy', 'craft', 'block', 'read', 'rest', 'slide'];

const NAMES = ['지우', '서윤', '하준', '도윤', '서아', '하윤', '이준', '시우', '지호', '지안', '은우', '수아', '유준', '아린', '예준', '하린', '주원', '지아', '서진', '윤서', '건우', '채아', '우진', '소율', '선우', '나은', '연우', '다온', '로아', '이안', '시아', '민준', '서준', '하람', '리아', '도하', '예린', '태오', '유나', '승우', '지율', '한결', '라온', '새봄', '초아', '다인', '수호', '윤우', '가온', '해솔'];
const TNAMES = ['김 선생님', '이 선생님', '박 선생님', '최 선생님', '정 선생님'];
const TONES = ['#6a6478', '#7a7290', '#5f6a7c', '#83778f', '#6c7584', '#776c80', '#8a8099', '#64707a'];
const HAIR = ['bob', 'pig', 'short', 'pony', 'bun', 'short', 'bob', 'cap'];
const TEACHER_ROLE = [{ f: 0 }, { f: 1 }, { f: 0, stair: true }, { f: 1 }, { f: 0 }];

/* ------------------------------------------------------------------ world */
export function buildWorld(P) {
  const C = CONFIG, FH = C.FH;
  const N = Math.max(10, Math.round(FH / P.riser)), r = FH / N, n1 = Math.floor(N / 2), n2 = N - n1, T = C.tread, L = C.landing;
  const F1 = n1 * T, F2 = n2 * T, run = F1 + L + F2, x0 = C.stairX0, xTop = x0 + run;
  const w = P.stairWidth, zIn = C.stairZIn, zOut = zIn + w;
  const nL = Math.max(1, Math.floor(w / 0.7 + 1e-6)), lanes = [];
  const nDown = nL >= 2 ? Math.floor(nL / 2) : 0;
  for (let i = 0; i < nL; i++) lanes.push({ i, z: zIn + (i + 0.5) * w / nL, dir: nL === 1 ? 'both' : (i < nDown ? 'down' : 'up') });
  const sm = u => { const t = Math.min(1, Math.max(0, u / 0.3)); return t * t * (3 - 2 * t); };
  const height = s => {
    if (s <= 0) return 0; if (s >= run) return FH;
    if (s < F1) { const k = Math.floor(s / T), u = s / T - k; return r * (k + sm(u)); }
    if (s < F1 + L) return r * n1;
    const s2 = s - F1 - L, k = Math.floor(s2 / T), u = s2 / T - k; return r * (n1 + k + sm(u));
  };
  const avg = a => a.reduce((s, v) => s + v, 0) / a.length;
  const upZ = avg(lanes.filter(l => l.dir !== 'down').map(l => l.z)), downZ = avg(lanes.filter(l => l.dir !== 'up').map(l => l.z));
  const stair = { N, r, n1, n2, T, L, F1, F2, run, x0, xTop, w, zIn, zOut, nL, lanes, height, upZ, downZ, slope: Math.atan(r / T) * 180 / Math.PI };

  const Z = (id, name, f, x1, z1, x2, z2, kind, cap) => ({ id, name, f, x1, z1, x2, z2, kind, cap });
  const zones = [
    Z('entrance', '출입구', 0, 0.4, 9.0, 2.8, 10.8, 'entrance', 6),
    Z('toy1', '장난감 놀이', 0, 5.0, 8.3, 11.4, 10.7, 'toy', 10),
    Z('dine', '식사·활동 공간', 0, 7.0, 0.6, 15.4, 4.3, 'toy', 12),
    Z('rest1', '휴식 공간 1F', 0, 0.6, 0.6, 6.4, 4.3, 'rest', 8),
    Z('slide', '미끄럼틀', 0, 12.4, 7.0, 15.6, 10.7, 'slide', 6),
    Z('read', '독서 공간', 1, 0.6, 0.6, 4.6, 4.4, 'read', 8),
    Z('block', '블록 놀이', 1, 4.9, 0.6, 8.2, 4.4, 'toy', 8),
    Z('nurse', '보건실', 1, 8.5, 0.6, 9.9, 3.6, 'nurse', CONFIG.nurse.cap),
    Z('wc', '화장실', 1, 12.9, 0.6, 15.6, 3.6, 'wc', 4)
  ];
  const B = (f, x1, z1, x2, z2, h, kind, col, y0 = 0) => ({ f, x1, z1, x2, z2, h, kind, col, y0 });
  const tables = [[7.6, 1.3, 10.4, 1.9], [7.6, 2.9, 10.4, 3.5], [11.6, 1.3, 14.4, 1.9], [11.6, 2.9, 14.4, 3.5]];
  const furniture = [
    B(0, 0.08, 6.9, 0.5, 9.0, 1.0, 'cubby', 'W'),
    B(0, 6.3, 9.0, 7.6, 9.8, 0.45, 'table', 'W'), B(0, 9.4, 9.9, 10.5, 10.5, 0.5, 'toybox', 'Y'),
    B(0, 0.8, 0.35, 3.2, 0.9, 0.38, 'bench', 'W'),
    ...tables.map(t => B(0, t[0], t[1], t[2], t[3], 0.42, 'table', 'W')),
    B(0, 3.05, 4.6, 3.35, 4.95, FH - 0.22, 'column', 'W'), B(0, 8.0, 4.6, 8.3, 4.95, FH - 0.22, 'column', 'W'), B(0, 12.9, 4.6, 13.2, 4.95, FH - 0.22, 'column', 'W'), B(0, 15.6, 4.6, 15.9, 4.95, FH - 0.22, 'column', 'W'),
    B(0, 13.3, 5.0, 14.1, 8.7, 0.0, 'chute', 'Y'),
    B(1, 0.6, 0.06, 4.6, 0.45, 1.2, 'shelf', 'W'),
    B(1, 5.6, 1.4, 6.1, 1.9, 0.6, 'block', 'Y'), B(1, 7.0, 2.6, 7.4, 3.0, 0.9, 'block', 'L'), B(1, 6.4, 3.3, 6.8, 3.7, 0.4, 'block', 'W'),
    B(1, 12.95, 0.06, 13.01, 1.1, 1.1, 'stallwall', 'W'), B(1, 13.82, 0.06, 13.88, 1.1, 1.1, 'stallwall', 'W'), B(1, 14.69, 0.06, 14.75, 1.1, 1.1, 'stallwall', 'W'), B(1, 15.5, 0.06, 15.56, 1.1, 1.1, 'stallwall', 'W'),
    B(1, 15.05, 1.6, 15.55, 3.2, 0.55, 'sink', 'W'),
    B(1, 0, 4.94, xTop, 5.0, 0.9, 'rail', 'R'), B(1, C.platX2, 4.94, 13.3, 5.0, 0.9, 'rail', 'R'), B(1, 14.1, 4.94, 16, 5.0, 0.9, 'rail', 'R'),
    B(1, xTop, zOut, C.platX2, zOut + 0.05, 0.9, 'rail', 'R'), B(1, C.platX2 - 0.05, 5.0, C.platX2, zOut, 0.9, 'rail', 'R')
  ];
  const seats = [];
  for (const t of tables) for (const z of [t[1] - 0.36, t[3] + 0.36]) for (let x = t[0] + 0.3; x <= t[2] - 0.29; x += 0.55) seats.push({ f: 0, x, z });
  const qUpPts = [[x0 - 0.45, upZ], [1.35, upZ], [1.35, upZ + 0.55], [x0 - 0.45, upZ + 0.55], [x0 - 0.45, upZ + 1.1], [1.35, upZ + 1.1], [1.35, upZ + 1.65], [x0 - 0.45, upZ + 1.65]];
  const qx = xTop + 0.45;
  const qDownPts = [[qx, downZ], [qx, 4.55], [qx, 0.9], [qx + 0.6, 0.9], [qx + 0.6, 4.3], [qx + 1.2, 4.3], [qx + 1.2, 0.9]];
  const qSlidePts = [[C.slide.x, 4.55], [15.4, 4.55], [15.4, 3.85]];
  const stairArea = [{ f: 0, x1: 1.2, z1: zIn, x2: x0, z2: Math.min(8.2, zOut + 1.2) }, { f: 1, x1: xTop, z1: 2.6, x2: C.platX2, z2: zOut }];
  return { W: C.W, D: C.D, FH, stair, zones, furniture, seats, nurseSeats: C.nurse.spots, qUpPts, qDownPts, qSlidePts, stairArea, platform: { x1: xTop, x2: C.platX2, z1: 5.0, z2: zOut } };
}

/* ------------------------------------------------------------------ nav grid */
class Nav {
  constructor(world, f) {
    const C = CONFIG; this.G = C.G; this.cols = Math.round(C.W / C.G); this.rows = Math.ceil(C.D / C.G);
    this.blk = new Uint8Array(this.cols * this.rows);
    const st = world.stair, pl = world.platform;
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const x = (c + 0.5) * C.G, z = (r + 0.5) * C.G;
      let b = x < 0.25 || z < 0.25 || x > C.W - 0.25 || z > C.D - 0.25;
      if (f === 0) { if (x > st.x0 - 0.15 && x < st.xTop + 0.05 && z > st.zIn - 0.2 && z < st.zOut + 0.2) b = true; }
      else { const onMezz = z < C.mezzD - 0.2; const onPlat = x > pl.x1 - 0.05 && x < pl.x2 - 0.15 && z >= pl.z1 - 0.25 && z < pl.z2 - 0.18; if (!onMezz && !onPlat) b = true; }
      for (const o of world.furniture) {
        if (o.f !== f) continue;
        const pad = o.kind === 'rail' || o.kind === 'stallwall' ? 0.12 : 0.2;
        if (x > o.x1 - pad && x < o.x2 + pad && z > o.z1 - pad && z < o.z2 + pad) b = true;
      }
      this.blk[r * this.cols + c] = b ? 1 : 0;
    }
  }
  idx(x, z) { const c = Math.floor(x / this.G), r = Math.floor(z / this.G); return (c < 0 || r < 0 || c >= this.cols || r >= this.rows) ? -1 : r * this.cols + c; }
  isB(x, z) { const i = this.idx(x, z); return i < 0 || this.blk[i] === 1; }
  center(i) { return { x: (i % this.cols + 0.5) * this.G, z: (((i / this.cols) | 0) + 0.5) * this.G }; }
  nearFree(x, z) {
    const c0 = Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.G))), r0 = Math.max(0, Math.min(this.rows - 1, Math.floor(z / this.G)));
    for (let rad = 0; rad < 14; rad++) for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
      const c = c0 + dc, r = r0 + dr; if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
      if (!this.blk[r * this.cols + c]) return r * this.cols + c;
    }
    return -1;
  }
  los(ax, az, bx, bz) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.15); for (let i = 1; i < n; i++) { const t = i / n; if (this.isB(ax + (bx - ax) * t, az + (bz - az) * t)) return false; } return true; }
  path(sx, sz, gx, gz) {
    const s = this.nearFree(sx, sz), g = this.nearFree(gx, gz); if (s < 0 || g < 0) return null;
    const cols = this.cols, rows = this.rows, N = cols * rows, blk = this.blk;
    const gs = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N), hp = [];
    const push = (f, i) => { hp.push([f, i]); let k = hp.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (hp[p][0] <= hp[k][0]) break; const t = hp[p]; hp[p] = hp[k]; hp[k] = t; k = p; } };
    const pop = () => { const top = hp[0], e = hp.pop(); if (hp.length) { hp[0] = e; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < hp.length && hp[l][0] < hp[m][0]) m = l; if (r < hp.length && hp[r][0] < hp[m][0]) m = r; if (m === k) break; const t = hp[m]; hp[m] = hp[k]; hp[k] = t; k = m; } } return top; };
    const gc = g % cols, gr = (g / cols) | 0;
    const h = i => { const dx = Math.abs(i % cols - gc), dy = Math.abs(((i / cols) | 0) - gr); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    gs[s] = 0; push(h(s), s);
    while (hp.length) {
      const i = pop()[1]; if (i === g) break; if (closed[i]) continue; closed[i] = 1;
      const c = i % cols, r = (i / cols) | 0;
      for (let k = 0; k < 8; k++) {
        const dc = DC[k], dr = DR[k], nc = c + dc, nr = r + dr; if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const j = nr * cols + nc; if (blk[j] || closed[j]) continue;
        if (dc && dr && (blk[r * cols + nc] || blk[nr * cols + c])) continue;
        const ng = gs[i] + DW[k]; if (ng < gs[j]) { gs[j] = ng; from[j] = i; push(ng + h(j), j); }
      }
    }
    if (s !== g && from[g] < 0) return null;
    const cells = []; for (let i = g; i !== -1 && i !== s; i = from[i]) cells.push(i); cells.reverse();
    const pts = cells.map(i => this.center(i));
    if (!this.isB(gx, gz)) { if (pts.length) pts[pts.length - 1] = { x: gx, z: gz }; else pts.push({ x: gx, z: gz }); }
    else if (!pts.length) pts.push(this.center(g));
    const out = []; let cx = sx, cz = sz, k = 0;
    while (k < pts.length) { let far = k; for (let m = Math.min(pts.length - 1, k + 24); m > k; m--) { if (this.los(cx, cz, pts[m].x, pts[m].z)) { far = m; break; } } out.push(pts[far]); cx = pts[far].x; cz = pts[far].z; k = far + 1; }
    return out;
  }
}
const DC = [1, -1, 0, 0, 1, 1, -1, -1], DR = [0, 0, 1, -1, 1, -1, 1, -1], DW = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];

/* ------------------------------------------------------------------ queue */
class Queue {
  constructor(pts, spacing, nav) { this.nav = nav; this.pts = pts; this.sp = spacing; this.list = []; this.segs = []; let L = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); this.segs.push({ a: pts[i - 1], b: pts[i], L0: L, d }); L += d; } this.len = L; }
  slot(i) {
    const d = i * this.sp;
    if (d > this.len) { const e = this.pts[this.pts.length - 1], k = i - Math.floor(this.len / this.sp); const p = { x: e[0] + ((k % 3) - 1) * 0.45, z: e[1] + Math.floor(k / 3) * 0.45 * (Math.sign(e[1] - this.pts[this.pts.length - 2][1]) || 1) }; if (this.nav && this.nav.isB(p.x, p.z)) { const c = this.nav.center(this.nav.nearFree(p.x, p.z)); p.x = c.x + ((k % 2) - 0.5) * 0.2; p.z = c.z; } return p; }
    for (const s of this.segs) if (d <= s.L0 + s.d + 1e-6) { const t = (d - s.L0) / s.d; return { x: s.a[0] + (s.b[0] - s.a[0]) * t, z: s.a[1] + (s.b[1] - s.a[1]) * t }; }
    const e = this.pts[this.pts.length - 1]; return { x: e[0], z: e[1] };
  }
  remove(a) { const i = this.list.indexOf(a); if (i >= 0) this.list.splice(i, 1); }
}

/* ------------------------------------------------------------------ simulation */
export class Sim {
  constructor(params = {}) {
    this.P = { ...DEFAULTS, ...params, dist: { ...DEFAULTS.dist, ...(params.dist || {}) }, product: { ...DEFAULTS.product, ...(params.product || {}) } };
    this.reset();
  }
  set(key, value) {
    const P = this.P;
    if (key === 'dist') P.dist = { ...P.dist, ...value };
    else if (key === 'product') {
      const rebuild = (value.railSide && value.railSide !== P.product.railSide) || (value.handles && value.handles !== P.product.handles);
      P.product = { ...P.product, ...value }; if (rebuild) this.reset();
    }
    else if (key === 'stairWidth' || key === 'riser' || key === 'scenario' || key === 'seed') { P[key] = value; this.reset(); }
    else if (key === 'age') { P.age = value; const r = mulberry32(P.seed + 7); for (const a of this.agents) if (a.kind === 'kid') a.age = value === 'mix' ? 3 + Math.floor(r() * 4) : +value; }
    else P[key] = value;
  }
  reset() {
    const P = this.P;
    this.rng = mulberry32(P.seed);
    this.world = buildWorld(P);
    this.nav = [new Nav(this.world, 0), new Nav(this.world, 1)];
    this.rails = P.scenario === 'B' ? buildRails(this.world.stair, P.product) : [];
    this.qUp = new Queue(this.world.qUpPts, CONFIG.queueSpacing, this.nav[0]);
    this.qDown = new Queue(this.world.qDownPts, CONFIG.queueSpacing, this.nav[1]);
    this.qSlide = new Queue(this.world.qSlidePts, CONFIG.queueSpacing, this.nav[1]);
    this.hWait = { bottom: [], top: [] };
    this.agents = []; this.onStair = []; this.sliders = [];
    this.time = 0; this.uid = 0; this.spawnAcc = 0; this.sampleAcc = 0; this.histAcc = 0;
    this.flow = { dir: null, start: 0, yieldTo: null };
    this.ev = null; this.evLog = [];
    this.met = { waits: [], stairTimes: [], stairTimesH: [], stairTimesN: [], passes: [], up: 0, down: 0, encounters: 0, encKeys: new Set(), entries: 0,
      handleTries: 0, handleUses: 0, calls: 0, returns: 0, gaveUp: 0, handleWaits: [], handleTravel: 0, densSamples: [], slideDescents: 0, stairDescents: 0, onStairSamples: [] };
    // 안전 기록
    this.srng = mulberry32(P.seed ^ 0x5afe);
    this.marks = [];
    this.rescues = []; this.nurseUse = new Array(CONFIG.nurse.cap).fill(null); this.frozen = false;
    this.safe = { rescues: 0, respT: [], nurseVisits: 0, near: 0, falls: 0, nearSteps: {}, fallSteps: {}, riskSum: {}, riskN: {}, expTotal: 0, expFall: 0, dist: { none: 0, wall: 0, handle: 0 }, stairT: 0, twistT: 0, fallBlock: 0, trips: 0, tripsSafe: 0 };
    this.history = [];
    this.namePool = NAMES.slice();
    this.spots = this.makeSpots();
    const n0 = Math.round(P.childCount * 0.7);
    for (let i = 0; i < n0; i++) this.spawn(true);
    for (let i = 0; i < P.teachers; i++) this.spawnTeacher(true);
  }
  makeSpots() {
    const W = this.world, n0 = this.nav[0], n1 = this.nav[1], story = [], home = [];
    const C = { x: 2.6, z: 2.5 };
    for (let k = 0; k < 6; k++) { const r = 0.85 + 0.55 * k, n = Math.floor(6.283 * r / 0.52); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + k * 0.4, p = { f: 1, x: C.x + Math.cos(a) * r, z: C.z + Math.sin(a) * r }; if (!n1.isB(p.x, p.z) && p.z < 4.6) story.push(p); } }
    for (let z = 8.4; z <= 10.6; z += 0.55) for (let x = 0.8; x <= 4.6; x += 0.55) if (!n0.isB(x, z)) home.push({ f: 0, x, z });
    home.sort((a, b) => Math.hypot(a.x - 1.6, a.z - 10.2) - Math.hypot(b.x - 1.6, b.z - 10.2));
    return { lunch: W.seats.slice(), story, home, storyCenter: { f: 1, ...C }, lunchCenter: { f: 0, x: 11, z: 2.4 }, homeCenter: { f: 0, x: 1.6, z: 9.6 } };
  }

  /* ---------- helpers */
  rand(a, b) { return a + (b - a) * this.rng(); }
  pickName() { if (!this.namePool.length) this.namePool = NAMES.slice(); const i = Math.floor(this.rng() * this.namePool.length); return this.namePool.splice(i, 1)[0]; }
  zone(id) { return this.world.zones.find(z => z.id === id); }
  randIn(z) { const nav = this.nav[z.f]; for (let i = 0; i < 40; i++) { const p = { x: this.rand(z.x1 + 0.3, z.x2 - 0.3), z: this.rand(z.z1 + 0.3, z.z2 - 0.3) }; if (!nav.isB(p.x, p.z)) return p; } return nav.center(nav.nearFree((z.x1 + z.x2) / 2, (z.z1 + z.z2) / 2)); }
  inZone(a) { if (a.mode !== 'floor') return null; for (const z of this.world.zones) if (z.f === a.f && a.x > z.x1 && a.x < z.x2 && a.z > z.z1 && a.z < z.z2) return z; return null; }
  kids() { return this.agents.filter(a => a.kind === 'kid'); }

  newAgent(kind) {
    const T = kind === 'teacher';
    return { id: this.uid++, kind, name: T ? '' : this.pickName(), age: this.pickAge(), size: T ? 1 : this.rand(0.9, 1.06), spd: T ? this.rand(0.95, 1.05) : this.rand(0.85, 1.15),
      tone: TONES[Math.floor(this.rng() * TONES.length)], hair: HAIR[Math.floor(this.rng() * HAIR.length)],
      f: 0, x: 0, z: 0, y: 0, hd: Math.PI, mode: 'floor', state: 'spawn', plan: [], cur: null, path: null, pi: 0,
      journey: [], trail: [], trT: 0, up: 0, down: 0, slides: 0, dwell: {}, leader: null, follower: null, destZone: null, crowd: 1, avoiding: false,
      phase: this.rng() * 6, alpha: 1, leaving: false, gone: false, delay: 0, s: 0, lane: null, dir: null, ghost: 0,
      need: this.rand(...CONFIG.needEvery), handle: null, rail: null, wantHandle: false,
      pref: T ? null : this.makePrefs(), energy: this.rand(0.6, 1), recent: [], resume: null, doing: '' };
  }
  pickAge() { const g = this.P.age; return g === 'mix' ? 3 + Math.floor(this.rng() * 4) : +g; }
  makePrefs() { // 아이마다 다른 성격: 좋아하는 활동 하나는 특히 더 좋아함
    const p = {}; for (const k of PREF_KEYS) p[k] = this.rand(0.4, 1.6);
    p[PREF_KEYS[Math.floor(this.rng() * PREF_KEYS.length)]] *= 2.2; return p;
  }
  spawn(scatter) {
    const a = this.newAgent('kid');
    if (!scatter && this.rng() < 0.3) { const c = this.agents.filter(b => b.kind === 'kid' && !b.leader && !b.follower && !b.leaving && b.mode === 'floor'); if (c.length) { const L = c[Math.floor(this.rng() * c.length)]; a.leader = L; L.follower = a; } }
    if (scatter) {
      a.need = this.rand(30, CONFIG.needEvery[1]);
      const zs = this.world.zones.filter(z => ACTIVITIES[z.id] && z.id !== 'slide');
      const z = zs[Math.floor(this.rng() * zs.length)], p = this.spotIn(z), A = ACTIVITIES[z.id];
      a.f = z.f; a.x = p.x; a.z = p.z; a.y = z.f * CONFIG.FH; a.hd = this.rng() * 6.28;
      a.destZone = z.id; a.journey.push({ zone: 'entrance', t0: this.time, t1: this.time });
      this.startStep(a, { k: 'act', zone: z.id, act: A.act, dur: this.rand(5, A.dur[1]) });
    } else this.enterDoor(a);
    this.agents.push(a); return a;
  }
  enterDoor(a) { a.x = CONFIG.entrance.x + this.rand(-0.4, 0.4); a.z = CONFIG.entrance.zOut; a.alpha = 0; a.hd = Math.PI; a.cur = { k: 'enter', tx: a.x, tz: CONFIG.entrance.zIn }; }
  spawnTeacher(scatter) {
    const a = this.newAgent('teacher'), used = new Set(this.agents.filter(b => b.kind === 'teacher').map(b => b.role));
    let role = 0; while (used.has(role)) role++; a.role = role; a.name = TNAMES[role % TNAMES.length];
    if (scatter) { const f = TEACHER_ROLE[role % 5].f, nav = this.nav[f], p = nav.center(nav.nearFree(4 + role * 2.6, f ? 3.2 : 7.6)); a.f = f; a.x = p.x; a.z = p.z; a.y = f * CONFIG.FH; a.state = 'supervising'; a.t = this.rand(0, 3); }
    else this.enterDoor(a);
    this.agents.push(a);
  }

  /* ---------- planning */
  chooseNext(a) {
    a.cur = null; a.plan = [];
    if (a.kind === 'teacher') return this.planTeacher(a);
    if (a.leaving) return this.planLeave(a);
    if (this.ev && !a.evJoined) return this.joinEvent(a);
    if (a.need <= 0) return this.planZone(a, this.zone('wc'), 'wc');
    if (a.leader && (a.leader.gone || a.leader.leaving)) { a.leader.follower = null; a.leader = null; }
    if (a.leader && a.leader.destZone && ACTIVITIES[a.leader.destZone] && a.leader.destZone !== 'slide') {
      const z = this.zone(a.leader.destZone); return this.planZone(a, z, ACTIVITIES[z.id] ? ACTIVITIES[z.id].act : 'toy', true);
    }
    // 화장실 다녀온 뒤에는 하던 놀이로 돌아가는 경우가 많음
    if (a.resume && this.rng() < 0.7) { const r = a.resume; a.resume = null; const z = this.zone(r.zone); return this.planZone(a, z, ACTIVITIES[z.id].act, false, null, r.left); }
    a.resume = null;
    // 성격 × 기운 × 새로움 × 붐빔 × 층 이동 부담으로 다음 할 일을 고름
    const d = this.P.dist, cross = Math.max(0.02, d.stair / 100), base = { toy: d.toy, craft: d.toy * 0.8, block: d.toy * 0.8, read: d.read, rest: d.rest, slide: d.slide };
    const E = a.energy, cand = [];
    for (const z of this.world.zones) {
      const A = ACTIVITIES[z.id]; if (!A) continue;
      let w = Math.max(0, base[A.pref]) / 20 * a.pref[A.pref];
      if (A.pref === 'rest') w *= 0.15 + 3 * (1 - E) * (1 - E);
      else if (A.pref === 'slide' || A.pref === 'toy') w *= 0.3 + E;
      else if (A.pref === 'read') w *= 0.6 + 0.8 * (1 - E);
      const ri = a.recent.indexOf(z.id); if (ri === 0) w *= 0.08; else if (ri === 1) w *= 0.35; else if (ri === 2) w *= 0.7;
      if (z.id !== 'slide') w *= Math.max(0.05, 1 - (this.zc ? this.zc[z.id] || 0 : 0) / z.cap);
      const startF = z.id === 'slide' ? 1 : z.f;
      if (startF !== a.f) w *= cross;
      if (w > 0) cand.push([z, w]);
    }
    let tot = cand.reduce((t, c) => t + c[1], 0), r = this.rng() * tot, pick = cand[0] ? cand[0][0] : this.zone('toy1');
    for (const [z, w] of cand) { if (r < w) { pick = z; break; } r -= w; }
    if (pick.id === 'slide') return this.planSlide(a);
    return this.planZone(a, pick, ACTIVITIES[pick.id].act);
  }
  spotIn(z) { // 만들기 활동은 식탁 의자에, 나머지는 공간 안 빈 곳에
    if (z.id === 'dine') { const free = this.world.seats.filter(p => !this.agents.some(b => b.cur && b.cur.k === 'act' && Math.hypot(b.x - p.x, b.z - p.z) < 0.3)); if (free.length) { const p = free[Math.floor(this.rng() * free.length)]; return { x: p.x, z: p.z }; } }
    return this.randIn(z);
  }
  planZone(a, z, act, follow = false, spot = null, dur = null) {
    a.destZone = z.id;
    if (z.f !== a.f) a.plan.push({ k: 'stair', dir: z.f > a.f ? 'up' : 'down' });
    const p = spot || (a.kind === 'kid' ? this.spotIn(z) : this.randIn(z)), A = ACTIVITIES[z.id];
    a.plan.push({ k: 'goto', f: z.f, x: p.x, z: p.z });
    a.plan.push({ k: 'act', zone: z.id, act, dur: dur != null ? dur : act === 'event' ? 1e9 : act === 'sup' ? this.rand(6, 12) : A && act === A.act ? this.rand(...A.dur) : this.rand(...CONFIG.actDur[act]), follow });
  }
  planSlide(a) { a.destZone = 'slide'; a.energy = Math.max(0, a.energy - 0.08); if (a.f === 0) a.plan.push({ k: 'stair', dir: 'up' }); a.plan.push({ k: 'slide' }); a.plan.push({ k: 'act', zone: 'slide', act: 'toy', dur: this.rand(...CONFIG.actDur.slideStay) }); }
  planLeave(a) { a.destZone = 'entrance'; if (a.f === 1) a.plan.push({ k: 'stair', dir: 'down' }); a.plan.push({ k: 'goto', f: 0, x: CONFIG.entrance.x + this.rand(-0.3, 0.3), z: CONFIG.entrance.zIn }); a.plan.push({ k: 'exit' }); }
  planTeacher(a) {
    if (a.leaving) return this.planLeave(a);
    const role = TEACHER_ROLE[a.role % 5], ev = this.ev;
    if (ev && a.role === 0) { const c = this.spots[ev.type + 'Center']; return this.planZone(a, this.zone(EVENTS[ev.type].zone), 'sup', false, freeNear(this.nav[c.f], c.x, c.z + 0.3, this.rng)); }
    if (role.stair) { const S = this.world.stair, z = this.zone('toy1'); return this.planZone(a, { ...z, f: 0, id: 'toy1' }, 'sup', false, { x: S.x0 + 0.7, z: Math.min(7.9, S.zOut + 0.55) }); }
    const zs = this.world.zones.filter(z => z.f === role.f && z.kind !== 'wc' && z.kind !== 'entrance' && z.kind !== 'nurse');
    let z = zs[Math.floor(this.rng() * zs.length)];
    if (this.rng() < 0.65 && this.zc) { let m = -1; for (const q of zs) if ((this.zc[q.id] || 0) > m) { m = this.zc[q.id] || 0; z = q; } }
    const p = { x: this.rand(z.x1 + 0.2, z.x2 - 0.2), z: z.f === 1 ? Math.min(4.5, z.z2 + 0.1) : z.z2 + 0.35 };
    return this.planZone(a, z, 'sup', false, this.nav[z.f].isB(p.x, p.z) ? freeNear(this.nav[z.f], p.x, p.z, this.rng) : p);
  }

  /* ---------- events (점심시간, 이야기 시간, 하원 준비) */
  startEvent(type) {
    if (this.ev && this.ev.type === type) return this.endEvent();
    if (this.ev) this.endEvent();
    const E = EVENTS[type];
    this.ev = { type, name: E.name, phase: 'gather', t0: this.time, hold: E.hold, holdT: E.hold, free: this.spots[type].slice(), joined: 0, arrived: 0, gatherTime: null,
      near: 0, falls: 0, peakOnStair: 0, peakQueue: 0, moments: [], fb0: this.safe.fallBlock, unsupT: 0, crowdT: 0 };
    for (const a of this.agents) if (a.kind === 'kid' && !a.leaving) { a.evSpot = null; a.evType = null; this.joinEvent(a); }
    for (const a of this.agents) if (a.kind === 'teacher' && a.role === 0 && !a.resc) { this.endStepSilently(a); this.chooseNext(a); }
  }
  joinEvent(a) {
    const ev = this.ev; if (!ev || a.evJoined || a.injured) return;
    const st = a.cur;
    if (a.mode !== 'floor' || (st && (st.k === 'enter' || st.k === 'exit' || (st.k === 'slide' && st.ph === 'slide')))) { a.pendingEvent = true; return; }
    a.evJoined = true; a.evArr = false; ev.joined++;
    this.cancelStep(a);
    const E = EVENTS[ev.type], z = this.zone(E.zone);
    let best = -1, bd = 1e9; ev.free.forEach((s, i) => { const d = Math.hypot(s.x - a.x, s.z - a.z) + (s.f !== a.f ? 20 : 0); if (d < bd) { bd = d; best = i; } });
    const spot = best >= 0 ? ev.free.splice(best, 1)[0] : this.randIn(z);
    a.plan = []; this.planZone(a, z, 'event', false, spot); a.evSpot = spot; a.evType = ev.type;
  }
  teleportAgent(a, f, x, z, keepActivity = false) {
    const keep = keepActivity && a.cur && a.cur.k === 'act';
    if (a.cur && !keep) this.cancelStep(a);
    this.onStair = this.onStair.filter(b => b !== a);
    this.sliders = this.sliders.filter(b => b !== a);
    this.qUp.remove(a); this.qDown.remove(a); this.qSlide.remove(a);
    for (const end of Object.keys(this.hWait)) this.hWait[end] = this.hWait[end].filter(b => b !== a);
    if (a.handle) this.releaseHandle(a);
    a.mode = 'floor'; a.f = f; a.x = x; a.z = z; a.y = f * CONFIG.FH;
    a.lane = null; a.dir = null; a.sup = null; a.twist = 0; a.wob = 0; a.fall = 0;
    a.path = null; a.pi = 0; a.stuck = 0; a.delay = 0; a.ghost = 0; a.stopped = false; a.waitKind = null;
    if (!keep) { a.cur = null; a.plan = []; a.state = 'walking'; }
  }
  skipRescueToNurse(r) {
    const k = r.kid, oldPhase = r.ph, N = CONFIG.nurse;
    let slot = k.nurseSpot != null && this.nurseUse[k.nurseSpot] === k ? k.nurseSpot : -1;
    if (slot < 0 && k.nurseSpot != null) { if (this.nurseUse[k.nurseSpot] === k) this.nurseUse[k.nurseSpot] = null; k.nurseSpot = null; }
    if (slot < 0) slot = this.nurseUse.indexOf(null);
    const act = slot >= 0 ? 'treat' : 'nwait';
    const spot = slot >= 0 ? { x: N.spots[slot][0], z: N.spots[slot][1] }
      : N.wait[this.rescues.filter(q => q !== r && q.ph === 'nwait').length % N.wait.length];
    if (!['treat', 'nwait'].includes(oldPhase)) this.safe.nurseVisits++;
    if (slot >= 0) { this.nurseUse[slot] = k; k.nurseSpot = slot; }
    else k.nurseSpot = null;
    const keepActivity = k.cur && k.cur.k === 'act' && k.cur.act === act;
    this.teleportAgent(k, 1, spot.x, spot.z, keepActivity);
    k.destZone = 'nurse'; k.injured = true; k.resc = r;
    r.ph = act; r.teacher = null;
    if (!keepActivity) this.startStep(k, { k: 'act', zone: 'nurse', act, dur: act === 'treat' ? this.rand(...N.treat) : 1e9 });
    const t = this.agents.find(a => a.kind === 'teacher' && a.resc === r);
    if (t) {
      const p = freeNear(this.nav[1], spot.x, spot.z + 0.55, this.rng);
      this.teleportAgent(t, 1, p.x, p.z);
      t.resc = null; t.stairWatch = false; t.doing = '';
      this.chooseNext(t);
    }
  }
  skipEvent() {
    const ev = this.ev;
    if (!ev) return false;
    const zone = this.zone(EVENTS[ev.type].zone);
    ev.peakOnStair = Math.max(ev.peakOnStair, this.onStair.filter(a => a.kind === 'kid').length);
    ev.peakQueue = Math.max(ev.peakQueue, this.agents.filter(a => a.kind === 'kid' && (a.state === 'waiting' || a.state === 'grabbing')).length);
    ev.joined = 0; ev.arrived = 0;
    for (const a of this.agents) {
      if (a.kind !== 'kid' || a.leaving || a.gone) continue;
      if (a.injured && a.resc) { this.skipRescueToNurse(a.resc); continue; }
      const spot = a.evType === ev.type && a.evSpot ? a.evSpot : (ev.free.shift() || this.randIn(zone));
      this.teleportAgent(a, spot.f == null ? zone.f : spot.f, spot.x, spot.z);
      a.destZone = zone.id; a.evSpot = spot; a.evType = ev.type;
      a.evJoined = true; a.evArr = false; a.pendingEvent = false; ev.joined++;
      this.startStep(a, { k: 'act', zone: zone.id, act: 'event', dur: 1e9 });
    }
    ev.gatherTime = Math.max(0, this.time - ev.t0); ev.phase = 'hold'; ev.holdT = 0; ev.skipped = true;
    this.endEvent();
    return true;
  }
  cancelStep(a) {
    const st = a.cur;
    if (st && st.k === 'stair') { st.q.remove(a); for (const e in this.hWait) { const i = this.hWait[e].indexOf(a); if (i >= 0) this.hWait[e].splice(i, 1); } if (a.handle) { this.releaseHandle(a); } if (st.called) st.called.h.caller = null; }
    if (st && st.k === 'slide') this.qSlide.remove(a);
    this.endStepSilently(a);
  }
  endEvent() {
    const ev = this.ev; if (!ev) return;
    this.evLog.push({ type: ev.type, name: ev.name, gatherTime: ev.gatherTime, joined: ev.joined, arrived: ev.arrived,
      near: ev.near, falls: ev.falls, peakOnStair: ev.peakOnStair, peakQueue: ev.peakQueue, dur: this.time - ev.t0,
      stopT: this.safe.fallBlock - ev.fb0, unsupT: ev.unsupT, crowdT: ev.crowdT, moments: ev.moments.slice(), skipped: !!ev.skipped });
    const skipped = ev.skipped;
    this.ev = null;
    for (const a of this.agents) { a.evJoined = false; a.pendingEvent = false; if (a.cur && a.cur.k === 'act' && a.cur.act === 'event') { a.cur.t = skipped ? 4 : 0; a.delay = skipped ? 4 : this.rand(0, 2); } }
    for (const a of this.agents) if (a.kind === 'teacher' && a.role === 0 && !a.resc) { this.endStepSilently(a); this.chooseNext(a); }
  }
  eventTick(dt) {
    const ev = this.ev; if (!ev) return;
    const onStair = this.onStair.filter(a => a.kind === 'kid').length;
    const queue = this.agents.filter(a => a.kind === 'kid' && (a.state === 'waiting' || a.state === 'grabbing')).length;
    ev.peakOnStair = Math.max(ev.peakOnStair, onStair);
    ev.peakQueue = Math.max(ev.peakQueue, queue);
    ev.unsupT += this.onStair.filter(a => a.kind === 'kid' && a.sup === 'none').length * dt;   // 아무것도 안 잡고 계단에 있던 아이 × 시간 (명·초)
    if (onStair >= 6) ev.crowdT += dt;                                                          // 계단 위 아이 6명 이상 = 붐빔
    if (ev.phase === 'gather') { if ((ev.joined > 0 && ev.arrived >= ev.joined) || this.time - ev.t0 > 180) { ev.phase = 'hold'; ev.gatherTime = this.time - ev.t0; } }
    else { ev.holdT -= dt; if (ev.holdT <= 0) this.endEvent(); }
  }

  /* ---------- step lifecycle */
  startStep(a, st) {
    a.cur = st;
    if (st.k === 'goto') { this.setPath(a, st.x, st.z); a.state = a.leaving ? 'leaving' : 'walking'; }
    else if (st.k === 'act') {
      st.t = st.dur; st.mt = this.rand(1, 4); st.home = { x: a.x, z: a.z };
      const ev = this.ev;
      a.state = st.act === 'craft' ? 'crafting' : st.act === 'read' ? 'reading' : st.act === 'rest' ? 'idle' : st.act === 'wc' ? 'restroom' : st.act === 'sup' ? 'supervising' : st.act === 'treat' ? 'treated' : st.act === 'care' ? 'treating' : st.act === 'nwait' ? 'nwait'
        : st.act === 'event' ? ({ eat: 'eating', listen: 'listening', line: 'lining' })[EVENTS[ev ? ev.type : 'home'].act] : 'playing';
      if (st.act === 'event' && ev && !a.evArr) { a.evArr = true; ev.arrived++; }
      if (st.act === 'event' && ev) { const c = this.spots[ev.type + 'Center']; a.hd = Math.atan2(c.x - a.x, c.z - a.z); }
      if (a.kind === 'kid') { a.journey.push({ zone: st.act === 'event' ? 'ev:' + (ev ? ev.type : '') : st.zone, t0: this.time, t1: null }); a.lastZone = st.zone;
        const A = ACTIVITIES[st.zone]; a.doing = st.act === 'wc' ? '화장실 다녀오기' : st.act === 'treat' ? '보건실에서 치료 받기' : st.act === 'nwait' ? '보건실 자리 기다리기' : A && st.act === A.act ? A.doing[Math.floor(this.rng() * A.doing.length)] : '';
        if (A && st.act === A.act && a.recent[0] !== st.zone) { a.recent.unshift(st.zone); a.recent.length = Math.min(a.recent.length, 3); } }
    }
    else if (st.k === 'stair') { st.q = st.dir === 'up' ? this.qUp : this.qDown; st.ph = 'approach'; st.retarget = 0; a.state = a.leaving ? 'leaving' : 'walking'; st.hd = false; this.retargetQueue(a, st); }
    else if (st.k === 'slide') { st.ph = 'approach'; st.retarget = 0; a.state = 'walking'; this.retargetSlide(a, st); }
    else if (st.k === 'exit') { a.state = 'leaving'; st.tx = a.x; st.tz = CONFIG.entrance.zOut + 0.3; }
  }
  closeJourney(a) { const st = a.cur; if (st && st.k === 'act') { if (st.act === 'wc') a.need = this.rand(...CONFIG.needEvery); if (st.act === 'treat') this.endTreatment(a);
      const A = ACTIVITIES[st.zone]; if (a.kind === 'kid' && A && st.act === A.act) { a.energy = Math.min(1, Math.max(0, a.energy + A.energy * (st.dur - Math.max(0, st.t)) / 60)); if (a.need <= 0 && st.t > 15) a.resume = { zone: st.zone, left: st.t }; }
      a.doing = ''; const j = a.journey[a.journey.length - 1]; if (j && j.t1 === null) { j.t1 = this.time; a.dwell[j.zone] = (a.dwell[j.zone] || 0) + (j.t1 - j.t0); } } }
  endStep(a) { this.closeJourney(a); a.cur = null; if (a.pendingEvent && this.ev) { a.pendingEvent = false; this.joinEvent(a); if (a.cur || a.plan.length) return; } if (a.plan.length) this.startStep(a, a.plan.shift()); else if (!a.gone) this.chooseNext(a); }
  endStepSilently(a) { this.closeJourney(a); a.cur = null; a.plan = []; }
  setPath(a, x, z) { const p = this.nav[a.f].path(a.x, a.z, x, z); a.path = p && p.length ? p : [{ x, z }]; a.pi = 0; a.stuck = 0; }
  retargetQueue(a, st) { const t = st.q.slot(st.q.list.length); st.tx = t.x; st.tz = t.z; this.setPath(a, t.x, t.z); }
  retargetSlide(a, st) { const t = this.qSlide.slot(this.qSlide.list.length); st.tx = t.x; st.tz = t.z; this.setPath(a, t.x, t.z); }

  /* ---------- movement on floor */
  walk(a, dt, mult = 1) {
    if (!a.path || a.pi >= a.path.length) return true;
    const tg = a.path[a.pi], dx = tg.x - a.x, dz = tg.z - a.z, d = Math.hypot(dx, dz);
    this.face(a, Math.atan2(dx, dz), dt);
    const turnSlow = Math.max(0.35, 1 - Math.abs(a.turnErr || 0) / 2);
    const L = a.spd * this.P.walkSpeed * (a.kind === 'teacher' ? 1.05 : 1) * a.crowd * turnSlow * mult * dt;
    if (d <= L + 1e-4) { a.x = tg.x; a.z = tg.z; a.pi++; a.phase += d * 7; return a.pi >= a.path.length; }
    const nav = this.nav[a.f]; let nx = a.x + dx / d * L, nz = a.z + dz / d * L;
    if (!nav.isB(a.x, a.z) && nav.isB(nx, nz)) { if (!nav.isB(nx, a.z)) nz = a.z; else if (!nav.isB(a.x, nz)) nx = a.x; else { nx = a.x; nz = a.z; } }
    const m = Math.hypot(nx - a.x, nz - a.z); a.x = nx; a.z = nz; a.phase += m * 7;
    if (m < L * 0.25) { a.stuck = (a.stuck || 0) + dt; if (a.stuck > 1.5) { a.stuck = 0; const g = a.path[a.path.length - 1]; const p = nav.path(a.x, a.z, g.x, g.z); if (p && p.length) { a.path = p; a.pi = 0; } else { a.pi = a.path.length; return true; } } }
    else a.stuck = 0;
    return false;
  }
  straight(a, tx, tz, dt, speed) {
    const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
    if (d < 0.03) return true;
    if (d > 0.08) this.face(a, Math.atan2(dx, dz), dt);
    const L = speed * dt; if (d <= L) { a.x = tx; a.z = tz; a.phase += d * 7; return true; }
    a.x += dx / d * L; a.z += dz / d * L; a.phase += L * 7; return false;
  }
  face(a, target, dt) { let e = target - a.hd; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; a.turnErr = e; a.hd += e * Math.min(1, dt * 7); }

  /* ---------- 손잡이 레일 (제품) */
  railsFor(dir) { return this.rails.filter(r => r.dirs.includes(dir)); }
  findCallable(dir, end) {
    const S = this.world.stair, target = endS(S, end);
    let best = null, bd = 1e9;
    for (const r of this.railsFor(dir)) for (const h of r.handles) {
      if (h.state !== 'park' || h.end === end || h.slot !== 0) continue;
      const lo = Math.min(h.s, target), hi = Math.max(h.s, target);
      if (r.handles.some(o => o !== h && o.state === 'move' && o.target !== end && o.s > lo && o.s < hi)) continue;
      const d = Math.abs(h.s - target); if (d < bd) { bd = d; best = { r, h }; }
    }
    return best;
  }
  releaseHandle(a) { const h = a.handle; if (!h) return; h.state = 'park'; h.holder = null; h.end = h.s < this.world.stair.run / 2 ? 'bottom' : 'top'; h.s = endS(this.world.stair, h.end) + (h.end === 'bottom' ? 0.001 : -0.001); restack(a.rail, this.world.stair); a.handle = null; a.rail = null; }
  atEnd(o, end, tgt) { return (o.state === 'park' && o.end === end) || (o.state === 'grab' && Math.abs(o.s - tgt) < 0.6); }
  railTick(dt) {
    const S = this.world.stair, P = this.P.product;
    for (const r of this.rails) {
      let changed = false;
      for (const h of r.handles) {
        if (h.state === 'held') { const a = h.holder; if (!a || a.gone) { h.state = 'park'; h.holder = null; h.end = h.s < S.run / 2 ? 'bottom' : 'top'; changed = true; continue; } h.s = a.s + HANDLE.lead * (a.dir === 'up' ? 1 : -1); }
        else if (h.state === 'move') {
          const tgt = endS(S, h.target), sg = Math.sign(tgt - h.s); let ns = h.s + sg * P.callSpeed * dt, arrived = sg === 0 || (sg > 0 ? ns >= tgt : ns <= tgt);
          for (const o of r.handles) { if (o === h || o.state === 'held' || (o.state === 'grab' && !this.atEnd(o, h.target, tgt))) continue; if (sg > 0 && o.s > h.s && ns > o.s - HANDLE.gap) { if (this.atEnd(o, h.target, tgt)) arrived = true; else ns = o.s - HANDLE.gap; } if (sg < 0 && o.s < h.s && ns < o.s + HANDLE.gap) { if (this.atEnd(o, h.target, tgt)) arrived = true; else ns = o.s + HANDLE.gap; } }
          if (arrived) { h.state = 'park'; h.end = h.target; h.target = null; this.met.handleTravel += Math.abs(tgt - h.s); h.s = tgt + (h.end === 'bottom' ? 0.001 : -0.001); changed = true; }
          else { this.met.handleTravel += Math.abs(ns - h.s); h.s = ns; }
        }
      }
      restack(r, S);
    }
  }

  /* ---------- stair */
  laneOK(l, dir) {
    const S = this.world.stair;
    if (this.frozen || this.onStair.length >= this.P.stairCap) return false;   // 넘어진 아이가 계단에 있으면 아무도 새로 오르지 않음
    if (l.dir !== 'both' && l.dir !== dir) return false;
    if (S.nL === 1) { if (this.onStair.some(b => b.dir !== dir)) return false; if (this.flow.yieldTo && this.flow.yieldTo !== dir) return false; }
    const entryS = dir === 'up' ? 0 : S.run;
    for (const b of this.onStair) if (b.lane === l && b.dir === dir && Math.abs(b.s - entryS) < CONFIG.gapMin) return false;
    return true;
  }
  stairLaneFor(dir) {
    const S = this.world.stair, entryS = dir === 'up' ? 0 : S.run; let best = null, bg = -1;
    for (const l of S.lanes) { if (!this.laneOK(l, dir)) continue; let g = 99; for (const b of this.onStair) if (b.lane === l && b.dir === dir) g = Math.min(g, Math.abs(b.s - entryS)); if (g > bg) { bg = g; best = l; } }
    return best;
  }
  enterStair(a, st, lane) {
    const S = this.world.stair;
    st.q.remove(a); if (a.kind === 'kid') this.met.waits.push(this.time - st.qJoin);
    a.mode = 'stair'; a.dir = st.dir; a.lane = lane; a.s = st.dir === 'up' ? Math.min(0, a.x - S.x0) : Math.max(S.run, a.x - S.x0); a.stairT0 = this.time;
    a.state = st.dir === 'up' ? 'climbing' : 'descending'; a.waitKind = null;
    if (a.handle) a.handle.state = 'held';
    this.assignSupport(a);
    this.onStair.push(a); if (a.kind === 'kid') this.met.entries++;
    if (S.nL === 1 && this.flow.dir !== st.dir) { this.flow.dir = st.dir; this.flow.start = this.time; this.flow.yieldTo = null; }
    st.ph = 'onstair';
    if (a.kind === 'kid') a.journey.push({ zone: 'stair', dir: st.dir, handle: !!a.handle, t0: this.time, t1: null });
  }
  // 계단에 오를 때 손으로 무엇을 잡고 갈지 정함
  assignSupport(a) {
    const S = this.world.stair; a.wob = 0; a.fall = 0; a.prevV = 0; a.wasHold = false; a.stepK = stepKey(S, a.s); a.twSide = 0; a.twist = 0; a.tripStumble = false;
    if (a.kind !== 'kid') { a.sup = 'wall'; return; }
    if (a.handle) { a.sup = 'handle'; return; }
    const railed = new Set(this.rails.map(r => r.side)), sides = [];
    if (a.lane.i === 0 && !railed.has('inner')) sides.push(-1);
    if (a.lane.i === S.nL - 1 && !railed.has('outer')) sides.push(1);
    if (sides.length && this.srng() < SAFETY.wallReach[a.age]) { a.sup = 'wall'; a.twSide = sides[Math.floor(this.srng() * sides.length)]; a.twist = SAFETY.twistWall[0] + this.srng() * (SAFETY.twistWall[1] - SAFETY.twistWall[0]); }
    else a.sup = 'none';
  }
  // 휘청임 판정
  rollStumble(a, extra, lg) {
    const S = this.world.stair, k = a.stepK;
    const p = SAFETY.base * SAFETY.support[a.sup] * SAFETY.age[a.age] * (a.dir === 'down' ? SAFETY.down : 1) * (lg < 0.75 ? SAFETY.crowd : 1) * (a.avoiding ? SAFETY.pass : 1) * (isEdgeStep(S, k) ? SAFETY.edge : 1) * extra;
    const sf = this.safe; sf.riskSum[k] = (sf.riskSum[k] || 0) + p; sf.expTotal += p; sf.expFall += p * (1 - SAFETY.recover[a.sup]); if (extra === 1) sf.riskN[k] = (sf.riskN[k] || 0) + 1;   // 예상 위험(확률 합) — 히트맵과 순위에 씀
    a._lg = lg; if (this.srng() < p) this.stumble(a, this.srng() > SAFETY.recover[a.sup]);
  }
  stumble(a, fall) {
    const k = a.stepK, sf = this.safe;
    if (this.ev && !this._forced) {
      if (fall) this.ev.falls++;
      else this.ev.near++;
      if (this.ev.moments.length < 40) this.ev.moments.push({   // 위험했던 순간: 언제·어디서·어떤 상황이었는지
        t: this.time - this.ev.t0, fall: !!fall, kind: fall ? '넘어짐' : '휘청임', phase: this.ev.phase,
        name: a.name, step: k != null ? stepName(this.world.stair, k) : '', dir: a.dir, sup: a.sup, crowd: a._lg != null && a._lg < 0.75, pass: !!a.avoiding,
        onStair: this.onStair.filter(b => b.kind === 'kid').length
      });
    }
    if (fall) { a.fall = SAFETY.fallTime; a.wob = 0; sf.falls++; sf.fallSteps[k] = (sf.fallSteps[k] || 0) + 1; if (a.kind === 'kid' && a.mode === 'stair' && !a.resc) this.startRescue(a); }
    else { a.wob = SAFETY.wobbleTime; sf.near++; sf.nearSteps[k] = (sf.nearSteps[k] || 0) + 1; }
    a.tripStumble = true; a.stumbles = (a.stumbles || 0) + 1;
    this.marks.push({ x: a.x, z: a.z, y: a.y, kind: fall ? 'fall' : 'near', t: this.time, k, id: a.id });
  }
  // '넘어짐 재현': 계단 위 아이 한 명을 일부러 휘청이게 함. 손잡이를 잡은 아이는 버티고, 아니면 넘어짐
  forceStumble() {
    const S = this.world.stair, c = this.onStair.filter(a => a.kind === 'kid' && !a.resc && !a.wob && !a.fall && a.s > 0.8 && a.s < S.run - 0.8);
    if (!c.length) return null;
    c.sort((p, q) => (q.dir === 'down') - (p.dir === 'down') || Math.abs(p.s - S.run / 2) - Math.abs(q.s - S.run / 2));
    const a = c[0]; this._forced = true; this.stumble(a, a.sup !== 'handle'); this._forced = false; return a;   // 재현은 이벤트 기록에서 뺌
  }
  exitStair(a) {
    const S = this.world.stair;
    this.onStair.splice(this.onStair.indexOf(a), 1);
    const up = a.dir === 'up';
    a.mode = 'floor'; a.f = up ? 1 : 0; a.y = up ? CONFIG.FH : 0;
    const tt = this.time - a.stairT0, withH = !!a.handle;
    if (a.handle) { const h = a.handle, arr = up ? 'top' : 'bottom'; h.holder = null; if (h.home && h.home !== arr) { h.state = 'move'; h.target = h.home; h.caller = null; this.met.returns++; } else { h.state = 'park'; h.end = arr; h.s = endS(S, arr) + (up ? -0.001 : 0.001); } restack(a.rail, S); a.handle = null; a.rail = null; }
    if (a.kind === 'kid') {
      this.met.stairTimes.push(tt); (withH ? this.met.stairTimesH : this.met.stairTimesN).push(tt); this.met.passes.push(this.time);
      if (withH) this.met.handleUses++;
      this.safe.trips++; if (!a.tripStumble) this.safe.tripsSafe++;
      if (up) { this.met.up++; a.up++; } else { this.met.down++; a.down++; this.met.stairDescents++; }
      const j = a.journey[a.journey.length - 1]; if (j && j.zone === 'stair') j.t1 = this.time;
    }
    a.lane = null; a.dir = null; a.ghost = 1.2; a.wantHandle = false; a.sup = null; a.twist = 0; a.wob = 0; a.fall = 0;
    this.endStep(a);
  }
  // 계단 지키기: 아이가 한 명이라도 계단을 쓰는 동안(줄 서기 포함) 선생님 한 명이 계단을 바라보며 서 있음
  //  1층: 출입구 앞 네모난 가구(신발장) 옆, 내려오는 아이들이 바라보는 쪽에서 계단을 마주 봄
  //  2층: 계단 맨 끝 참 끝쪽, 올라오는 아이들을 바로 앞에서 마주 봄
  //  선생님이 있는 층의 자리로 가므로 지키러 가느라 계단을 오르내리지 않음. 계단이 4초 동안 비면 원래 하던 일로 돌아감
  watchSpots() {
    if (this._watch) return this._watch;
    const S = this.world.stair, fix = (f, x, z) => { const n = this.nav[f]; return n.isB(x, z) ? n.center(n.nearFree(x, z)) : { x, z }; };
    const b = fix(0, 0.9, 5.95), t = fix(1, CONFIG.platX2 - 0.5, Math.min(S.upZ, S.zOut - 0.4));
    return (this._watch = [{ f: 0, ...b, hd: Math.PI / 2, where: '1층 계단 앞' }, { f: 1, ...t, hd: -Math.PI / 2, where: '2층 계단 끝' }]);
  }
  maintainStairWatch(dt) {
    const busy = this.onStair.some(a => a.kind === 'kid') || this.qUp.list.some(a => a.kind === 'kid') || this.qDown.list.some(a => a.kind === 'kid');
    this.watchIdle = busy ? 0 : (this.watchIdle || 0) + dt;
    const ts = this.agents.filter(a => a.kind === 'teacher');
    let watcher = ts.find(a => a.stairWatch && !a.leaving && !a.resc);
    for (const t of ts) if (t.stairWatch && (t !== watcher)) { t.stairWatch = false; if (t.cur && t.cur.k === 'watch') { this.endStepSilently(t); this.chooseNext(t); } }
    if (!busy) {
      if (watcher && this.watchIdle > 4) { watcher.stairWatch = false; if (watcher.cur && watcher.cur.k === 'watch') { this.endStepSilently(watcher); this.chooseNext(watcher); } }
      return;
    }
    const spots = this.watchSpots();
    if (!watcher) {
      const ok = a => !a.leaving && !a.resc && a.mode === 'floor' && !(a.cur && (a.cur.k === 'enter' || a.cur.k === 'exit'));
      const cost = a => { const sp = spots[a.f]; return Math.hypot(a.x - sp.x, a.z - sp.z) + (TEACHER_ROLE[a.role % 5].stair ? -100 : 0) + (this.ev && a.role === 0 ? 50 : 0); };
      watcher = ts.filter(ok).sort((p, q) => cost(p) - cost(q))[0];
      if (!watcher) return;
      watcher.stairWatch = true; this.cancelStep(watcher); watcher.plan = [];
    }
    if (watcher.mode !== 'floor') return;
    if (!watcher.cur || watcher.cur.k !== 'watch') {
      const sp = spots[watcher.f]; this.endStepSilently(watcher);
      watcher.cur = { k: 'watch', tx: sp.x, tz: sp.z, hd: sp.hd, where: sp.where }; watcher.doing = '계단 지켜보기 · ' + sp.where;
      this.setPath(watcher, sp.x, sp.z); watcher.state = 'walking';
    }
  }
  stairTick(dt) {
    const S = this.world.stair, P = this.P, gap = CONFIG.gapMin;
    this.maintainStairWatch(dt);
    if (S.nL === 1) {
      if (!this.onStair.length) { this.flow.dir = null; this.flow.yieldTo = null; }
      else if (!this.flow.yieldTo) { const opp = this.flow.dir === 'up' ? this.qDown : this.qUp, h = opp.list[0]; if (h && h.cur && h.cur.ph === 'queue' && this.time - h.cur.qJoin > 8 && this.time - this.flow.start > 10) this.flow.yieldTo = this.flow.dir === 'up' ? 'down' : 'up'; }
    }
    const laneW = S.w / S.nL, rf = Math.sqrt(0.15 / S.r);
    this.frozen = this.rescues.some(r => r.kid.mode === 'stair' || (r.teacher && r.teacher.mode === 'stair'));
    if (this.frozen) this.safe.fallBlock += dt;   // 넘어짐 때문에 계단이 멈춰 있던 시간
    for (const a of this.onStair.slice()) {
      if (a.resc) continue;   // 넘어진 아이와 구하러 온 선생님은 rescueTick에서 움직임
      const sign = a.dir === 'up' ? 1 : -1;
      const kid = a.kind === 'kid';
      let v = a.spd * P.walkSpeed * CONFIG.stairSpeed[a.dir] * rf * (laneW < 0.75 ? 0.85 : 1) * (kid ? SAFETY.speed[a.sup] : CONFIG.teacherStair) * (a.handle ? (a.dir === 'up' ? P.product.speedUp : P.product.speedDown) : 1);
      let lg = 99;
      for (const b of this.onStair) { if (b === a || b.lane !== a.lane || b.dir !== a.dir) continue; const g = (b.s - a.s) * sign; if (g > 0 && g < lg) lg = g; }
      a.stairHold = false;
      if (lg < gap) { v = 0; a.stairHold = true; } else if (lg < gap * 1.6) v *= (lg - gap) / (gap * 0.6);
      a.avoiding = false;
      if (S.nL >= 2) for (const b of this.onStair) {
        if (b.dir === a.dir) continue;
        if (Math.abs(b.s - a.s) < 0.55) { v *= S.w < 1.4 ? 0.6 : 0.85; a.avoiding = true; const key = Math.min(a.id, b.id) + ':' + Math.max(a.id, b.id); if (!this.met.encKeys.has(key)) { this.met.encKeys.add(key); this.met.encounters++; } }
      }
      a.stopped = this.frozen; if (this.frozen) { v = 0; a.stairHold = true; }   // 모두 멈춰서 선생님을 기다림
      if (kid) {
        if (a.fall > 0) { a.fall -= dt; v = 0; } else if (a.wob > 0) { a.wob -= dt; v *= 0.1; }
        if (a.stairHold && !a.wasHold && a.prevV > 0.12) this.rollStumble(a, SAFETY.stop, lg);   // 갑자기 멈춤
        a.wasHold = a.stairHold; a.prevV = v;
        const sf = this.safe; sf.dist[a.sup] += v * dt; sf.stairT += dt; if (a.twist > 20) sf.twistT += dt;
        a.fallBlocked = this.frozen;
      }
      a.s = Math.max(-0.6, Math.min(S.run + 0.6, a.s + v * dt * sign));
      a.x = S.x0 + a.s; a.z += (a.lane.z - a.z) * Math.min(1, dt * 5); a.y = S.height(a.s);
      if (v > 0) { a.phase += v * dt * 9; this.face(a, sign > 0 ? Math.PI / 2 : -Math.PI / 2, dt); }
      a.state = a.fall > 0 ? 'fallen' : a.wob > 0 ? 'wobbling' : a.dir === 'up' ? 'climbing' : 'descending';
      if (kid) { const k = stepKey(S, a.s); if (k !== a.stepK) { a.stepK = k; if (!a.fall && !a.wob) this.rollStumble(a, 1, lg); } }
      if ((a.dir === 'up' && a.s >= S.run + 0.3) || (a.dir === 'down' && a.s <= -0.3)) this.exitStair(a);
    }
  }


  /* ---------- 넘어짐 → 선생님 → 보건실 */
  // 아이가 계단에서 넘어지면: 계단 위 모두 멈춤 → 가장 가까운 선생님이 와서 일으킴 → 둘이 2층으로 올라가 계단을 빠져나가면 계단이 다시 움직임 → 보건실 치료
  startRescue(a) {
    const r = { kid: a, teacher: null, ph: 'wait', t0: this.time, t: 0 };
    a.resc = r; a.injured = true; a.pendingEvent = false; a.doing = '선생님 기다리는 중';
    if (a.evJoined && this.ev) { this.ev.joined--; if (a.evArr) this.ev.arrived--; a.evJoined = false; }
    this.rescues.push(r); this.safe.rescues++;
  }
  rescuers(k) {
    const S = this.world.stair, out = [];
    for (const t of this.agents) {
      if (t.kind !== 'teacher' || t.leaving || (t.cur && (t.cur.k === 'enter' || t.cur.k === 'exit' || t.cur.k === 'rescue'))) continue;
      if (t.mode === 'stair') { if (!t.resc) out.push({ t, c: Math.abs(t.s - k.s) }); continue; }   // 이미 계단 위에 있던 선생님이 바로 감
      if (t.mode !== 'floor') continue;
      if (t.resc && !(t.cur && t.cur.k === 'act' && t.cur.act === 'care')) continue;   // 이미 구조 중 (보건실에서 돌보던 선생님은 급할 때 나올 수 있음)
      const top = t.f === 1, ex = top ? S.xTop + 0.35 : S.x0 - 0.35;
      out.push({ t, c: Math.hypot(t.x - ex, t.z - k.z) + Math.abs(k.s - (top ? S.run : 0)) * 1.5 + (t.resc ? 25 : 0) });
    }
    return out.sort((p, q) => p.c - q.c);
  }
  dispatch(r, t) {
    const S = this.world.stair, k = r.kid;
    if (t.resc && t.resc !== r) { t.resc = null; }
    if (t.mode === 'stair') { t.stairWatch = false; t.plan = []; t.resc = r; r.teacher = t; r.ph = 'come'; r.top = t.s > k.s; t.cur = { k: 'rescue', r }; t.lane = k.lane; return; }
    t.stairWatch = false; this.cancelStep(t); t.plan = []; t.resc = r; r.teacher = t; r.ph = 'come';
    const top = t.f === 1; r.top = top;
    const tz = Math.min(S.zOut - 0.15, Math.max(S.zIn + 0.15, k.z));
    t.cur = { k: 'rescue', r, tx: top ? S.xTop + 0.35 : S.x0 - 0.35, tz };
    this.setPath(t, t.cur.tx, t.cur.tz); t.state = 'rescuing';
  }
  rescueWalk(t, st, dt) {   // 선생님이 계단 끝까지 서둘러 감 (바닥)
    const S = this.world.stair, r = st.r; t.state = 'rescuing';
    if (this.walk(t, dt, CONFIG.nurse.rushWalk) || Math.hypot(t.x - st.tx, t.z - st.tz) < 0.3) {
      t.mode = 'stair'; t.s = r.top ? S.run + 0.25 : -0.25; t.lane = r.kid.lane; t.dir = r.top ? 'down' : 'up'; t.sup = 'wall'; t.wob = 0; t.fall = 0; t.twist = 0;
      this.onStair.push(t);
    }
  }
  rescueTick(dt) {
    if (!this.rescues.length) return;
    const S = this.world.stair, rf = Math.sqrt(0.15 / S.r), N = CONFIG.nurse;
    const place = (a, s, z) => { a.s = s; a.x = S.x0 + s; a.z += (z - a.z) * Math.min(1, dt * 5); a.y = S.height(s); };
    const besideZ = k => { const mid = (S.zIn + S.zOut) / 2; return Math.min(S.zOut - 0.12, Math.max(S.zIn + 0.12, k.z + (k.z > mid ? -0.32 : 0.32))); };
    for (const r of this.rescues.slice()) {
      const k = r.kid, t = r.teacher;
      if (r.ph === 'wait') {
        k.fall = Math.max(0.05, k.fall - dt); k.state = 'fallen';
        const c = this.rescuers(k);
        if (c.length) this.dispatch(r, c[0].t);
        else if (!this.agents.some(b => b.kind === 'teacher' && !b.leaving) && this.time - r.t0 > N.selfWait) { r.ph = 'escort'; k.fall = 0; if (k.handle) this.releaseHandle(k); k.dir = 'up'; }   // 선생님이 아무도 없을 때만 혼자 일어남
      } else if (r.ph === 'come') {
        k.fall = Math.max(0.05, k.fall - dt); k.state = 'fallen';
        if (t.mode !== 'stair') continue;   // 아직 바닥에서 오는 중
        const goal = k.s + (r.top ? 0.3 : -0.3), sg = Math.sign(goal - t.s);
        const v = t.spd * this.P.walkSpeed * CONFIG.stairSpeed[sg > 0 ? 'up' : 'down'] * rf * CONFIG.teacherStair;
        let ns = t.s + sg * v * dt; if ((sg > 0 && ns >= goal) || (sg < 0 && ns <= goal) || sg === 0) { ns = goal; r.ph = 'lift'; r.t = N.liftTime; this.safe.respT.push(this.time - r.t0); }
        place(t, ns, besideZ(k)); t.state = r.ph === 'lift' ? 'helping' : 'rescuing';
        if (sg) { t.phase += v * dt * 9; this.face(t, sg > 0 ? Math.PI / 2 : -Math.PI / 2, dt); }
      } else if (r.ph === 'lift') {
        r.t -= dt; t.state = 'helping'; this.face(t, Math.atan2(k.x - t.x, k.z - t.z), dt);
        { const d = k.s + 0.05 - t.s, m = 0.35 * dt; place(t, t.s + Math.max(-m, Math.min(m, d)), besideZ(k)); }   // 아이 옆으로 다가섬
        if (r.t <= 0) { r.ph = 'escort'; k.fall = 0; if (k.handle) this.releaseHandle(k); k.dir = 'up'; k.twist = 0; k.doing = '선생님과 보건실로'; }
      } else if (r.ph === 'escort') {
        const v = N.escortSpeed * rf * (t ? 1 : 0.8), ns = k.s + v * dt;
        place(k, ns, k.z); k.state = 'helped'; k.phase += v * dt * 9; this.face(k, Math.PI / 2, dt);
        if (t) { const d = ns + 0.05 - t.s, m = (v + 0.35) * dt; place(t, t.s + Math.max(-m, Math.min(m, d)), besideZ(k)); t.state = 'escorting'; t.phase += v * dt * 9; this.face(t, Math.PI / 2, dt); }
        if (ns >= S.run + 0.3 && (!t || t.s >= S.run + 0.2)) this.leaveStairRescue(r);
      }
    }
  }
  leaveStairRescue(r) {
    const k = r.kid, t = r.teacher, FH = CONFIG.FH;
    for (const a of t ? [k, t] : [k]) {
      const i = this.onStair.indexOf(a); if (i >= 0) this.onStair.splice(i, 1);
      a.mode = 'floor'; a.f = 1; a.y = FH; a.lane = null; a.dir = null; a.sup = null; a.twist = 0; a.wob = 0; a.fall = 0; a.ghost = 1.2; a.stopped = false; a.cur = null; a.plan = [];
    }
    this.safe.trips++; const j = k.journey[k.journey.length - 1]; if (j && j.zone === 'stair') j.t1 = this.time;
    r.ph = 'nurse'; this.safe.nurseVisits++;
    this.toNurse(r);
  }
  // 보건실 자리(최대 4명)가 있으면 치료, 없으면 문 앞에서 기다림
  toNurse(r) {
    const k = r.kid, t = r.teacher, N = CONFIG.nurse, z = this.zone('nurse'), nav = this.nav[1];
    const i = this.nurseUse.indexOf(null);
    k.cur = null; k.plan = [];
    let spot;
    if (i >= 0) { this.nurseUse[i] = k; k.nurseSpot = i; spot = { x: N.spots[i][0], z: N.spots[i][1] }; r.ph = 'treat'; this.planZone(k, z, 'treat', false, spot, this.rand(...N.treat)); }
    else { const w = N.wait[this.rescues.filter(q => q.ph === 'nwait').length % N.wait.length]; spot = { x: w[0], z: w[1] }; r.ph = 'nwait'; k.plan.push({ k: 'goto', f: 1, x: spot.x, z: spot.z }, { k: 'act', zone: 'nurse', act: 'nwait', dur: 1e9 }); k.destZone = 'nurse'; }
    this.startStep(k, k.plan.shift());
    if (t && t.resc === r) {
      const p = freeNear(nav, spot.x, spot.z + 0.5, this.rng);
      this.endStepSilently(t); t.plan = [{ k: 'goto', f: 1, x: p.x, z: p.z }, { k: 'act', zone: 'nurse', act: 'care', dur: 1e9, patient: k }];
      this.startStep(t, t.plan.shift());
    }
  }
  nurseTick() {
    if (!this.rescues.length) return;
    for (const r of this.rescues) {
      if (r.ph !== 'nwait' || this.nurseUse.indexOf(null) < 0) continue;
      const k = r.kid; if (!(k.cur && k.cur.k === 'act' && k.cur.act === 'nwait')) continue;
      this.endStepSilently(k); this.toNurse(r);
    }
  }
  endTreatment(a) {
    a.injured = false; a.doing = '';
    if (a.nurseSpot != null) { this.nurseUse[a.nurseSpot] = null; a.nurseSpot = null; }
    const i = this.rescues.indexOf(a.resc); if (i >= 0) this.rescues.splice(i, 1);
    a.resc = null;
  }

  // 가장 위험한 단: 그 단을 100번 지날 때 예상 휘청임(per100)이 큰 순서. 실제로 휘청인 횟수도 함께 돌려줌 (5번 이상 지난 단만)
  riskySteps(n) {
    const S = this.world.stair, sf = this.safe;
    return Object.keys(sf.riskN).filter(k => sf.riskN[k] >= 5).map(k => ({ k: +k, risk: sf.riskSum[k], per100: sf.riskSum[k] / sf.riskN[k] * 100, near: sf.nearSteps[k] || 0, falls: sf.fallSteps[k] || 0, name: stepName(S, +k) }))
      .sort((p, q) => q.per100 - p.per100).slice(0, n);
  }
  /* ---------- per-agent update */
  update(a, dt) {
    if (a.delay > 0) { a.delay -= dt; return; }
    if (!a.cur) { if (a.plan.length) this.startStep(a, a.plan.shift()); else this.chooseNext(a); if (!a.cur) return; }
    const st = a.cur;
    switch (st.k) {
      case 'enter':
        a.alpha = Math.min(1, a.alpha + dt * 2); a.state = 'spawn';
        if (this.straight(a, st.tx, st.tz, dt, a.spd * this.P.walkSpeed)) { if (a.kind === 'kid') a.journey.push({ zone: 'entrance', t0: this.time, t1: this.time }); a.cur = null; if (a.pendingEvent && this.ev) { a.pendingEvent = false; this.joinEvent(a); } if (!a.cur && !a.plan.length) this.chooseNext(a); }
        break;
      case 'exit':
        a.state = 'leaving'; a.alpha = Math.max(0, a.alpha - dt * 1.5);
        if (this.straight(a, st.tx, st.tz, dt, a.spd * this.P.walkSpeed) || a.alpha <= 0) a.gone = true;
        break;
      case 'goto': if (this.walk(a, dt)) this.endStep(a); break;
      case 'act': {
        if (st.act === 'event') { if (!this.ev) { this.endStep(a); break; } if (a.path && a.pi < a.path.length) this.walk(a, dt, 0.5); break; }
        if (st.act === 'care') { if (!st.patient || !st.patient.injured || st.patient.gone) { a.resc = null; this.endStep(a); } else this.face(a, Math.atan2(st.patient.x - a.x, st.patient.z - a.z), dt); break; }
        if (st.act === 'nwait') break;   // 보건실 자리가 나면 nurseTick이 옮겨 줌
        st.t -= dt;
        const leaderMoved = st.follow && (!a.leader || a.leader.destZone !== st.zone);
        const needWc = a.kind === 'kid' && a.need <= 0 && st.act !== 'wc' && st.act !== 'treat';
        if ((st.t <= 0 && !st.follow) || leaderMoved || (st.follow && st.t < -60) || needWc) { if (leaderMoved) a.delay = this.rand(0.3, 1.5); this.endStep(a); break; }
        if ((st.act === 'toy' || st.act === 'sup') && a.path && a.pi < a.path.length) this.walk(a, dt, st.act === 'sup' ? 0.6 : 0.4);
        else if (st.act === 'toy' || st.act === 'sup') {
          st.mt -= dt;
          if (st.mt <= 0) { st.mt = this.rand(1.5, 4); const z = this.zone(st.zone), nav = this.nav[a.f]; for (let i = 0; i < 6; i++) { const p = { x: st.home.x + this.rand(-0.8, 0.8), z: st.home.z + this.rand(-0.8, 0.8) }; if (!nav.isB(p.x, p.z) && (st.act === 'sup' || (p.x > z.x1 && p.x < z.x2 && p.z > z.z1 && p.z < z.z2))) { a.path = [p]; a.pi = 0; break; } } }
        }
        break;
      }
      case 'stair': this.stairStep(a, st, dt); break;
      case 'rescue': this.rescueWalk(a, st, dt); break;
      case 'slide': this.slideStep(a, st, dt); break;
      case 'watch': {   // 계단 지키기 자리로 가서 계단을 마주 보고 서 있음 (끝내는 건 maintainStairWatch)
        if (this.walk(a, dt, 1.1)) { this.face(a, st.hd, dt); a.state = 'supervising'; } else a.state = 'walking';
        break;
      }
    }
  }
  stairStep(a, st, dt) {
    const P = this.P;
    if (st.ph === 'approach') {
      a.state = a.leaving ? 'leaving' : 'walking'; st.retarget -= dt;
      if (st.retarget <= 0) { st.retarget = 0.6; const t = st.q.slot(st.q.list.length); if (Math.hypot(t.x - st.tx, t.z - st.tz) > 0.4) { st.tx = t.x; st.tz = t.z; this.setPath(a, t.x, t.z); } }
      if (this.walk(a, dt) || Math.hypot(a.x - st.tx, a.z - st.tz) < 0.45) { st.q.list.push(a); st.qJoin = this.time; st.ph = 'queue'; }
      return;
    }
    if (st.ph === 'hgo' || st.ph === 'hgrab') return this.handleStep(a, st, dt);
    if (st.ph !== 'queue') return;
    a.state = 'waiting'; a.waitKind = 'stair';
    const i = st.q.list.indexOf(a), t = st.q.slot(i);
    this.straight(a, t.x, t.z, dt, 0.7 * a.spd * P.walkSpeed);
    if (i !== 0 || Math.hypot(a.x - t.x, a.z - t.z) > 0.25) return;
    this.face(a, st.dir === 'up' ? Math.PI / 2 : -Math.PI / 2, dt);
    // 레일이 있는 쪽이면 손잡이를 반드시 잡고 이동한다. 손잡이가 없으면 줄 맨 앞에서 기다린다.
    if (!st.hd) { st.hd = true; st.hw = 0; a.wantHandle = a.kind === 'kid' && this.railsFor(st.dir).length > 0; if (a.wantHandle) this.met.handleTries++; }
    if (a.wantHandle && !a.handle) {
      const end = st.dir === 'up' ? 'bottom' : 'top';
      if (this.grabAt(a, st, end)) { st.q.remove(a); this.met.handleWaits.push(st.hw); return; }
      st.hw += dt; a.waitKind = 'handle';
      if (!st.called && !this.findHandleSomewhere(st.dir)) { const c = this.findCallable(st.dir, end); if (c) { c.h.state = 'move'; c.h.target = end; c.h.caller = a; st.called = c; this.met.calls++; } }
      return;
    }
    const lane = this.stairLaneFor(st.dir);
    if (lane) this.enterStair(a, st, lane);
  }
  // 손잡이가 내 쪽 끝에 접혀 있으면 잡으러 간다
  grabAt(a, st, end) {
    for (const r of this.railsFor(st.dir)) { const h = r.handles.find(h => h.state === 'park' && h.end === end && h.slot === 0); if (h) { h.state = 'grab'; h.holder = a; a.handle = h; a.rail = r; st.ph = 'hgo'; if (st.called && st.called.h !== h) st.called.h.caller = null; st.called = null; return true; } }
    return false;
  }
  hwaitSpot(dir, rail, idx) {
    const S = this.world.stair;
    const p = dir === 'up' ? (rail.side === 'outer' ? { x: S.x0 - 0.35 - idx * 0.45, z: S.zOut + 0.42 } : { x: S.x0 + 0.5 + idx * 0.45, z: 4.7 })
      : { x: Math.min(12.75, S.xTop + 1.9), z: 4.5 - idx * 0.42 };
    const nav = this.nav[dir === 'up' ? 0 : 1]; if (nav.isB(p.x, p.z)) { const c = nav.center(nav.nearFree(p.x, p.z)); p.x = c.x; p.z = c.z; }
    return p;
  }
  handleStep(a, st, dt) { // 손잡이 대기·잡기 단계 (줄에서 비켜서 기다림)
    const P = this.P, S = this.world.stair, end = st.dir === 'up' ? 'bottom' : 'top';
    if (st.ph === 'hgo') {
      a.state = 'walking';
      const tx = st.dir === 'up' ? S.x0 - 0.12 : S.xTop + 0.12, tz = a.rail.lane.z;
      if (this.straight(a, tx, tz, dt, 0.7 * a.spd * P.walkSpeed)) { st.ph = 'hgrab'; st.grabT = P.product.grabTime; }
      return;
    }
    if (st.ph === 'hgrab') {
      a.state = 'grabbing'; a.waitKind = null; this.face(a, st.dir === 'up' ? Math.PI / 2 : -Math.PI / 2, dt);
      st.grabT -= dt; if (st.grabT <= 0 && this.laneOK(a.rail.lane, st.dir)) this.enterStair(a, st, a.rail.lane);
    }
  }
  findHandleSomewhere(dir) { const end = dir === 'up' ? 'bottom' : 'top'; return this.railsFor(dir).some(r => r.handles.some(h => h.state === 'move' && h.target === end)); }
  slideStep(a, st, dt) {
    const C = CONFIG.slide;
    if (st.ph === 'approach') {
      a.state = 'walking'; st.retarget -= dt;
      if (st.retarget <= 0) { st.retarget = 0.6; const t = this.qSlide.slot(this.qSlide.list.length); if (Math.hypot(t.x - st.tx, t.z - st.tz) > 0.4) { st.tx = t.x; st.tz = t.z; this.setPath(a, t.x, t.z); } }
      if (this.walk(a, dt) || Math.hypot(a.x - st.tx, a.z - st.tz) < 0.45) { this.qSlide.list.push(a); st.ph = 'queue'; }
      return;
    }
    if (st.ph === 'queue') {
      a.state = 'waiting'; a.waitKind = 'slide';
      const i = this.qSlide.list.indexOf(a), t = this.qSlide.slot(i);
      this.straight(a, t.x, t.z, dt, 0.7 * a.spd * this.P.walkSpeed);
      if (i === 0 && Math.hypot(a.x - t.x, a.z - t.z) < 0.25 && !this.sliders.some(b => b.cur && b.cur.u < 0.45)) {
        this.qSlide.list.shift(); st.ph = 'slide'; st.u = 0; this.sliders.push(a); a.mode = 'slide'; a.state = 'sliding'; a.hd = 0;
        a.journey.push({ zone: 'sliderun', t0: this.time, t1: null });
      }
      return;
    }
    if (st.ph === 'slide') {
      st.u += dt / CONFIG.slideTime; const u = Math.min(1, st.u);
      a.x = C.x; a.z = C.zTop + (C.zEnd - C.zTop) * u; a.y = 0.32 + (CONFIG.FH + 0.05 - 0.32) * Math.pow(1 - u, 1.15); a.state = 'sliding';
      if (st.u >= 1) { this.sliders.splice(this.sliders.indexOf(a), 1); a.mode = 'floor'; a.f = 0; a.y = 0; a.x = C.land.x + this.rand(-0.3, 0.3); a.z = C.land.z; a.slides++; this.met.slideDescents++; const j = a.journey[a.journey.length - 1]; if (j) j.t1 = this.time; this.endStep(a); }
    }
  }

  /* ---------- crowd */
  separate() {
    const L = this.agents;
    for (const a of L) { a.crowd = 1; a.nb = 0; }
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (a.mode !== 'floor' || a.cur && (a.cur.k === 'enter' || a.cur.k === 'exit')) continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]; if (b.mode !== 'floor' || b.f !== a.f || b.cur && (b.cur.k === 'enter' || b.cur.k === 'exit')) continue;
        if (a.ghost > 0 || b.ghost > 0) continue;
        if (this.queued(a) && this.queued(b)) continue;
        const dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx) > 0.8 || Math.abs(dz) > 0.8) continue;
        let d = Math.hypot(dx, dz); if (d < 0.8) { a.nb++; b.nb++; }
        const R = (a.kind === 'teacher' || b.kind === 'teacher') ? 0.45 : 0.38; if (d >= R) continue;
        let nx, nz; if (d < 1e-4) { const g = this.rng() * 6.283; nx = Math.cos(g); nz = Math.sin(g); d = 0; } else { nx = dx / d; nz = dz / d; }
        const fa = this.fixed(a) ? 0 : (this.fixed(b) ? 1 : 0.5), fb = this.fixed(b) ? 0 : (this.fixed(a) ? 1 : 0.5), o = (R - d) * 0.35;
        if (fa) this.nudge(a, -nx * o * fa * 2, -nz * o * fa * 2); if (fb) this.nudge(b, nx * o * fb * 2, nz * o * fb * 2);
      }
    }
    for (const a of L) { a.crowd = Math.max(0.45, 1 - 0.13 * Math.max(0, a.nb - 1)); if (a.mode === 'floor') a.avoiding = a.crowd < 0.75 && (a.state === 'walking' || a.state === 'leaving'); }
  }
  queued(a) { const st = a.cur; return !!st && ((st.k === 'stair' && st.ph !== 'approach' && st.ph !== 'onstair' && st.ph !== 'prodGo') || (st.k === 'slide' && st.ph === 'queue')); }
  fixed(a) { return ['reading', 'idle', 'eating', 'listening', 'restroom', 'grabbing', 'treated', 'nwait'].includes(a.state); }
  nudge(a, dx, dz) { const nav = this.nav[a.f], nx = a.x + dx, nz = a.z + dz; if (!nav.isB(nx, nz) || nav.isB(a.x, a.z)) { a.x = nx; a.z = nz; } }

  /* ---------- population */
  population(dt) {
    const P = this.P, live = this.agents.filter(a => a.kind === 'kid' && !a.leaving);
    if (live.length < P.childCount) {
      this.spawnAcc += dt * P.spawnRate / 60;
      if (this.spawnAcc >= 1) { this.spawnAcc -= 1; if (!this.agents.some(b => b.cur && b.cur.k === 'enter' && b.z > 10.9)) this.spawn(false); else this.spawnAcc = 0.99; }
    } else this.spawnAcc = 0;
    if (live.length > P.childCount) {
      const n = live.length - P.childCount;
      const c = live.filter(a => a.mode === 'floor' && !a.injured && (!a.cur || a.cur.k === 'act' || a.cur.k === 'goto')).sort((a, b) => a.f - b.f || this.rng() - 0.5);
      for (let i = 0; i < n && i < c.length; i++) { const a = c[i]; a.leaving = true; if (a.follower) { a.follower.leader = null; a.follower = null; } if (a.leader) { a.leader.follower = null; a.leader = null; } if (a.evJoined && this.ev) { this.ev.joined--; if (a.evArr) this.ev.arrived--; a.evJoined = false; } this.endStepSilently(a); this.chooseNext(a); }
    }
    const ts = this.agents.filter(a => a.kind === 'teacher' && !a.leaving);
    if (ts.length < P.teachers && !this.agents.some(b => b.cur && b.cur.k === 'enter' && b.z > 10.9)) this.spawnTeacher(false);
    else if (ts.length > P.teachers) { const t = ts.filter(b => !b.resc).sort((a, b) => b.role - a.role)[0]; if (t && t.mode === 'floor') { t.leaving = true; this.cancelStep(t); this.chooseNext(t); } }
  }

  /* ---------- main step */
  step(dt) {
    this.time += dt;
    this.population(dt);
    this.eventTick(dt);
    this.separate();
    this.stairTick(dt);
    this.rescueTick(dt);
    this.nurseTick();
    this.railTick(dt);
    if (this.marks.length && this.time - this.marks[0].t > SAFETY.markLife) this.marks = this.marks.filter(m => this.time - m.t <= SAFETY.markLife);
    for (const a of this.agents) {
      if (a.ghost > 0) a.ghost -= dt;
      if (a.kind === 'kid' && !this.ev) a.need -= dt;
      a.chkT = (a.chkT || 0) + dt;
      if (a.chkT >= 2) { a.chkT = 0; if (a.mode === 'floor' && (a.state === 'walking' || a.state === 'leaving') && a.chk && Math.hypot(a.x - a.chk.x, a.z - a.chk.z) < 0.25) a.ghost = 2; a.chk = { x: a.x, z: a.z }; }
      if (a.mode === 'stair') { this.trail(a, dt); continue; }
      if (a.mode === 'floor' && !(a.cur && a.cur.k === 'slide' && a.cur.ph === 'slide')) a.y = a.f * CONFIG.FH;
      this.update(a, dt);
      this.trail(a, dt);
    }
    for (const a of this.agents) if (a.gone) { if (a.follower) a.follower.leader = null; if (a.leader) a.leader.follower = null; if (a.handle) this.releaseHandle(a); for (const e in this.hWait) { const i = this.hWait[e].indexOf(a); if (i >= 0) this.hWait[e].splice(i, 1); } this.qUp.remove(a); this.qDown.remove(a); this.qSlide.remove(a); }
    this.agents = this.agents.filter(a => !a.gone);
    this.sampleAcc += dt; if (this.sampleAcc >= 1) { this.sampleAcc -= 1; this.sample(); }
  }
  trail(a, dt) {
    a.trT += dt; if (a.trT < 0.3) return; a.trT = 0;
    const c = a.mode === 'stair' ? (a.dir === 'up' ? 'up' : 'down') : a.mode === 'slide' ? 'slide' : 'walk';
    a.trail.push({ x: a.x, y: a.y, z: a.z, c }); if (a.trail.length > 700) a.trail.shift();
  }
  stairAreaCount() {
    const S = this.world.stair; let n = this.onStair.filter(a => a.kind === 'kid').length, area = S.run * S.w;
    for (const r of this.world.stairArea) { area += (r.x2 - r.x1) * (r.z2 - r.z1); for (const a of this.agents) if (a.kind === 'kid' && a.mode === 'floor' && a.f === r.f && a.x > r.x1 && a.x < r.x2 && a.z > r.z1 && a.z < r.z2) n++; }
    return { n, area };
  }
  sample() {
    const { n, area } = this.stairAreaCount();
    this.met.densSamples.push(n / area); if (this.met.densSamples.length > 7200) this.met.densSamples.shift();
    this.met.onStairSamples.push(this.onStair.filter(a => a.kind === 'kid').length);
    const zc = {}; for (const z of this.world.zones) zc[z.id] = 0; for (const a of this.agents) if (a.kind === 'kid') { const z = this.inZone(a); if (z) zc[z.id]++; } this.zc = zc;
    this.histAcc++; if (this.histAcc >= 2) { this.histAcc = 0; const s = this.stats(); this.history.push({ t: this.time, on: s.onStair, wait: s.waitStair + s.waitHandle }); if (this.history.length > 150) this.history.shift(); }
  }

  /* ---------- statistics (실제 이동 로직에서 수집) */
  stats() {
    const K = this.agents.filter(a => a.kind === 'kid'), m = this.met;
    const c = { total: K.length, teachers: this.agents.filter(a => a.kind === 'teacher' && !a.leaving).length, onStair: 0, up: 0, down: 0, waiting: 0, waitStair: 0, waitSlide: 0, waitHandle: 0,
      playing: 0, reading: 0, idle: 0, walking: 0, sliding: 0, restroom: 0, event: 0, holding: 0, handleNow: 0 };
    for (const a of K) {
      if (a.mode === 'stair') { c.onStair++; if (a.dir === 'up') c.up++; else c.down++; if (a.stairHold) c.holding++; if (a.handle) c.handleNow++; }
      if (a.state === 'waiting') { c.waiting++; if (a.waitKind === 'slide') c.waitSlide++; else if (a.waitKind === 'handle') c.waitHandle++; else c.waitStair++; }
      if (a.state === 'grabbing') { c.waiting++; c.waitHandle++; }
      if (a.state === 'playing' || a.state === 'crafting') c.playing++; if (a.state === 'reading') c.reading++; if (a.state === 'idle') c.idle++; if (a.state === 'restroom') c.restroom++;
      if (a.state === 'walking' || a.state === 'spawn' || a.state === 'leaving') c.walking++; if (a.state === 'sliding') c.sliding++;
      if (['eating', 'listening', 'lining'].includes(a.state)) c.event++;
    }
    const mean = v => v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
    const win = Math.min(60, this.time), recent = m.passes.filter(t => t > this.time - 60).length;
    const { n, area } = this.stairAreaCount();
    const zones = this.zc || {};
    const onK = this.onStair.filter(a => a.kind === 'kid'), sf = this.safe;
    const safety = { near: sf.near, falls: sf.falls, onKids: onK.length, supported: onK.filter(a => a.sup !== 'none').length, twisted: onK.filter(a => a.twist > 20).length,
      unsupported: onK.filter(a => a.sup === 'none').length, handleNow: onK.filter(a => a.sup === 'handle').length, fallen: onK.filter(a => a.fall > 0).length, fallBlock: sf.fallBlock, frozen: this.frozen, rescues: this.rescues.map(r => ({ ph: r.ph, kid: r.kid.name, teacher: r.teacher ? r.teacher.name : null, t: this.time - r.t0 })), nurseNow: this.nurseUse.filter(Boolean).length, nurseVisits: sf.nurseVisits,
      per100: sf.trips ? (sf.near + sf.falls) / sf.trips * 100 : null, trips: sf.trips, top: this.riskySteps(3) };
    return { ...c, safety, time: this.time, avgWait: mean(m.waits), avgStairTime: mean(m.stairTimes), throughputMin: win > 5 ? recent * 60 / win : null,
      passes: m.passes.length, upTotal: m.up, downTotal: m.down, encounters: m.encounters, density: n / area,
      handleUses: m.handleUses, calls: m.calls, gaveUp: m.gaveUp, handleWaitAvg: mean(m.handleWaits), zones, entries: m.entries,
      ev: this.ev ? { name: this.ev.name, type: this.ev.type, phase: this.ev.phase, joined: this.ev.joined, arrived: this.ev.arrived, elapsed: this.time - this.ev.t0, holdT: this.ev.holdT, hold: this.ev.hold, gatherTime: this.ev.gatherTime,
        near: this.ev.near, falls: this.ev.falls, peakOnStair: this.ev.peakOnStair, peakQueue: this.ev.peakQueue } : null };
  }
  summary() {
    const m = this.met, mean = v => v.length ? v.reduce((s, x) => s + x, 0) / v.length : null, T = this.time;
    const K = this.kids(), kids = K.length || 1;
    const visits = K.reduce((s, a) => s + new Set(a.journey.filter(j => !['stair', 'entrance', 'sliderun'].includes(j.zone) && !j.zone.startsWith('ev:')).map(j => j.zone)).size, 0) / kids;
    const desc = m.slideDescents + m.stairDescents;
    const sf = this.safe, dTot = sf.dist.none + sf.dist.wall + sf.dist.handle;
    const safety = { near: sf.near, falls: sf.falls, trips: sf.trips, stumblesPer100: sf.trips ? (sf.near + sf.falls) / sf.trips * 100 : null, fallsPer100: sf.trips ? sf.falls / sf.trips * 100 : null,
      unsupportedShare: dTot ? sf.dist.none / dTot : null, handShare: dTot ? (sf.dist.wall + sf.dist.handle) / dTot : null, twistShare: sf.stairT ? sf.twistT / sf.stairT : null,
      fallBlockHour: sf.fallBlock / T * 3600, rescues: sf.rescues, respAvg: mean(sf.respT), nurseVisits: sf.nurseVisits, expPer100: sf.trips ? sf.expTotal / sf.trips * 100 : null, expFallPer100: sf.trips ? sf.expFall / sf.trips * 100 : null, top: this.riskySteps(3) };
    return { safety, simTime: T, avgStairTime: mean(m.stairTimes), avgStairTimeH: mean(m.stairTimesH), avgStairTimeN: mean(m.stairTimesN), avgWait: mean(m.waits), throughputHour: m.passes.length / T * 3600,
      density: mean(m.densSamples), peakOnStair: Math.max(0, ...m.onStairSamples), upShare: (m.up + m.down) ? m.up / (m.up + m.down) : null,
      encountersHour: m.encounters / T * 3600, handleUseRate: m.entries ? m.handleUses / m.entries : 0, callsHour: m.calls / T * 3600, returnsHour: m.returns / T * 3600, gaveUp: m.gaveUp,
      handleWaitAvg: mean(m.handleWaits), zonesPerChild: visits, slideShare: desc ? m.slideDescents / desc : null, passes: m.passes.length,
      events: this.evLog.slice() };
  }
}
function freeNear(nav, x, z, rng) { for (let i = 0; i < 30; i++) { const a = rng() * 6.283, d = 0.3 + 0.9 * rng(), p = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }; if (!nav.isB(p.x, p.z)) return p; } return nav.center(nav.nearFree(x, z)); }

/* ------------------------------------------------------------------ A/B 비교 (같은 시드·같은 조건) */
// script: [{t:초, ev:'lunch'}] 처럼 비교 중 자동으로 실행할 이벤트 목록
// 같은 이벤트를 여러 번 반복: 시드만 바꾼 새 어린이집에서 warm초 동안 평소처럼 지내다가 이벤트를 시작하고, 끝날 때까지 돌림 (A·B 각각)
// 화면이 멈추지 않게 한 번에 약 12ms씩만 계산함. 결과 = { A: [이벤트 기록…], B: [이벤트 기록…] }
export function runEventRepeats(params, type, reps = 10, onProgress, warm = 90) {
  const out = { A: [], B: [] }, jobs = []; for (let i = 0; i < reps; i++) for (const sc of ['A', 'B']) jobs.push({ sc, seed: (params.seed || 1) + 7919 * (i + 1) });
  let j = 0, sim = null, t = 0, cancelled = false; const dt = 0.1, cap = warm + 240, now = () => (globalThis.performance ? performance.now() : Date.now());
  const p = new Promise(resolve => {
    const tick = () => {
      if (cancelled) return resolve(null);
      const t0 = now();
      while (now() - t0 < 12) {
        if (!sim) { sim = new Sim({ ...params, scenario: jobs[j].sc, seed: jobs[j].seed, simSpeed: 1 }); t = 0; }
        if (t < warm) { sim.step(dt); t += dt; if (t >= warm) sim.startEvent(type); continue; }
        sim.step(dt); t += dt;
        if (!sim.ev || t >= cap) { if (sim.ev) sim.endEvent(); out[jobs[j].sc].push(sim.evLog[sim.evLog.length - 1]); sim = null; j++; if (j >= jobs.length) { onProgress && onProgress(1); return resolve(out); } }
      }
      onProgress && onProgress((j + (sim ? Math.min(1, t / (warm + 150)) : 0)) / jobs.length);
      setTimeout(tick, 0);
    };
    tick();
  });
  p.cancel = () => { cancelled = true; };
  return p;
}
export function runComparison(params, seconds, onProgress, script = []) {
  const scen = ['A', 'B'], out = {};
  let k = 0, sim = null, t = 0, si = 0; const dt = 0.1, chunk = 300;
  return new Promise(resolve => {
    const tick = () => {
      if (!sim) { sim = new Sim({ ...params, scenario: scen[k], simSpeed: 1 }); si = 0; }
      for (let i = 0; i < chunk && t < seconds; i++) { while (si < script.length && script[si].t <= t) { sim.startEvent(script[si].ev); si++; } sim.step(dt); t += dt; }
      onProgress && onProgress((k + t / seconds) / 2);
      if (t >= seconds) { if (sim.ev) sim.endEvent(); out[scen[k]] = sim.summary(); k++; sim = null; t = 0; if (k >= 2) return resolve(out); }
      setTimeout(tick, 0);
    };
    tick();
  });
}

/* ------------------------------------------------------------------ 안전·효율 비교 (A와 손잡이 개수별 B) */
// variants: [{label, scenario, handles}] — 같은 시드·같은 조건으로 하나씩 돌려 summary를 모읍니다.
export function runSweep(params, seconds, variants, onProgress) {
  const out = []; let k = 0, sim = null, t = 0; const dt = 0.1, chunk = 400;
  return new Promise(resolve => {
    const tick = () => {
      if (!sim) { const v = variants[k]; sim = new Sim({ ...params, scenario: v.scenario, simSpeed: 1, product: { ...params.product, ...(v.handles ? { handles: v.handles } : {}) } }); }
      for (let i = 0; i < chunk && t < seconds; i++) { sim.step(dt); t += dt; }
      onProgress && onProgress((k + t / seconds) / variants.length);
      if (t >= seconds) { out.push({ ...variants[k], s: sim.summary() }); k++; sim = null; t = 0; if (k >= variants.length) return resolve(out); }
      setTimeout(tick, 0);
    };
    tick();
  });
}
