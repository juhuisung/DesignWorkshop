// Kinderail — 2D 아이소메트릭 뷰어 (Canvas). 시뮬레이션 상태(sim)를 읽어서 그리기만 합니다.
import { HANDLE, railY, railExt } from './product.js';
import { SAFETY } from './safety.js';

const HW = 32, HH = 16, TZ = 30;
// 색 섞기 (#rrggbb 두 개를 t만큼): 넘어진 아이를 붉게 칠할 때 씀
const hexRGB = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixHex = (a, b, t) => { if (t <= 0) return a; const p = hexRGB(a), q = hexRGB(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * Math.min(1, t))).join(',')})`; };
export const iso = (x, z, y = 0) => [(x - z) * HW, (x + z) * HH - y * TZ];
const BX0 = -420, BY0 = -215, BW = 960, BH = 690, SS = 2.2;
const COL = {
  W: { t: '#fcfcfd', l: '#ebe9f0', r: '#d6d2de', s: 'rgba(120,110,140,.45)' },
  Y: { t: '#f6cf2c', l: '#eebf14', r: '#d4a70c', s: 'rgba(150,110,0,.45)' },
  L: { t: '#dcd6e8', l: '#cac2db', r: '#b3aac7', s: 'rgba(110,100,135,.45)' },
  slab: { t: '#d9d3e2', l: '#e6e2ec', r: '#cfc9d9', s: 'rgba(110,100,135,.5)' },
  step: { t: '#fbfafd', l: '#ebe8f0', r: '#d9d5e0', s: 'rgba(120,110,140,.5)' }
};
const TRAIL = { walk: 'rgba(90,84,104,.28)', up: '#e2a400', down: '#7f72b0', slide: '#f08a24' };
const lerp = (a, b, k) => a + (b - a) * k;

function poly(c, pts, fill, stroke, lw) { c.beginPath(); pts.forEach((p, i) => { const q = iso(p[0], p[1], p[2] || 0); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 0.8; c.stroke(); } }
function quad(c, x1, z1, x2, z2, y, fill, stroke) { poly(c, [[x1, z1, y], [x2, z1, y], [x2, z2, y], [x1, z2, y]], fill, stroke); }
function boxF(c, b, col) {
  const { x1, z1, x2, z2, y1, y2 } = b;
  poly(c, [[x2, z1, y1], [x2, z2, y1], [x2, z2, y2], [x2, z1, y2]], col.r, col.s);
  poly(c, [[x1, z2, y1], [x2, z2, y1], [x2, z2, y2], [x1, z2, y2]], col.l, col.s);
  quad(c, x1, z1, x2, z2, y2, col.t, col.s);
}
function line3(c, pts, color, w) { c.beginPath(); pts.forEach((p, i) => { const q = iso(p[0], p[1], p[2]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

export class View {
  constructor(stage, sim) {
    this.stage = stage; this.sim = sim;
    this.cv = document.createElement('canvas'); stage.prepend(this.cv); this.ctx = this.cv.getContext('2d');
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.inset = { l: 0, r: 0, t: 0, b: 0 }; this.cam = { s: 1, x: 0, y: 0 }; this.tcam = { s: 1, x: 0, y: 0 }; this.zoom = 1; this.pan = { x: 0, y: 0 };
    this.floorView = 'both'; this.al = { f1: 1, f2: 1, slab: 0.62 };
    this.journey = false; this.heatOn = false; this.safeOn = true; this.labelsOn = true; this.selected = null; this.hover = null; this.t = 0;
    this.L1 = document.createElement('canvas'); this.L2 = document.createElement('canvas');
    this.build();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(stage); this.resize(true);
  }

  /* ------------------------------------------------------------ camera */
  resize(snap) {
    const r = this.stage.getBoundingClientRect(); this.cw = r.width; this.ch = r.height;
    this.cv.width = Math.round(this.cw * this.dpr); this.cv.height = Math.round(this.ch * this.dpr);
    this.cv.style.width = this.cw + 'px'; this.cv.style.height = this.ch + 'px';
    this.fit(snap);
  }
  fit(snap) {
    const bx0 = -380, bx1 = 520, by0 = -200, by1 = 460;
    const I = this.inset, aw = Math.max(200, this.cw - I.l - I.r), ah = Math.max(200, this.ch - I.t - I.b);
    const s = Math.min(aw / (bx1 - bx0), ah / (by1 - by0)) * 0.96 * this.zoom;
    this.tcam.s = s; this.tcam.x = this.cx() - (bx0 + bx1) / 2 * s + this.pan.x; this.tcam.y = this.cy() - (by0 + by1) / 2 * s + this.pan.y;
    if (snap) Object.assign(this.cam, this.tcam);
  }
  // 떠 있는 카드 사이, 비어 있는 가운데 영역의 중심
  cx() { const I = this.inset; return I.l + Math.max(200, this.cw - I.l - I.r) / 2; }
  cy() { const I = this.inset; return I.t + Math.max(200, this.ch - I.t - I.b) / 2; }
  home() { this.zoom = this.cw < 640 ? 1.3 : 1; this.pan = { x: 0, y: 0 }; this.fit(); }
  zoomAt(mx, my, f) {
    const ix = (mx - this.tcam.x) / this.tcam.s, iy = (my - this.tcam.y) / this.tcam.s;
    this.zoom = Math.max(0.7, Math.min(4.5, this.zoom * f)); this.fit();
    this.pan.x += mx - (ix * this.tcam.s + this.tcam.x); this.pan.y += my - (iy * this.tcam.s + this.tcam.y); this.fit();
  }
  focusStair() {
    const S = this.sim.world.stair, [ix, iy] = iso(S.x0 + S.run / 2, (S.zIn + S.zOut) / 2, 1.5);
    this.zoom = 2.4; this.pan = { x: 0, y: 0 }; this.fit();
    this.pan.x = this.cx() - (ix * this.tcam.s + this.tcam.x); this.pan.y = this.cy() - (iy * this.tcam.s + this.tcam.y); this.fit();
  }
  dragBy(dx, dy) { this.pan.x += dx; this.pan.y += dy; this.fit(); this.cam.x += dx; this.cam.y += dy; }
  setFloor(v) { this.floorView = v; }
  toScreen(ix, iy) { return [ix * this.cam.s + this.cam.x, iy * this.cam.s + this.cam.y]; }

  /* ------------------------------------------------------------ static layers + drawables */
  build() {
    const sim = this.sim, W = sim.world, S = W.stair, FH = W.FH;
    this.heat = [new Float32Array(40 * 28), new Float32Array(40 * 28)];
    // 1F 정적 레이어
    let c = this.prep(this.L1); let seed = 11; const sr = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const WH = FH * 2 + 0.2;
    poly(c, [[0, 0, 0], [W.W, 0, 0], [W.W, 0, WH], [0, 0, WH]], '#e9e6ee');
    poly(c, [[0, 0, 0], [0, 5, 0], [0, 5, WH], [0, 0, WH]], '#dbd7e2');
    poly(c, [[0, 5, 0], [0, W.D, 0], [0, W.D, 1.1], [0, 5, 1.1]], '#dbd7e2');
    for (const [a, b] of [[1.2, 3.8], [6.2, 9.6], [11.6, 14.8]]) for (const y of [0.9, FH + 0.9]) { poly(c, [[a, 0, y], [b, 0, y], [b, 0, y + 1.3], [a, 0, y + 1.3]], '#f7f6fa', '#d3cedb'); line3(c, [[(a + b) / 2, 0, y], [(a + b) / 2, 0, y + 1.3]], '#d3cedb', 0.8); }
    poly(c, [[0, 1.6, 0.9], [0, 4.2, 0.9], [0, 4.2, 2.2], [0, 1.6, 2.2]], '#eeecf3', '#cbc5d4');
    poly(c, [[0, 0, WH], [W.W, 0, WH], [W.W, -0.15, WH], [-0.15, -0.15, WH]], '#8f879f');
    poly(c, [[0, 0, WH], [-0.15, -0.15, WH], [-0.15, 5, WH], [0, 5, WH]], '#8f879f');
    poly(c, [[0, 5, WH], [-0.15, 5, WH], [-0.15, 5, 1.1], [0, 5, 1.1]], '#a39bb2');
    poly(c, [[0, 5, 1.1], [-0.15, 5, 1.1], [-0.15, W.D, 1.1], [0, W.D, 1.1]], '#8f879f');
    poly(c, [[W.W, 0, 0], [W.W, W.D, 0], [W.W, W.D, -0.3], [W.W, 0, -0.3]], '#b4abc1');
    poly(c, [[0, W.D, 0], [W.W, W.D, 0], [W.W, W.D, -0.3], [0, W.D, -0.3]], '#c3bccd');
    quad(c, 0, 0, W.W, W.D, 0, '#cdc6d7');
    this.speckle(c, 0, 0, W.W, W.D, 0, 9000, sr);
    const zf = { toy: '#f5e9b0', rest: '#f8f7fb', read: '#fbfbfd', entrance: '#efedf3', slide: '#f6e7a0', wc: '#e5e8ef', nurse: '#eef5f1' };
    for (const z of W.zones.filter(z => z.f === 0)) {
      if (z.id === 'dine') { quad(c, z.x1, z.z1, z.x2, z.z2, 0, '#e6e2ec', '#d3cedb'); for (let x = z.x1; x <= z.x2 + 1e-6; x += 0.6) line3(c, [[x, z.z1, 0], [x, z.z2, 0]], '#d6d1de', 0.6); }
      else quad(c, z.x1, z.z1, z.x2, z.z2, 0.002, zf[z.kind], '#d3cedb');
    }
    for (let i = 0; i < 6; i++) quad(c, 0.6 + i * 0.36, 10.0, 0.78 + i * 0.36, 11.0, 0.004, 'rgba(255,255,255,.92)');
    poly(c, [[0.4, W.D, 0], [2.8, W.D, 0], [2.8, W.D + 0.8, -0.3], [0.4, W.D + 0.8, -0.3]], '#f4f3f7', '#cfc9d8');
    this.strip(c, W.qUpPts, 0, 0.09, '#f2c418');
    this.strip(c, [[1.6, 10.8], [1.6, 8.6], [S.x0 - 0.45, 8.6]], 0, 0.06, '#e8d47c');
    for (const [x, z] of [[1.4, 1.8], [3.2, 2.9], [4.9, 1.4], [2.2, 3.4]]) boxF(c, { x1: x, z1: z, x2: x + 0.6, z2: z + 0.6, y1: 0, y2: 0.12 }, COL.Y);
    for (const o of W.furniture) if (o.f === 0 && o.kind !== 'chute' && o.h > 0) this.shadow(c, o.x1, o.z1, o.x2, o.z2, o.h, 0);
    this.shadow(c, S.x0, S.zIn, S.xTop, S.zOut, 1.6, 0);
    // 2F 바닥 레이어 (슬래브 윗면에 잘라서 붙임)
    c = this.prep(this.L2); seed = 23;
    quad(c, 0, 0, W.W, 5, FH, '#d9d3e2'); quad(c, W.platform.x1, 5, W.platform.x2, W.platform.z2, FH, '#d9d3e2');
    this.speckle(c, 0, 0, W.W, 5, FH, 4200, sr); this.speckle(c, W.platform.x1, 5, W.platform.x2, W.platform.z2, FH, 300, sr);
    for (const z of W.zones.filter(z => z.f === 1)) quad(c, z.x1, z.z1, z.x2, z.z2, FH + 0.002, zf[z.kind], '#d3cedb');
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) quad(c, 4.9 + i * 0.4125, 0.6 + j * 0.475, 4.9 + (i + 1) * 0.4125, 0.6 + (j + 1) * 0.475, FH + 0.004, '#f2d95e');
    // 보건실 바닥의 십자 표시
    for (const [x, z] of W.nurseSeats || []) boxF(c, { x1: x - 0.2, z1: z - 0.05, x2: x + 0.2, z2: z + 0.32, y1: FH, y2: FH + 0.22 }, COL.W);   // 보건실 의자 4개
    const nz = W.zones.find(z => z.id === 'nurse'); if (nz) { const cx = (nz.x1 + nz.x2) / 2, cz = nz.z2 - 0.45; quad(c, cx - 0.2, cz - 0.06, cx + 0.2, cz + 0.06, FH + 0.004, '#e8766a'); quad(c, cx - 0.06, cz - 0.2, cx + 0.06, cz + 0.2, FH + 0.004, '#e8766a'); }
    const wc = W.zones.find(z => z.id === 'wc'); for (let x = wc.x1; x <= wc.x2 + 1e-6; x += 0.3) line3(c, [[x, wc.z1, FH], [x, wc.z2, FH]], '#d3d7e1', 0.5); for (let z = wc.z1; z <= wc.z2 + 1e-6; z += 0.3) line3(c, [[wc.x1, z, FH], [wc.x2, z, FH]], '#d3d7e1', 0.5);
    for (const [x, z] of [[1.0, 1.4], [3.6, 3.4], [1.0, 3.5], [2.2, 1.0]]) boxF(c, { x1: x, z1: z, x2: x + 0.55, z2: z + 0.55, y1: FH, y2: FH + 0.12 }, COL.Y);
    this.strip(c, W.qDownPts, FH, 0.09, '#f2c418'); this.strip(c, W.qSlidePts, FH, 0.06, '#e8c86a');
    for (const o of W.furniture) if (o.f === 1 && o.kind !== 'rail' && o.h > 0) this.shadow(c, o.x1, o.z1, o.x2, o.z2, o.h, FH);
    this.makeDrawables();
  }
  prep(cv) { cv.width = BW * SS; cv.height = BH * SS; const c = cv.getContext('2d'); c.setTransform(SS, 0, 0, SS, -BX0 * SS, -BY0 * SS); c.lineJoin = 'round'; return c; }
  speckle(c, x1, z1, x2, z2, y, n, sr) { for (let i = 0; i < n; i++) { const q = iso(x1 + sr() * (x2 - x1), z1 + sr() * (z2 - z1), y); c.fillStyle = sr() < 0.55 ? 'rgba(255,255,255,.55)' : 'rgba(85,72,110,.2)'; const s = 0.7 + sr() * 1.1; c.fillRect(q[0], q[1], s, s); } }
  shadow(c, x1, z1, x2, z2, h, y) { const s = 0.16 * h + 0.08; poly(c, [[x1 + s, z1 - 0.04, y], [x2 + s, z1 - 0.04, y], [x2 + s, z2 - 0.04, y], [x2, z2, y], [x1, z2, y]], 'rgba(80,68,104,.13)'); }
  strip(c, pts, y, w, col) { for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i]; const vert = Math.abs(bx - ax) < Math.abs(bz - az); if (vert) quad(c, ax - w / 2, Math.min(az, bz) - w / 2, ax + w / 2, Math.max(az, bz) + w / 2, y + 0.006, col); else quad(c, Math.min(ax, bx) - w / 2, az - w / 2, Math.max(ax, bx) + w / 2, az + w / 2, y + 0.006, col); } }

  makeDrawables() {
    const sim = this.sim, W = sim.world, S = W.stair, FH = W.FH, D = [];
    const add = o => { const pts = []; for (const x of [o.x1, o.x2]) for (const z of [o.z1, o.z2]) for (const y of [o.y1, o.y2]) pts.push(iso(x, z, y)); o.sx0 = Math.min(...pts.map(p => p[0])); o.sx1 = Math.max(...pts.map(p => p[0])); o.sy0 = Math.min(...pts.map(p => p[1])); o.sy1 = Math.max(...pts.map(p => p[1])); o.level = o.level ?? (o.y1 >= 2.7 ? 2 : 1); D.push(o); return o; };
    // 2F 슬래브 (윗면은 2F 정적 레이어를 잘라서 사용)
    const slab = (x1, z1, x2, z2) => add({ x1, z1, x2, z2, y1: FH - 0.22, y2: FH, kind: 'slab', level: 2, draw: c => {
      c.globalAlpha *= this.al.slab / Math.max(0.001, this.al.f2) * Math.min(1, this.al.f2);
      poly(c, [[x2, z1, FH - 0.22], [x2, z2, FH - 0.22], [x2, z2, FH], [x2, z1, FH]], COL.slab.r, COL.slab.s);
      poly(c, [[x1, z2, FH - 0.22], [x2, z2, FH - 0.22], [x2, z2, FH], [x1, z2, FH]], COL.slab.l, COL.slab.s);
      c.save(); poly(c, [[x1, z1, FH], [x2, z1, FH], [x2, z2, FH], [x1, z2, FH]]); c.clip(); c.drawImage(this.L2, BX0, BY0, BW, BH); c.restore();
      poly(c, [[x1, z1, FH], [x2, z1, FH], [x2, z2, FH], [x1, z2, FH]], null, COL.slab.s);
    } });
    slab(0, 0, W.W, 5); slab(W.platform.x1, 5, W.platform.x2, W.platform.z2);
    // 가구
    for (const o of W.furniture) {
      const y1 = o.f * FH, b = { x1: o.x1, z1: o.z1, x2: o.x2, z2: o.z2, y1, y2: y1 + o.h, kind: o.kind };
      if (o.kind === 'chute') continue;
      if (o.kind === 'rail') { b.draw = c => { const a = c.globalAlpha; c.globalAlpha = a * 0.45; boxF(c, b, { t: '#ffffff', l: '#f4f3f8', r: '#e9e6ef', s: 'rgba(120,110,140,.35)' }); c.globalAlpha = a; line3(c, [[o.x1, o.z2, y1 + o.h], [o.x2, o.z2, y1 + o.h]], '#a49cb3', 1.2); }; add(b); continue; }
      if (o.kind === 'column') { b.draw = c => boxF(c, b, COL.W); add(b); continue; }
      b.draw = c => {
        boxF(c, b, COL[o.col] || COL.W);
        if (o.kind === 'shelf') { const bc = ['#f2c418', '#ffffff', '#b9b0cc', '#8c839e', '#f6dd7a']; let k = 0; for (const yy of [0.12, 0.52, 0.9]) { let x = o.x1 + 0.08; while (x < o.x2 - 0.12) { const w = 0.07 + ((k * 37) % 5) * 0.02; poly(c, [[x, o.z2 + 0.002, y1 + yy], [x + w, o.z2 + 0.002, y1 + yy], [x + w, o.z2 + 0.002, y1 + yy + 0.24 + (k % 3) * 0.03], [x, o.z2 + 0.002, y1 + yy + 0.24 + (k % 3) * 0.03]], bc[k % 5], 'rgba(90,80,110,.3)', 0.4); x += w + 0.015; k++; } } }
        if (o.kind === 'cubby') for (let k = 0; k < 3; k++) poly(c, [[o.x2 + 0.002, o.z1 + 0.2 + k * 0.65, y1 + 0.25], [o.x2 + 0.002, o.z1 + 0.65 + k * 0.65, y1 + 0.25], [o.x2 + 0.002, o.z1 + 0.65 + k * 0.65, y1 + 0.75], [o.x2 + 0.002, o.z1 + 0.2 + k * 0.65, y1 + 0.75]], ['#f6dd7a', '#ffffff', '#cfc8de'][k], 'rgba(90,80,110,.3)', 0.4);
        if (o.kind === 'sink') for (const z of [1.9, 2.6]) quad(c, o.x1 + 0.1, z, o.x2 - 0.1, z + 0.35, y1 + o.h + 0.003, '#dfe6ee', 'rgba(90,100,120,.35)');
      };
      add(b);
    }
    for (const x of [13.25, 14.1, 14.95]) { const b = { x1: x, z1: 0.15, x2: x + 0.36, z2: 0.55, y1: FH, y2: FH + 0.35, kind: 'toilet' }; b.draw = c => boxF(c, b, COL.W); add(b); }
    for (const s of W.seats) { const b = { x1: s.x - 0.15, z1: s.z - 0.15, x2: s.x + 0.15, z2: s.z + 0.15, y1: 0, y2: 0.2, kind: 'seat' }; b.draw = c => boxF(c, b, COL.W); add(b); }
    // 계단 (단마다 상자, 레인 색 구분)
    const laneCol = { up: '#fbf2c8', down: '#ece8f5', both: '#fbfafd' };
    for (let k = 0; k < S.N; k++) {
      const f1 = k < S.n1, kk = f1 ? k : k - S.n1, xs = S.x0 + (f1 ? 0 : S.F1 + S.L) + kk * S.T, top = (k + 1) * S.r;
      const b = { x1: xs, z1: S.zIn, x2: xs + S.T, z2: S.zOut, y1: 0, y2: top, kind: 'step', level: 0 };
      b.draw = c => { boxF(c, b, COL.step); if (S.nL > 1) for (const l of S.lanes) quad(c, xs + 0.03, l.z - S.w / S.nL / 2 + 0.05, xs + S.T - 0.01, l.z + S.w / S.nL / 2 - 0.05, top + 0.002, laneCol[l.dir]); this.riskTint(c, k, xs, xs + S.T, top); line3(c, [[xs + 0.01, S.zIn, top], [xs + 0.01, S.zOut, top]], '#d8a400', 1.6); };
      add(b);
    }
    { const b = { x1: S.x0 + S.F1, z1: S.zIn, x2: S.x0 + S.F1 + S.L, z2: S.zOut, y1: 0, y2: S.r * S.n1, kind: 'step', level: 0 }; b.draw = c => { boxF(c, b, COL.step); this.riskTint(c, S.N, b.x1, b.x2, b.y2); if (S.nL > 1) for (const l of S.lanes) { const [ax, ay] = iso(b.x1 + S.L / 2, l.z, b.y2); c.fillStyle = l.dir === 'up' ? '#d8a400' : '#8a7fb6'; c.beginPath(); const d = l.dir === 'up' ? 1 : -1; c.moveTo(ax + d * 9, ay + d * 4.5); c.lineTo(ax - d * 2 + 4, ay - d * 1 - 4); c.lineTo(ax - d * 2 - 4, ay - d * 1 + 4); c.fill(); } }; add(b); }
    // 손잡이 레일 (시나리오 B) 또는 일반 벽 난간 (시나리오 A)
    const railSides = new Set(sim.rails.map(r => r.side));
    for (const side of ['outer', 'inner']) {
      const z = side === 'outer' ? S.zOut : S.zIn, rail = sim.rails.find(r => r.side === side);
      const b = { x1: S.x0 - 0.6, x2: S.xTop + 0.6, z1: side === 'outer' ? z : z - 0.06, z2: side === 'outer' ? z + 0.06 : z, y1: 0, y2: FH + 1.0, kind: 'rail', level: 0, rail };
      b.draw = c => rail ? this.drawRail(c, rail) : this.drawHandrail(c, z);
      add(b);
    }
    // 미끄럼틀
    { const b = { x1: 13.3, z1: 5.0, x2: 14.1, z2: 9.3, y1: 0, y2: FH + 0.1, kind: 'chute', level: 1 }; b.draw = c => this.drawChute(c); add(b); }
    this.D = this.topo(D);
  }
  topo(D) {
    const n = D.length, adj = D.map(() => []), indeg = new Array(n).fill(0), eps = 1e-3;
    const ov = (A, B) => A.sx0 < B.sx1 && B.sx0 < A.sx1 && A.sy0 < B.sy1 && B.sy0 < A.sy1;
    const before = (A, B) => {
      if (A.x2 <= B.x1 + eps || A.z2 <= B.z1 + eps) return true; if (B.x2 <= A.x1 + eps || B.z2 <= A.z1 + eps) return false;
      if (A.y2 <= B.y1 + eps) return true; if (B.y2 <= A.y1 + eps) return false;
      return (A.x1 + A.z1) < (B.x1 + B.z1);
    };
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { if (!ov(D[i], D[j])) continue; if (before(D[i], D[j])) { adj[i].push(j); indeg[j]++; } else { adj[j].push(i); indeg[i]++; } }
    const key = o => o.x1 + o.z1 + o.y1 * 0.1, out = [], ready = [];
    for (let i = 0; i < n; i++) if (!indeg[i]) ready.push(i);
    while (ready.length) { ready.sort((a, b) => key(D[b]) - key(D[a])); const i = ready.pop(); out.push(D[i]); for (const j of adj[i]) if (--indeg[j] === 0) ready.push(j); }
    if (out.length < n) for (let i = 0; i < n; i++) if (!out.includes(D[i])) out.push(D[i]);
    return out;
  }

  // 안전 히트맵: 단을 100번 지날 때 예상 휘청임을 고정 눈금(SAFETY.heatFull)으로 칠함
  riskTint(c, k, x1, x2, y) {
    if (!this.safeOn) return; const sf = this.sim.safe, N = sf.riskN[k]; if (!N || N < 3) return;
    const n = Math.min(1, sf.riskSum[k] / N * 100 / SAFETY.heatFull), S = this.sim.world.stair;   // 고정 눈금: A와 B를 같은 기준으로 칠함
    quad(c, x1 + 0.01, S.zIn + 0.02, x2 - 0.01, S.zOut - 0.02, y + 0.003, `rgba(226,74,58,${(0.06 + 0.42 * n * n).toFixed(3)})`);
  }
  /* ------------------------------------------------------------ special drawables */
  drawHandrail(c, z) {
    const S = this.sim.world.stair, pts = []; for (let s = -0.25; s <= S.run + 0.25; s += 0.2) pts.push([S.x0 + s, z, railY(S, s) + 0.05]);
    for (let s = 0; s <= S.run; s += 0.85) line3(c, [[S.x0 + s, z, S.height(s + 0.01)], [S.x0 + s, z, railY(S, s) + 0.05]], '#b8b1c6', 1);
    line3(c, pts, '#9a92ab', 1.6);
  }
  drawRail(c, r) {
    const S = this.sim.world.stair, ext = railExt(r.handles.length), pts = [];
    for (let s = -ext; s <= S.run + ext + 1e-6; s += 0.15) pts.push([S.x0 + s, r.z, railY(S, s)]);
    for (let s = -ext + 0.05; s <= S.run + ext; s += 0.9) { const fy = s < 0 ? 0 : s > S.run ? S.N * S.r : S.height(s + 0.01); line3(c, [[S.x0 + s, r.z, fy], [S.x0 + s, r.z, railY(S, s)]], '#bdb6ca', 1.1); }
    const rz = r.z - r.inward * HANDLE.retOff, ret = pts.map(p => [p[0], rz, p[2] - HANDLE.retDrop]);
    line3(c, ret, '#a9a1b8', 3); line3(c, ret, '#e9e6ef', 1.6);
    line3(c, pts, '#8f879f', 5.2); line3(c, pts, '#fbfbfd', 3.4); line3(c, pts.map(p => [p[0], p[1], p[2] - 0.02]), 'rgba(140,130,160,.45)', 0.8);
    for (const end of [-ext, S.run + ext]) { const [x, y] = iso(S.x0 + end, r.z, railY(S, end)); c.fillStyle = '#f2c418'; c.strokeStyle = '#b88f00'; c.lineWidth = 0.8; rr(c, x - 4, y - 3, 8, 6, 2); c.fill(); c.stroke(); }
    // 호출 버튼 (레일 양 끝)
    for (const end of ['bottom', 'top']) { const s = end === 'bottom' ? -ext - 0.15 : S.run + ext + 0.15, fy = end === 'bottom' ? 0 : S.N * S.r, [x, y] = iso(S.x0 + s, r.z, fy + 0.85); line3(c, [[S.x0 + s, r.z, fy], [S.x0 + s, r.z, fy + 0.8]], '#9a92ab', 1.4); const pressed = this.sim.rails && r.handles.some(h => h.state === 'move' && h.target === end); c.fillStyle = pressed ? '#f08a24' : '#f2c418'; c.strokeStyle = '#ffffff'; c.lineWidth = 1.4; c.beginPath(); c.arc(x, y, pressed ? 3.4 + Math.sin(this.t * 10) * 0.6 : 3, 0, 7); c.fill(); c.stroke(); }
    // 손잡이: 잡고 있을 때(held)는 계단 안쪽으로 다 늘어난 막대, 대기(park)·귀환(move) 중에는 디자인 원리 페이지의 프로토타입처럼
    // 벽 쪽으로 줄어들어 거의 동그라미가 됨. 펴고 접히는 동안(grab 포함)은 _f(0 = 다 늘어남, 1 = 다 줄어듦)로 부드럽게 이어짐
    const kf = 1 - Math.exp(-(this._dt || 0.016) * 7);
    for (const h of r.handles) {
      const x = S.x0 + h.s, base = railY(S, h.s), folded = h.state === 'park' || h.state === 'move', goal = folded ? 1 : 0;
      h._f = h._f == null ? goal : h._f + (goal - h._f) * kf; if (Math.abs(h._f - goal) < 0.01) h._f = goal;
      const f = h._f, e = f * f * (3 - 2 * f), rz = r.z - r.inward * HANDLE.retOff, dr = HANDLE.retDrop;
      const bz = r.z + (rz - r.z) * e, by = base - dr * e + 0.01 * e, len = HANDLE.reach * (1 - e);
      if (len > 0.015) { const tip = [x, bz + r.inward * len, by]; line3(c, [[x, bz, by], tip], '#b88f00', 5.4); line3(c, [[x, bz, by], tip], '#f2c418', 3.8);
        const [tx, ty] = iso(...tip); c.fillStyle = '#f2c418'; c.beginPath(); c.arc(tx, ty, 2.4 * (1 - e) + 0.6, 0, 7); c.fill(); }
      if (e > 0.02) {   // 줄어든 손잡이: 레일 방향으로 아주 짧은 캡슐 = 거의 동그라미
        const hl = 0.035 * e, y0 = railY(S, h.s - hl) - dr * e + 0.01, y1 = railY(S, h.s + hl) - dr * e + 0.01, cap = c.lineCap; c.lineCap = 'round';
        line3(c, [[x - hl, bz, y0], [x + hl, bz, y1]], '#b88f00', 3 + 4.2 * e); line3(c, [[x - hl, bz, y0], [x + hl, bz, y1]], '#f2c418', 1.6 + 3.6 * e); c.lineCap = cap;
      }
      if (h.state === 'move') { const sg = h.target === 'bottom' ? -1 : 1; for (let k = 1; k <= 3; k++) { const ds = 0.06 + k * 0.12, [mx, my] = iso(x - sg * ds, rz, railY(S, h.s - sg * ds) - dr + 0.02); c.fillStyle = `rgba(242,196,24,${0.65 - k * 0.17})`; c.beginPath(); c.arc(mx, my, 1.7, 0, 7); c.fill(); } }
    }
  }
  handleTip(a) { const h = a.handle, r = a.rail, S = this.sim.world.stair; if (!h || !r) return null; return iso(S.x0 + h.s, r.z + r.inward * HANDLE.reach, railY(S, h.s)); }
  drawChute(c) {
    const FH = this.sim.world.FH, n = 16, X = 13.7, z0 = 5.0, z1 = 9.0, prof = u => 0.32 + (FH + 0.05 - 0.32) * Math.pow(1 - u, 1.15);
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n, za = z0 + (z1 - z0) * u0, zb = z0 + (z1 - z0) * u1, ya = prof(u0), yb = prof(u1);
      poly(c, [[X + 0.4, za, ya], [X + 0.4, zb, yb], [X + 0.4, zb, yb - 0.08], [X + 0.4, za, ya - 0.08]], '#d4a70c');
      poly(c, [[X - 0.4, za, ya], [X + 0.4, za, ya], [X + 0.4, zb, yb], [X - 0.4, zb, yb]], '#f2c418', 'rgba(150,110,0,.35)');
      line3(c, [[X - 0.4, za, ya + 0.12], [X - 0.4, zb, yb + 0.12]], '#ffffff', 2.2); line3(c, [[X + 0.4, za, ya + 0.12], [X + 0.4, zb, yb + 0.12]], '#ffffff', 2.2);
    }
    boxF(c, { x1: 13.25, z1: 8.95, x2: 14.15, z2: 9.45, y1: 0, y2: 0.3 }, { t: '#f6e7a0', l: '#efd97a', r: '#dfc45e', s: 'rgba(150,110,0,.35)' });
  }

  /* ------------------------------------------------------------ people */
  drawPerson(c, a, alpha) {
    const T = a.kind === 'teacher', s = a.size, st = a.state; let [gx, gy] = iso(a.x, a.z, a.y);
    if (a.fall > 0) return this.drawFallen(c, a, alpha, gx, gy);
    if (a.wob > 0) gx += Math.sin(this.t * 48) * 1.8 * Math.min(1, a.wob / 0.3);
    const scrDir = Math.sin(a.hd) - Math.cos(a.hd) >= 0 ? 1 : -1;
    const sit = ['reading', 'crafting', 'idle', 'eating', 'listening', 'sliding', 'treated'].includes(st) || (st === 'restroom' && a.cur && a.cur.k === 'act' && false);
    const moving = st === 'walking' || st === 'spawn' || st === 'leaving' || st === 'climbing' || st === 'descending' || (a.path && a.cur && a.cur.k === 'act' && a.pi < a.path.length);
    let bob = moving ? Math.abs(Math.sin(a.phase)) * 1.4 : 0;
    if (st === 'playing' && !moving) bob = Math.max(0, Math.sin(this.t * 5 + a.id)) * 2.2;
    if (st === 'grabbing') bob = Math.abs(Math.sin(this.t * 6)) * 0.8;
    c.globalAlpha = alpha * a.alpha;
    const sel = this.selected === a.id, hov = this.hover === a.id;
    if (sel || hov) { c.strokeStyle = sel ? '#f2c418' : 'rgba(242,196,24,.6)'; c.lineWidth = 2.4; c.beginPath(); c.ellipse(gx, gy, 11 * (T ? 1.2 : 1), 5.5 * (T ? 1.2 : 1), 0, 0, 7); c.stroke(); }
    c.fillStyle = 'rgba(60,50,80,.18)'; c.beginPath(); c.ellipse(gx, gy, (T ? 8 : 6.4) * s, (T ? 4 : 3.2) * s, 0, 0, 7); c.fill();
    const px = gx, py = gy - bob - (sit ? 3.5 * s : 0), sw = moving ? Math.sin(a.phase) * 2.4 * s : 0;
    const hu = T ? 0 : this.hurtOf(a);   // 넘어진 아이는 붉게, 보건실 치료 게이지가 차는 만큼 원래 색으로
    const body = T ? '#3f3b48' : mixHex(a.tone, '#e0412f', 0.9 * hu), hair = T ? '#2f2c37' : mixHex('#3d3946', '#a52a1f', 0.8 * hu), skin = T ? '#4a4655' : mixHex('#57525f', '#d8584a', 0.85 * hu);
    c.lineCap = 'round';
    if (T) {
      const hip = py - 15, top = hip - 17;
      c.strokeStyle = body; c.lineWidth = 3.2; c.beginPath(); c.moveTo(px - 2, hip); c.lineTo(px - 2 + sw, py - 0.5); c.moveTo(px + 2, hip); c.lineTo(px + 2 - sw, py - 0.5); c.stroke();
      c.fillStyle = body; c.beginPath(); c.moveTo(px - 5, hip + 1); c.lineTo(px - 4.4, top + 3); c.quadraticCurveTo(px - 4.4, top, px, top); c.quadraticCurveTo(px + 4.4, top, px + 4.4, top + 3); c.lineTo(px + 5, hip + 1); c.closePath(); c.fill();
      c.fillStyle = '#f2c418'; rr(c, px - 3.2, top + 5, 6.4, hip - top - 3, 1.5); c.fill();
      c.strokeStyle = body; c.lineWidth = 2.4; c.beginPath(); c.moveTo(px - 4.2, top + 3); c.lineTo(px - 5.6 - sw * 0.6, top + 12); c.moveTo(px + 4.2, top + 3); c.lineTo(px + 5.6 + sw * 0.6, top + 12); c.stroke();
      c.fillStyle = skin; c.beginPath(); c.arc(px, top - 5, 4.8, 0, 7); c.fill(); c.fillStyle = hair; c.beginPath(); c.arc(px, top - 6.2, 4.8, Math.PI * 1.05, Math.PI * 1.95); c.fill();
      a._sy = top - 3; a._sx = px; c.globalAlpha = 1; return;
    }
    // 어린이: 큰 머리, 짧은 몸통과 팔다리
    const hip = py - (sit ? 2.5 : 7.5) * s, top = hip - 8.5 * s, hr = 6.1 * s, hy = top - hr + 1.2 * s;
    if (sit) { c.strokeStyle = body; c.lineWidth = 2.8 * s; c.beginPath(); c.moveTo(px - 2 * s, hip); c.lineTo(px + 3.6 * scrDir * s, hip + 2 * s); c.moveTo(px + 1.2 * s, hip); c.lineTo(px + 5 * scrDir * s, hip + 1.2 * s); c.stroke(); }
    else { c.strokeStyle = body; c.lineWidth = 2.9 * s; c.beginPath(); c.moveTo(px - 1.7 * s, hip); c.lineTo(px - 1.7 * s + sw, py - 0.6); c.moveTo(px + 1.7 * s, hip); c.lineTo(px + 1.7 * s - sw, py - 0.6); c.stroke(); }
    c.fillStyle = body; c.beginPath(); const wb = (a.hair === 'pig' || a.hair === 'bob' ? 5.4 : 4.8) * s; c.moveTo(px - wb, hip + 0.5); c.lineTo(px - 3.6 * s, top + 2.4 * s); c.quadraticCurveTo(px - 3.6 * s, top, px, top); c.quadraticCurveTo(px + 3.6 * s, top, px + 3.6 * s, top + 2.4 * s); c.lineTo(px + wb, hip + 0.5); c.closePath(); c.fill();
    c.strokeStyle = body; c.lineWidth = 2.3 * s; c.beginPath();
    const S0 = this.sim.world.stair, tip = a.handle && (st === 'climbing' || st === 'descending' || st === 'grabbing' || st === 'wobbling') ? this.handleTip(a)
      : a.mode === 'stair' && a.sup === 'wall' && a.kind === 'kid' ? iso(a.x, a.twSide > 0 ? S0.zOut : S0.zIn, railY(S0, a.s) + 0.05) : null;
    if (tip) { c.moveTo(px + 2.6 * s, top + 2.2 * s); c.lineTo(tip[0], tip[1]); c.moveTo(px - 2.6 * s, top + 2.2 * s); c.lineTo(px - 4 * s + sw * 0.4, top + 7 * s); }
    else if (st === 'reading') { c.moveTo(px - 3 * s, top + 2 * s); c.lineTo(px + scrDir * 3 * s, top + 5 * s); c.moveTo(px + 3 * s, top + 2 * s); c.lineTo(px + scrDir * 5 * s, top + 5 * s); }
    else if (st === 'sliding' || (st === 'playing' && !moving && a.id % 3 === 0)) { c.moveTo(px - 3 * s, top + 2 * s); c.lineTo(px - 5.5 * s, top - 4 * s); c.moveTo(px + 3 * s, top + 2 * s); c.lineTo(px + 5.5 * s, top - 4 * s); }
    else { const aw = st === 'playing' ? Math.sin(this.t * 6 + a.id) * 2 * s : 0; c.moveTo(px - 3.3 * s, top + 2.2 * s); c.lineTo(px - 4.6 * s - sw * 0.5 + aw, top + 7.2 * s); c.moveTo(px + 3.3 * s, top + 2.2 * s); c.lineTo(px + 4.6 * s + sw * 0.5 - aw, top + 7.2 * s); }
    c.stroke();
    if (st === 'reading') { c.fillStyle = '#f2c418'; c.fillRect(px + scrDir * 2 * s - 2.5 * s, top + 3.6 * s, 5 * s, 3.2 * s); }
    if (st === 'eating') { c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(px + scrDir * 4 * s, hip - 1 * s, 2.6 * s, 1.2 * s, 0, 0, 7); c.fill(); }
    c.fillStyle = skin; c.beginPath(); c.arc(px, hy, hr, 0, 7); c.fill();
    c.fillStyle = hair; c.beginPath();
    if (a.hair === 'bob') { c.arc(px, hy - 0.6 * s, hr + 0.6 * s, Math.PI * 0.92, Math.PI * 2.08); c.lineTo(px + hr + 0.6 * s, hy + 2.6 * s); c.lineTo(px - hr - 0.6 * s, hy + 2.6 * s); c.closePath(); c.fill(); }
    else { c.arc(px, hy - 0.8 * s, hr * 0.98, Math.PI * 1.02, Math.PI * 1.98); c.fill(); }
    if (a.hair === 'pig') { c.beginPath(); c.arc(px - hr - 1 * s, hy + 0.6 * s, 2.1 * s, 0, 7); c.arc(px + hr + 1 * s, hy + 0.6 * s, 2.1 * s, 0, 7); c.fill(); }
    if (a.hair === 'pony') { c.beginPath(); c.ellipse(px - scrDir * (hr + 0.8 * s), hy + 1.6 * s, 1.6 * s, 3 * s, 0, 0, 7); c.fill(); }
    if (a.hair === 'bun') { c.beginPath(); c.arc(px, hy - hr - 0.4 * s, 2.3 * s, 0, 7); c.fill(); }
    if (a.hair === 'cap') { c.fillStyle = '#f2c418'; c.beginPath(); c.arc(px, hy - 1 * s, hr + 0.3 * s, Math.PI, Math.PI * 2); c.fill(); c.fillRect(px + (scrDir > 0 ? 0 : -hr - 3 * s), hy - 1.6 * s, hr + 3 * s, 1.6 * s); }
    if (a.waitKind === 'handle' && st === 'waiting') { c.fillStyle = '#f2c418'; c.beginPath(); c.arc(px + 6 * s, hy - hr - 3, 2.6, 0, 7); c.fill(); }
    if (sel) { c.fillStyle = '#f2c418'; c.beginPath(); const ty = hy - hr - 6; c.moveTo(px - 4.5, ty - 6); c.lineTo(px + 4.5, ty - 6); c.lineTo(px, ty); c.closePath(); c.fill(); }
    a._sx = px; a._sy = hy; c.globalAlpha = 1;
  }

  // 다친 정도 0~1: 넘어져 있거나 선생님을 기다리는 동안 1, 보건실 치료 중에는 남은 치료 시간 비율(게이지가 차면 0)
  hurtOf(a) {
    if (a.kind !== 'kid') return 0; if (a.fall > 0) return 1;
    const st = a.cur; if (st && st.k === 'act' && st.act === 'treat' && st.dur) return Math.max(0, Math.min(1, st.t / st.dur));
    return a.injured ? 1 : 0;
  }
  drawFallen(c, a, alpha, gx, gy) {
    const s = a.size, p = 0.5 + 0.5 * Math.sin(this.t * 8), body = mixHex(a.tone, '#e0412f', 0.9), head = mixHex('#57525f', '#d8584a', 0.85);
    c.globalAlpha = alpha * a.alpha;
    c.strokeStyle = `rgba(226,74,58,${0.35 + 0.4 * p})`; c.lineWidth = 2.4; c.beginPath(); c.ellipse(gx, gy, 15 + 3 * p, 7.5 + 1.5 * p, 0, 0, 7); c.stroke();
    c.fillStyle = 'rgba(60,50,80,.2)'; c.beginPath(); c.ellipse(gx, gy, 11 * s, 4 * s, -0.25, 0, 7); c.fill();
    c.fillStyle = body; c.beginPath(); c.ellipse(gx + 2 * s, gy - 2.5 * s, 8 * s, 3.4 * s, -0.25, 0, 7); c.fill();
    c.strokeStyle = body; c.lineWidth = 2.4 * s; c.lineCap = 'round'; c.beginPath(); c.moveTo(gx + 8 * s, gy - 4 * s); c.lineTo(gx + 12 * s, gy - 1 * s); c.moveTo(gx - 3 * s, gy - 5 * s); c.lineTo(gx - 6 * s, gy - 10 * s); c.stroke();
    c.fillStyle = head; c.beginPath(); c.arc(gx - 7 * s, gy - 1 * s, 5.4 * s, 0, 7); c.fill();
    a._sx = gx; a._sy = gy - 6; c.globalAlpha = 1;
  }
  // 보건실 치료 게이지: 머리 위에서 차오르고, 다 차면 아이가 나감
  drawGauges(c) {
    for (const a of this.sim.agents) {
      const st = a.cur; if (a.state !== 'treated' || !st || st.k !== 'act' || st.act !== 'treat' || a._sx == null || !this.visible(a)) continue;
      const al = this.levelAlpha(this.agentLevel(a)); if (al < 0.05) continue;
      const p = Math.max(0, Math.min(1, 1 - st.t / st.dur)), w = 22, h = 5, x = a._sx - w / 2 + 4, y = a._sy - 13;
      c.globalAlpha = al;
      c.fillStyle = 'rgba(255,255,255,.92)'; rr(c, x - 10, y - 4, w + 13, h + 8, 6.5); c.fill(); c.strokeStyle = 'rgba(80,70,100,.14)'; c.lineWidth = 0.8; c.stroke();
      c.fillStyle = '#e8766a'; c.fillRect(x - 7, y + 1.6, 6, 1.8); c.fillRect(x - 4.9, y - 0.5, 1.8, 6);   // 십자
      c.fillStyle = 'rgba(46,155,104,.18)'; rr(c, x, y, w, h, 2.5); c.fill();
      if (p > 0) { c.fillStyle = '#2e9b68'; rr(c, x, y, Math.max(h, w * p), h, 2.5); c.fill(); }
      c.globalAlpha = 1;
    }
  }
  // 안전 보기: 계단 위 아이마다 이동 방향·몸 방향 화살표와 3점 지지(발 2 + 손 1) 표시, 휘청임 자리 표시
  drawSafety(c) {
    const sim = this.sim, S = sim.world.stair, now = sim.time;
    for (const m of sim.marks) {
      const age = now - m.t, k = 1 - age / SAFETY.markLife; if (k <= 0) continue;
      const [x, y] = iso(m.x, m.z, m.y + 0.01), col = m.kind === 'fall' ? '226,74,58' : '240,138,36', pop = Math.min(1, age * 3);
      c.globalAlpha = k; c.strokeStyle = `rgb(${col})`; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, 7 + 6 * pop, 3.5 + 3 * pop, 0, 0, 7); c.stroke();
      c.fillStyle = `rgba(${col},.22)`; c.fill(); c.globalAlpha = 1;
    }
    for (const a of sim.onStair) {
      if (a.kind !== 'kid' || a._sx == null || !a.sup) continue;
      const sign = a.dir === 'up' ? 1 : -1, L = 0.55, y0 = a.y + 0.04, tw = a.twist * Math.PI / 180, aligned = a.twist < 10;
      const arrow = (dx, dz, col, w) => { const [x0, yy0] = iso(a.x, a.z, y0), [x1, yy1] = iso(a.x + dx, a.z + dz, y0); const ang = Math.atan2(yy1 - yy0, x1 - x0); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, yy0); c.lineTo(x1, yy1); c.stroke(); c.beginPath(); c.moveTo(x1 + Math.cos(ang) * 4, yy1 + Math.sin(ang) * 4); c.lineTo(x1 + Math.cos(ang + 2.4) * 5, yy1 + Math.sin(ang + 2.4) * 5); c.lineTo(x1 + Math.cos(ang - 2.4) * 5, yy1 + Math.sin(ang - 2.4) * 5); c.closePath(); c.fill(); };
      if (a.fall <= 0) {
        arrow(sign * L, 0, 'rgba(29,28,34,.55)', 3.2);                                          // 이동 방향
        arrow(sign * L * Math.cos(tw), a.twSide * L * Math.sin(tw), aligned ? '#f2c418' : '#e24a3a', 1.8); // 몸·시선 방향
      }
      const hx = a._sx, hy = a._sy - 6.1 * a.size - 7, bad = a.fall > 0, wob = a.wob > 0, hand = a.sup !== 'none';
      const dot = (x, on, red) => { c.beginPath(); c.arc(x, hy, 2.6, 0, 7); if (on) { c.fillStyle = red ? '#e24a3a' : '#2e9b68'; c.fill(); } else { c.fillStyle = 'rgba(255,255,255,.9)'; c.fill(); c.strokeStyle = '#9a92ab'; c.lineWidth = 1.2; c.stroke(); } };
      if (wob || bad) { const ty = hy - 2; c.fillStyle = bad ? '#e24a3a' : '#f08a24'; rr(c, hx - (bad ? 19 : 22), ty - 7, bad ? 38 : 44, 14, 7); c.fill(); c.fillStyle = '#fff'; c.font = '700 9.5px "IBM Plex Sans KR",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(bad ? '넘어짐' : '휘청!', hx, ty + 0.5); }
    }
  }

  /* ------------------------------------------------------------ frame */
  frame(dt, sdt = dt) {
    this.t += dt; this._dt = dt;
    const k = 1 - Math.exp(-dt * 9);
    for (const p of ['s', 'x', 'y']) this.cam[p] = lerp(this.cam[p], this.tcam[p], k);
    const fv = this.floorView, tg = { f1: fv === '2F' ? 0.22 : 1, f2: fv === '1F' ? 0 : 1, slab: fv === 'both' ? 0.62 : 1 };
    const ka = 1 - Math.exp(-dt * 7); for (const p in tg) this.al[p] = lerp(this.al[p], tg[p], ka);
    // 히트맵 누적
    for (const a of this.sim.agents) if (a.kind === 'kid' && a.mode === 'floor') { const i = Math.floor(a.z / 0.4) * 40 + Math.floor(a.x / 0.4); if (i >= 0 && i < 1120) this.heat[a.f][i] += sdt; }
    this.render();
  }
  agentLevel(a) { return a.mode === 'stair' ? 0 : a.mode === 'slide' ? 1 : (a.f === 1 ? 2 : 1); }
  levelAlpha(l) { return l === 0 ? 1 : l === 2 ? this.al.f2 : this.al.f1; }
  render() {
    const c = this.ctx, d = this.dpr, cam = this.cam, sim = this.sim;
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, this.cw, this.ch);
    c.setTransform(d * cam.s, 0, 0, d * cam.s, d * cam.x, d * cam.y);
    c.globalAlpha = this.al.f1; c.drawImage(this.L1, BX0, BY0, BW, BH); c.globalAlpha = 1;
    if (this.heatOn) this.drawHeat(c);
    if (this.journey || this.selected != null) this.drawTrails(c);
    const ags = sim.agents.slice().sort((p, q) => (p.x + p.z) - (q.x + q.z) || p.y - q.y), done = new Uint8Array(ags.length);
    const sx = ags.map(a => (a.x - a.z) * HW);
    for (const b of this.D) {
      const la = this.levelAlpha(b.level); if (la < 0.02) continue;
      for (let i = 0; i < ags.length; i++) {
        if (done[i]) continue; const a = ags[i];
        if (a.x < b.x2 && a.z < b.z2 && a.y < b.y2 - 0.05 && sx[i] + 12 > b.sx0 && sx[i] - 12 < b.sx1 && !(b.kind === 'chute' && a.mode === 'slide')) { done[i] = 1; const al = this.levelAlpha(this.agentLevel(a)); if (al > 0.02 && this.visible(a)) this.drawPerson(c, a, Math.min(1, al)); }
      }
      c.globalAlpha = la; b.draw(c); c.globalAlpha = 1;
    }
    for (let i = 0; i < ags.length; i++) if (!done[i]) { const a = ags[i], al = this.levelAlpha(this.agentLevel(a)); if (al > 0.02 && this.visible(a)) this.drawPerson(c, a, Math.min(1, al)); }
    if (this.safeOn) this.drawSafety(c);
    this.drawGauges(c);
    c.setTransform(d, 0, 0, d, 0, 0);
    if (this.labelsOn) this.drawLabels(c);
  }
  visible(a) { const fv = this.floorView; if (fv === 'both') return true; const l = this.agentLevel(a); return l === 0 || (fv === '1F' ? l === 1 : l === 2); }
  drawHeat(c) {
    for (let f = 0; f < 2; f++) {
      const al = f ? this.al.f2 : this.al.f1; if (al < 0.05) continue; const H = this.heat[f]; let m = 0; for (const v of H) if (v > m) m = v; if (m <= 0) continue;
      for (let i = 0; i < H.length; i++) { const v = H[i]; if (v < m * 0.03) continue; const kk = Math.sqrt(v / m), x = (i % 40) * 0.4, z = Math.floor(i / 40) * 0.4; c.globalAlpha = al; quad(c, x, z, x + 0.4, z + 0.4, f * 3 + 0.01, kk > 0.65 ? `rgba(240,128,30,${(0.3 + 0.5 * kk).toFixed(2)})` : `rgba(242,196,24,${(0.15 + 0.55 * kk).toFixed(2)})`); }
      c.globalAlpha = 1;
    }
  }
  drawTrails(c) {
    for (const a of this.sim.agents) {
      const sel = this.selected === a.id; if (!sel && (!this.journey || a.kind !== 'kid' || !this.visible(a))) continue;
      const tr = a.trail; if (tr.length < 2) continue;
      c.lineCap = 'round'; c.lineJoin = 'round';
      let prev = null;
      for (const p of [...tr, { x: a.x, y: a.y, z: a.z, c: a.mode === 'stair' ? a.dir : a.mode === 'slide' ? 'slide' : 'walk' }]) {
        if (prev) { const [x0, y0] = iso(prev.x, prev.z, prev.y + 0.03), [x1, y1] = iso(p.x, p.z, p.y + 0.03); c.strokeStyle = p.c === 'walk' ? (sel ? '#5a5468' : TRAIL.walk) : TRAIL[p.c]; c.globalAlpha = sel ? 0.95 : (p.c === 'walk' ? 1 : 0.7); c.lineWidth = sel ? 3 : (p.c === 'walk' ? 1 : 1.6); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
        prev = p;
      }
      c.globalAlpha = 1;
    }
  }
  drawLabels(c) {
    const sim = this.sim, st = this.stats || sim.stats(), W = sim.world, S = W.stair;
    c.font = '500 12.5px "IBM Plex Sans KR",sans-serif'; c.textBaseline = 'middle';
    const pill = (text, num, ix, iy, alpha, kind) => {
      if (alpha < 0.05) return; const [x, y] = this.toScreen(ix, iy); c.globalAlpha = alpha;
      const tw = c.measureText(text).width, nw = num == null ? 0 : Math.max(20, c.measureText(num).width + 10), w = tw + (num == null ? 20 : nw + 18);
      c.fillStyle = kind === 'key' ? '#1d1c22' : 'rgba(255,255,255,.95)'; rr(c, x - w / 2, y - 11.5, w, 23, 11.5); c.fill(); if (kind !== 'key') { c.strokeStyle = 'rgba(80,70,100,.16)'; c.lineWidth = 1; c.stroke(); }
      c.fillStyle = kind === 'key' ? '#ffffff' : '#1d1c22'; c.textAlign = 'left'; c.fillText(text, x - w / 2 + 10, y + 0.5);
      if (num != null) { c.fillStyle = kind === 'over' ? '#f08a24' : '#f2c418'; rr(c, x + w / 2 - nw - 4, y - 8, nw, 16, 8); c.fill(); c.fillStyle = '#1d1c22'; c.textAlign = 'center'; c.font = '700 12px "IBM Plex Sans KR",sans-serif'; c.fillText(num, x + w / 2 - nw / 2 - 4, y + 0.5); c.font = '500 12.5px "IBM Plex Sans KR",sans-serif'; }
      c.globalAlpha = 1;
    };
    for (const z of W.zones) {
      const under = z.f === 0 && z.z2 <= 5, al = z.f ? this.al.f2 : this.al.f1 * (under ? (this.floorView === '1F' ? 1 : 0.85) : 1);
      const [ix, iy] = iso(under ? z.x1 + 1.4 : (z.x1 + z.x2) / 2, z.kind === 'slide' ? z.z2 - 0.3 : under ? z.z2 - 0.5 : (z.z1 + z.z2) / 2, z.f * 3);
      const n = st.zones ? st.zones[z.id] || 0 : 0; pill(z.name, String(n), ix, iy, al, n > z.cap ? 'over' : '');
    }
    const [sx, sy] = iso(S.x0 + 0.4, S.zOut + 0.5, 0.9); pill('계단', `↑${st.up} ↓${st.down}`, sx, sy, 1, 'key');
    if (sim.rails.length) { const inUse = sim.rails.reduce((n, r) => n + r.handles.filter(h => h.state === 'held').length, 0), tot = sim.rails.reduce((n, r) => n + r.handles.length, 0); const [rx, ry] = iso(S.x0 + S.F1 + S.L / 2, S.zOut + 0.25, S.r * S.n1 + 1.7); pill('손잡이 사용', `${inUse}/${tot}`, rx, ry, 1, ''); }
  }
  // 손잡이 고르기: 화면에 그려진 손잡이 막대(펼침/접힘)와 커서 사이 거리로 찾음 → { a: 시작점, b: 끝점, w: 굵기 } (캔버스 좌표)
  pickHandle(mx, my) {
    if (!this.sim.rails || !this.sim.rails.length) return null;
    const S = this.sim.world.stair; let best = null, bd = Math.max(9, 8 * this.cam.s);
    const seg = (p, a, b) => { const vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(p[0] - a[0] - vx * t, p[1] - a[1] - vy * t); };
    for (const r of this.sim.rails) for (const h of r.handles) {
      const x = S.x0 + h.s, folded = h.state === 'park' || h.state === 'move'; let p0, p1, w;
      if (folded) { const rz = r.z - r.inward * HANDLE.retOff, dr = HANDLE.retDrop; p0 = [x - 0.035, rz, railY(S, h.s - 0.035) - dr + 0.01]; p1 = [x + 0.035, rz, railY(S, h.s + 0.035) - dr + 0.01]; w = 7; }
      else { const base = railY(S, h.s); p0 = [x, r.z, base]; p1 = [x, r.z + r.inward * HANDLE.reach, base]; w = 5.4; }
      const a = this.toScreen(...iso(...p0)), b = this.toScreen(...iso(...p1)), d = seg([mx, my], a, b);
      if (d < bd) { bd = d; best = { a, b, w: w * this.cam.s }; }
    }
    return best;
  }
  // 계단 고르기 (A·B 모두): 단·참·레일·손잡이가 차지하는 부피를 단마다 상자로 보고, 화면에 비친 상자(볼록 다각형) 안에 커서가 있는지 확인
  pickStair(mx, my) {
    const S = this.sim.world.stair, ext = Math.max(0, ...this.sim.rails.map(r => railExt(r.handles.length))) + 0.2, z1 = S.zIn - 0.15, z2 = S.zOut + 0.15, boxes = [];
    for (let k = 0; k < S.N; k++) { const f1 = k < S.n1, kk = f1 ? k : k - S.n1, xs = S.x0 + (f1 ? 0 : S.F1 + S.L) + kk * S.T; boxes.push([xs, xs + S.T, 0, (k + 1) * S.r + 1.0]); }
    boxes.push([S.x0 + S.F1, S.x0 + S.F1 + S.L, 0, S.r * S.n1 + 1.0], [S.x0 - ext, S.x0, 0, 1.1], [S.xTop, S.xTop + ext, S.N * S.r - 0.1, S.N * S.r + 1.1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    for (const [xa, xb, ya, yb] of boxes) {
      const P = []; for (const x of [xa, xb]) for (const z of [z1, z2]) for (const y of [ya, yb]) P.push(this.toScreen(...iso(x, z, y)));
      P.sort((p, q) => p[0] - q[0] || p[1] - q[1]); const lo = [], up = [];   // 볼록 껍질 (monotone chain)
      for (const p of P) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (const p of P.slice().reverse()) { while (up.length > 1 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
      const H = lo.slice(0, -1).concat(up.slice(0, -1)); let inside = true;
      for (let i = 0; i < H.length; i++) if (cross(H[i], H[(i + 1) % H.length], [mx, my]) < 0) { inside = false; break; }
      if (inside) return true;
    }
    return false;
  }
  pick(mx, my) { let best = null, bd = Math.max(12, 16 * this.cam.s); for (const a of this.sim.agents) { if (a._sx == null || !this.visible(a)) continue; const [x, y] = this.toScreen(a._sx, a._sy + 4); const d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = a.id; } } return best; }
  screenOf(id) { const a = this.sim.agents.find(b => b.id === id); if (!a || a._sx == null) return null; const [x, y] = this.toScreen(a._sx, a._sy); return { x, y: y - 10 * this.cam.s }; }
}
