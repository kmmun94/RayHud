# 인터랙션

화면별 조작 방식과 근거 연구, 앱에서 정한 값.

| 화면 | 조작 | 근거 |
|---|---|---|
| 링 메뉴 | 밴드로 밀어 고르고 집어서 열기. 가운데 버튼으로 고개로 고르기를 켜면 고개를 돌린 쪽 선택 | 차례로 넘기는 목록보다 바로 고르는 목록이 나음 ([Switching Between Worlds, ISMAR 2026](https://www.ieeeismar.net/2026/papers/)) |
| 웹앱 모음 | 분류·페이지에서 웹앱을 골라 집으면 원본 HTTPS 주소로 바로 이동 | 개별 Meta AI 앱 등록 없이 같은 창 탐색으로 실행, 중지 집기로 복귀(안경 실기 미확인) |
| 공간 카드 | 고개를 돌려 주변에 고정된 카드 보기, 카드를 끌거나 고개로 옮겨 다시 고정 | 연구가 아닌 3DoF 화면 고정 방식. 끌기는 [메타 입력 문서](https://wearables.developer.meta.com/docs/develop/webapps/build/input-and-navigation/)의 방식. 끌기는 안경 실기 미확인 |
| 고개 다이얼 | 집어서 잡고 끄덕여 값 조절 | 고개 각도의 변화량을 입력으로 사용 ([MagicPitch, ISMAR 2026](https://doi.org/10.1109/ISMAR70079.2026.00016)), 느린 움직임의 배율 축소 ([PRISM, TOCHI 2007](https://doi.org/10.1145/1229855.1229857)) |
| 곁눈 신호 | 신호를 알아채면 집기. 색·모양·글자별 반응 시간 | 한쪽 눈 주변시에서 색 단서가 가장 빠름 ([PeriphAR, CHI 2026](https://doi.org/10.1145/3772318.3791637)) |
| 3DoF 시험 | 머리(좌우·상하)와 손목(비틀기·좌우·상하) 동시 확인, 0점 맞추기 | 안경 IMU와 Neural Band 상대 자세 동시 점검용 |
| 권한 시험 | 위치·마이크·카메라 버튼으로 각각 요청, 중지 버튼으로 정리 | 위치(폰 GPS)와 카메라·마이크(개발자 인증·개발자 모드 미충족 시 `NotFoundError` 가능) 실기 확인용 |
| 고개 답장 | 잠깐 뜨는 예시 질문에 끄덕임(예)·가로젓기(아니오) 또는 버튼으로 답 | 잠깐 표시 방식은 [Incidental Visualizations](https://arxiv.org/abs/2608.07271), 고개 답은 연구가 아닌 같은 안경용 공개 앱 사례([nod-vocab](https://github.com/smartglass-lab/nod-vocab), 코드 미복사). 안경 실기 미확인 |
| 손목 다이얼 | 집어서 잡고 손목을 비틀어 목표에 맞춘 뒤 다시 집기 | [메타 손목 방향 문서](https://wearables.developer.meta.com/docs/develop/webapps/build/wrist/)와 느린 움직임 배율 축소([PRISM, TOCHI 2007](https://doi.org/10.1145/1229855.1229857)). 안경 실기 미확인 |
| 입력 확인 | 숫자 올리기, 고개 각도 표시, 상하 반전 | 기기 점검용 |

원 연구는 헤드셋·시선 추적 환경. 배율·각도는 안경에 맞춰 임의로 정한 값. 안경에서 실행은 확인(2026-12-23), 화면별 값 조정은 남음.

## 시작 화면

- 시작 화면은 웹앱 모음과 묶음 3개(데모·조작·점검)로 고정. 새 화면은 묶음 안에만 추가 (`pages/index.js`)
- 상하좌우에 하나씩 두어 밴드로 한 번 밀면 초점 이동
- 처음 초점은 첫 항목. 집기만 해서는 고개로 고르기가 켜지지 않음
- 고개로 고르기는 가운데 버튼을 집어서 켜고 끔. 모든 링 화면이 공유하고, 앱을 다시 열면 꺼짐
- 켜거나 메뉴를 연 순간 보던 방향이 가운데. 그때 초점은 고개를 움직이기 전까지 유지
- 고개 방향은 파란 점으로 표시
- 밴드로 초점을 옮기면 고개 선택을 멈추고, 고개가 그 자리에서 8도 넘게 움직이면 다시 고개로 선택

## 공간 카드 배치

- 들고 있는 카드는 화면에 붙어 고개를 따라오고, 놓은 순간의 방향에 고정 (`pages/space.js`)
- 끌기를 쓸 수 없는 환경에서는 짧게 집어 들고, 다시 집어 고정
- 방향만 고정하는 3DoF. 걸어서 움직이면 카드도 함께 이동하고, 고개를 옆으로 기울이는 각도는 보정하지 않음
- 배치는 안경에만 저장. 앱을 다시 열면 처음 바라본 정면을 기준으로 복원
- 끌기는 페이지를 열 때 `body`의 `touch-action: none`을 한 번 읽어 켜지는 기능이라 모든 화면에 적용. 집기가 `Enter` 대신 포인터로 들어올 수 있어 곁눈 신호는 둘 다 처리

## 고개 방향

- `DeviceOrientationEvent`로 계산. 떨림은 1€ 필터로 완화 (`head.js`)
- 안경의 축 기준이 메타 문서에 없음. 정면 맞추기 순간에 수평인 축을 정면으로 선택
- 위아래가 반대면 입력 확인 화면의 `상하 반전`. 설정은 안경에만 저장
- 센서를 못 쓰면 밴드 밀기로 모든 화면 조작 가능

## 손목 방향

- Meta Neural Band는 `RelativeOrientationSensor({ sensorId: 'emg-wrist' })`로 노출 (`wrist.js`)
- 일반 브라우저의 `RelativeOrientationSensor`와 구분하기 위해 런타임이 지연 주입하는 `RelativeOrientationSensor.__imuQuatWrapped === true`를 최대 3초 확인
- 쿼터니언 성분 순서는 `__imuQuatOrder`를 읽고, 없으면 기본값 `wxyz`를 W3C `[x, y, z, w]`로 경계에서 한 번만 변환
- 지자기가 없어 좌우(Yaw)가 드리프트하므로 진입 안정화(초기 5샘플 폐기) 또는 `0점 맞추기` 시점을 기준 자세로 삼아 상대 회전 계산
- 비틀기(Roll)는 중력 기준 투영으로 장시간 드리프트를 줄이고, 전완이 수직에 가까워 신뢰도가 낮아지면 상대 트위스트로 보완
- 화면을 나갈 때(`leave()`)와 페이지 이탈(`pagehide`·숨김) 시 `stop()`을 호출해 연속 스트리밍 전력 소모 방지

## 웹앱 모음

- 허용된 HTTPS 원본 주소 24개만 등록 (`pages/apps.js`). 선택 전에는 외부 요청·프록시·iframe을 쓰지 않으며 기존 CSP 유지
- 팝업(`window.open`)이나 `iframe`에 의존하지 않고 표준 `<a href="https://..." rel="noopener noreferrer">`로 최상위 창에서 원본 앱을 열어 각 앱의 출처·센서·권한이 독립 동작
- 선택한 분류와 항목은 `localStorage`에 저장해 중지 집기(`history.back()`)로 돌아왔을 때 위치 유지. 외부 앱 안에서 5단계 이상 이동해 브라우저 기록에서 밀리면 안경 앱 목록에서 RayHud를 다시 열어야 함
- `DisplayList`(`displaylist.fun/setup`)는 Meta AI 스토어 링크와 폰 페어링 안내 페이지이므로 직접 실행 목록에서 제외. 안경 실기 교차 출처 이동·복귀는 미확인

## 권한 시험

- 화면 진입 시 자동 요청하지 않고 `위치`, `마이크`, `카메라` 버튼을 눌렀을 때만 API 호출 (`pages/perm.js`)
- 공식 문서상 위치(`geolocation`)는 연결된 휴대폰 GPS로 동작하고, 카메라·마이크(`getUserMedia`)는 메타 개발자 인증과 개발자 모드가 없는 URL 바로가기에서 `NotFoundError`로 차단될 수 있어 실기 확인용으로 제공
- `중지` 버튼, 화면 이탈(`leave()`), 페이지 이탈(`pagehide`·숨김) 시 모든 `MediaStreamTrack.stop()`과 `AudioContext.close()` 호출

## 고개 답장

- 앱 안의 예시 질문이 6초간 떴다가 저절로 사라지며 응답이 없으면 `답 없음` 표시 (`pages/alert.js`, 외부 접속 없음)
- 질문이 떠 있는 동안에만 판정하고, 뜬 직후 0.35초는 무시
- 최근 0.9초 구간의 움직임 폭과 방향 전환 횟수로 판정해 상하 반전 설정과 무관하게 동작하며, 한 번 돌려 보기·느린 움직임·축이 모호한 움직임은 배제
- 센서가 없으면 `예`·`아니오` 버튼으로 답할 수 있음. 안경 실기 미확인

## 손목 다이얼

- `enter()`에서 `startWrist()`, `leave()`에서 `stopWrist()` 호출 (`pages/twist.js`). 잡는 순간 `recenterWrist()`로 기준 재설정
- PRISM 배율 계산은 `pages/dial.js`로 `nod.js`와 공용화
- 놓으려고 집는 순간의 손목 튐을 피하기 위해 집기 직전 0.15초 전 값으로 확정
- 센서가 없으면 위아래 방향키로 조절하고 센서 상태를 문구로 표시. 안경 실기 미확인

## 정한 값

| 값 | 위치 |
|---|---|
| 링 가운데 영역 6도, 경계 여유 2도, 밴드 뒤 고개 복귀 8도, 점 배율 1도당 20픽셀 | `pages/ring.js`의 `RING_DEAD`, `RING_KEEP`, `RESUME`, `PX_PER_DEG` |
| 화면 폭 14도(1도당 약 43픽셀, [UploadVR 측정값](https://uploadvr.com/meta-ray-ban-display-review)) | `pages/space.js`의 `FOCAL` |
| 들기 판정 0.25초, 끌기 판정 12픽셀, 끌기 배율 1 | `pages/space.js`의 `HOLD_MS`, `MOVE_PX`, `DRAG_GAIN` |
| 고개 다이얼 무시 속도 1.5도/초, 전체 배율 속도 15도/초 | `pages/nod.js`의 `NOD_PRISM` |
| 손목 다이얼 무시 속도 2.5도/초, 전체 배율 속도 45도/초, 확정 되감기 0.15초 | `pages/twist.js`의 `TWIST_PRISM`, `COMMIT_BACK_MS` |
| 고개 답장 표시 6초, 초기 무시 0.35초, 판정 구간 0.9초, 최소 폭 10도, 전환 5도·2회, 축 비 1.6배 | `pages/alert.js` |
| 손목 마커 대기 3초, 무응답 안전망 7초, 초기 안정화 5샘플 | `wrist.js`의 `PROBE_MS`, `SILENCE_MS`, `SETTLE_SAMPLES` |
| 위치 요청 타임아웃 10초 | `pages/perm.js`의 `GEO_TIMEOUT_MS` |
