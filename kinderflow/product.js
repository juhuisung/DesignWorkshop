// KINDER FLOW — 계단 설치 작품: 레일형 밀기 손잡이 (Push-Handle Rail)
// 디자인 요지 (사용자 스케치 기준)
//  · 계단 전체 길이를 따라 레일이 깔리고, 손잡이(지름 32mm, 길이 300~400mm)가 레일에서 계단 안쪽으로 뻗어 나온다.
//  · 아이는 정면을 보고 손잡이를 앞으로 밀면서 오르내린다. 높이는 계단 코에서 700mm.
//  · 쓰지 않을 때 손잡이는 벽 쪽으로 접혀 레일 끝에 보관된다.
//  · 손잡이가 반대편 끝에 있으면, 레일 양 끝의 버튼을 눌러 손잡이를 내 쪽으로 불러온다.
// 시뮬레이션 엔진(sim.js)은 아래 값과 buildRails()가 돌려주는 구조만 사용합니다.
// 아직 확인되지 않은 효과(손잡이를 쓰면 더 빨라지는지 등)는 'speedFactor'로 따로 두었고 기본값은 1.0(효과 가정 없음)입니다.

export const PRODUCT_DEFAULTS = {
  railSide: 'both',    // 레일 위치
  handles: 1,          // 레일 하나당 손잡이 개수 (1~3)
  useProb: 70,         // 손잡이를 쓰려는 아이의 비율, %
  callButton: true,    // 양 끝 호출 버튼 사용 여부
  callSpeed: 0.8,      // 호출 시 손잡이가 레일을 따라 움직이는 속도, m/s
  grabTime: 1.0,       // 손잡이를 펴고 잡는 데 걸리는 시간, 초
  maxWait: 15,         // 손잡이를 기다리는 최대 시간, 초 (넘으면 손잡이 없이 이동)
  speedFactor: 1.0     // 손잡이를 밀며 이동할 때 계단 속도 배율 (검증 전이므로 기본 1.0)
};

export const RAIL_SIDES = {
  both: '양쪽 레일 (상행·하행 각각)',
  outer: '한 줄 · 바깥쪽 (상행 레인 옆)',
  inner: '한 줄 · 안쪽 (하행 레인 옆)'
};

export const HANDLE = { height: 0.7, reach: 0.36, lead: 0.32, gap: 0.45, park: 0.42, endExt: 0.28 };

// 레일과 손잡이 초기 상태를 만듭니다.
export function buildRails(stair, spec) {
  const rails = [], nL = stair.nL;
  const mk = side => {
    const lane = side === 'outer' ? stair.lanes[nL - 1] : stair.lanes[0];
    return { side, z: side === 'outer' ? stair.zOut : stair.zIn, inward: side === 'outer' ? -1 : 1, lane,
      dirs: lane.dir === 'both' ? ['up', 'down'] : [lane.dir], handles: [] };
  };
  if (spec.railSide !== 'inner') rails.push(mk('outer'));
  if (spec.railSide !== 'outer') rails.push(mk('inner'));
  let id = 0;
  for (const r of rails) {
    const n = Math.max(1, Math.min(3, spec.handles | 0));
    for (let i = 0; i < n; i++) {
      const end = r.dirs.length === 2 ? (i % 2 ? 'top' : 'bottom') : (r.dirs[0] === 'up' ? 'bottom' : 'top');
      r.handles.push({ id: id++, end, state: 'park', s: end === 'bottom' ? -1 : stair.run + 1, holder: null, caller: null, target: null, travel: 0 });
    }
    restack(r, stair);
  }
  return rails;
}

// 끝에 접혀 있는 손잡이들의 위치를 정리합니다 (계단에 가까운 순서대로 0번 자리).
// 움직이는 손잡이가 끝에 다가오면 접힌 손잡이들은 바깥쪽으로 밀려납니다.
export function restack(r, stair) {
  const act = r.handles.filter(h => h.state !== 'park');
  for (const end of ['bottom', 'top']) {
    const ps = r.handles.filter(h => h.state === 'park' && h.end === end)
      .sort((a, b) => end === 'bottom' ? b.s - a.s : a.s - b.s);
    let edge = end === 'bottom' ? -HANDLE.endExt : stair.run + HANDLE.endExt;
    for (const h of act) { if (end === 'bottom' && h.s < 1.2) edge = Math.min(edge, h.s - HANDLE.gap); if (end === 'top' && h.s > stair.run - 1.2) edge = Math.max(edge, h.s + HANDLE.gap); }
    ps.forEach((h, k) => { h.s = end === 'bottom' ? edge - k * HANDLE.park : edge + k * HANDLE.park; h.slot = k; });
  }
}
export function endS(stair, end) { return end === 'bottom' ? -HANDLE.endExt : stair.run + HANDLE.endExt; }

// 레일 높이 (계단 코 기준 700mm, 위아래 끝은 수평으로 연장)
export function railY(stair, s) {
  const S = stair, r = S.r, h = HANDLE.height;
  if (s <= 0) return r + h;
  if (s < S.F1) return r + (S.n1 - 1) * r * Math.min(1, s / Math.max(0.01, S.F1 - S.T)) + h;
  if (s < S.F1 + S.L) return r * S.n1 + h;
  const s2 = s - S.F1 - S.L;
  if (s2 < S.F2) return r * (S.n1 + 1) + (S.n2 - 1) * r * Math.min(1, s2 / Math.max(0.01, S.F2 - S.T)) + h;
  return S.N * r + h;
}
