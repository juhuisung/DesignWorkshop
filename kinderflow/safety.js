// KINDER FLOW — 계단 안전 모델 (휘청임·넘어짐)
// 아래 값은 모두 "가정값"입니다. 실제로 관찰하거나 시제품으로 테스트한 결과가 생기면 이 파일의 숫자만 바꾸면 됩니다.

export const SAFETY = {
  base: 0.002,                 // 계단 한 단을 지날 때 휘청일 기본 확률 (지지 없이, 만 5세, 오르기)
  // 손으로 몸을 어떻게 받치고 있는지에 따른 배율
  //  none   : 아무것도 안 잡음 (발 2점 지지)
  //  wall   : 어른 높이 벽 난간을 잡으려고 몸을 옆으로 틂 (3점 지지지만 몸·시선·이동 방향이 어긋남)
  //  handle : 앞의 손잡이를 밀며 이동 (3점 지지 + 세 방향이 한 방향)
  support: { none: 1.0, wall: 0.8, handle: 0.35 },
  recover: { none: 0.7, wall: 0.82, handle: 0.97 },   // 휘청였을 때 넘어지지 않고 버틸 확률
  speed: { none: 0.82, wall: 0.74, handle: 1.0 },     // 계단 속도 배율 (조심조심 걷기, 옆으로 게걸음)
  down: 1.6,                   // 내려갈 때
  crowd: 1.4,                  // 앞사람과 너무 가까움 (0.75m 이내)
  pass: 1.5,                   // 반대 방향 아이와 스치며 지나감
  stop: 6,                     // 갑자기 멈춰 설 때 (그 순간 한 번 판정, 기본 확률의 배수)
  edge: 1.35,                  // 계단 첫 단·마지막 단, 중간 참 방향 전환 부분
  age: { 3: 1.8, 4: 1.35, 5: 1.0, 6: 0.85 },          // 만 나이별 배율
  wallReach: { 3: 0.3, 4: 0.5, 5: 0.7, 6: 0.85 },     // 벽 난간(높이 850mm)을 잡고 가는 아이 비율
  twistWall: [30, 55],         // 벽 난간을 잡을 때 몸이 틀어지는 각도 범위 (도)
  wobbleTime: 0.9,             // 휘청여서 멈추는 시간 (초)
  fallTime: 5,                 // 넘어져서 일어나기까지 (초)
  markLife: 14,                // 화면에 '넘어질 뻔한 자리' 표시가 남는 시간 (초)
  heatFull: 0.6                // 히트맵에서 가장 진한 빨강 = 그 단을 100번 지날 때 예상 휘청임 0.6회
};

export const SUPPORT_NAME = { none: '손 지지 없음', wall: '벽 난간 잡음 (몸 틀어짐)', handle: '손잡이 밀며 이동' };

// 계단 위치 s(m)를 단 번호로. 0..N-1 = 아래부터 단, N = 중간 참
export function stepKey(S, s) {
  if (s < 0) return 0;
  if (s < S.F1) return Math.min(S.n1 - 1, Math.floor(s / S.T));
  if (s < S.F1 + S.L) return S.N;
  return Math.min(S.N - 1, S.n1 + Math.floor((s - S.F1 - S.L) / S.T));
}
export function stepName(S, k) {
  if (k === S.N) return '중간 참 (방향 전환)';
  if (k < S.n1) return k === 0 ? '1층 첫 단' : `1층에서 ${k + 1}번째 단`;
  return k === S.N - 1 ? '2층 바로 앞 마지막 단' : `중간 참 위 ${k - S.n1 + 1}번째 단`;
}
export function isEdgeStep(S, k) { return k === 0 || k === S.N - 1 || k === S.N || k === S.n1 - 1 || k === S.n1; }
