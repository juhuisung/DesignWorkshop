# KINDER FLOW — 어린이집 계단 이동 시뮬레이션

어린이집 2층 공간에서 아이들이 계단을 오르내리고, 줄 서고, 계단 설치 작품(손잡이 레일)을 쓰는 모습을 시뮬레이션합니다.
시나리오 A(일반 계단)와 B(손잡이 레일)를 같은 조건으로 비교할 수 있습니다.

## 실행 방법
- `kinderflow-single.html`을 Chrome으로 엽니다. 파일 하나에 모든 코드가 들어 있고 외부 라이브러리가 필요 없습니다.
- 파일이 나뉜 버전은 이 폴더에서 `python3 -m http.server 8000` 후 `http://localhost:8000`으로 엽니다.
- 엔진 테스트: `node test.mjs`

## 파일 구조
| 파일 | 역할 |
|---|---|
| `sim.js` | 시뮬레이션 엔진 (공간, 상태 머신, 경로 탐색, 계단 레인·대기열·양방향 규칙, 선생님, 화장실, 이벤트, 통계) |
| `product.js` | 계단 설치 작품: 레일형 밀기 손잡이 (값과 규칙을 여기서 바꿈) |
| `view.js` | 2D 아이소메트릭 그리기 (Canvas) |
| `app.js` | 대시보드 UI와 실행 루프, 외부 제어 명령 `window.KinderFlow` |
| `index.html` | 화면 구성과 스타일 |

## 손잡이 레일 동작 (product.js)
- 계단 전체 길이에 레일이 있고, 손잡이(32mm, 계단 코에서 700mm)는 레일에서 계단 안쪽으로 뻗어 있습니다.
- 줄 맨 앞에 온 아이는 정해진 확률로 손잡이를 쓰려고 합니다. 내 쪽 끝에 접힌 손잡이가 있으면 펴서 잡고(1초), 앞으로 밀며 오르내립니다.
- 손잡이가 반대편 끝에 있으면 줄 옆으로 비켜서 호출 버튼을 누르고 기다립니다. 손잡이는 레일을 따라 이동하며, 다른 손잡이를 지나칠 수 없습니다.
- 최대 대기 시간이 지나면 손잡이 없이 계단을 이용합니다.
- 다 쓴 손잡이는 도착한 쪽 끝에 접혀 보관됩니다. 그래서 한 방향 레일에서는 손잡이가 도착 지점에 쌓이고, 다음 아이가 다시 불러와야 합니다.
- 레일 위치: 양쪽(상행·하행 각각), 바깥쪽 한 줄, 안쪽 한 줄. 레인이 하나인 좁은 계단에서는 한 레일을 양방향이 같이 씁니다.
- 아직 검증되지 않은 값: 호출 시 이동 속도(기본 0.8m/s), 손잡이 사용 시 계단 속도 배율(기본 1.0, 효과 가정 없음).

## 이벤트
- 점심시간: 모두 1층 식사 공간 좌석으로
- 이야기 시간: 모두 2층 독서 공간에 둥글게
- 하원 준비: 모두 1층 출입구 앞으로
다 모이는 데 걸린 시간을 기록하고, 다 모이면 잠시 머문 뒤 자유 놀이로 돌아갑니다.

## 외부 제어 명령
```js
KinderFlow.SetChildCount(30); KinderFlow.SetTeacherCount(3)
KinderFlow.SetWalkingSpeed(1.2); KinderFlow.SetSpawnRate(20)
KinderFlow.SetActivityDistribution({ stair: 35, slide: 15, read: 15, toy: 20, rest: 15 })
KinderFlow.SetSimulationSpeed(2); KinderFlow.PauseSimulation(); KinderFlow.ResetSimulation()
KinderFlow.SetFloorView('1F' | '2F' | 'both'); KinderFlow.SetJourneyMode(true)
KinderFlow.SetScenario('B'); KinderFlow.StartEvent('lunch' | 'story' | 'home')
KinderFlow.GetStats()
```
