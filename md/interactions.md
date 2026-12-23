# 인터랙션

화면별 조작 방식과 근거 연구, 앱에서 정한 값.

| 화면 | 조작 | 근거 |
|---|---|---|
| 링 메뉴 | 고개를 돌린 쪽 선택, 집어서 열기 | 차례로 넘기는 목록보다 바로 고르는 목록이 나음 ([Switching Between Worlds, ISMAR 2026](https://www.ieeeismar.net/2026/papers/)) |
| 공간 카드 | 고개를 돌려 주변에 고정된 카드 보기 | 연구가 아닌 3DoF 화면 고정 방식 |
| 고개 다이얼 | 집어서 잡고 끄덕여 값 조절 | 고개 각도의 변화량을 입력으로 사용 ([MagicPitch, ISMAR 2026](https://doi.org/10.1109/ISMAR70079.2026.00016)), 느린 움직임의 배율 축소 ([PRISM, TOCHI 2007](https://doi.org/10.1145/1229855.1229857)) |
| 곁눈 신호 | 신호를 알아채면 집기. 색·모양·글자별 반응 시간 | 한쪽 눈 주변시에서 색 단서가 가장 빠름 ([PeriphAR, CHI 2026](https://doi.org/10.1145/3772318.3791637)) |
| 3DoF 시험 | 머리(좌우·상하)와 손목(비틀기·좌우·상하) 동시 확인, 0점 맞추기 | 안경 IMU와 Neural Band 상대 자세 동시 점검용 |
| 권한 시험 | 위치·마이크·카메라 버튼으로 각각 요청, 중지 버튼으로 정리 | 위치(폰 GPS)와 카메라·마이크(개발자 인증·개발자 모드 미충족 시 `NotFoundError` 가능) 실기 확인용 |
| 입력 확인 | 숫자 올리기, 고개 각도 표시, 상하 반전 | 기기 점검용 |

원 연구는 헤드셋·시선 추적 환경. 배율·각도는 안경에 맞춰 임의로 정한 값. 안경에서 실행은 확인(2026-12-23), 화면별 값 조정은 남음.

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

## 권한 시험

- 화면 진입 시 자동 요청하지 않고 `위치`, `마이크`, `카메라` 버튼을 눌렀을 때만 API 호출 (`pages/perm.js`)
- 공식 문서상 위치(`geolocation`)는 연결된 휴대폰 GPS로 동작하고, 카메라·마이크(`getUserMedia`)는 메타 개발자 인증과 개발자 모드가 없는 URL 바로가기에서 `NotFoundError`로 차단될 수 있어 실기 확인용으로 제공
- `중지` 버튼, 화면 이탈(`leave()`), 페이지 이탈(`pagehide`·숨김) 시 모든 `MediaStreamTrack.stop()`과 `AudioContext.close()` 호출

## 정한 값

| 값 | 위치 |
|---|---|
| 링 가운데 영역 5도, 경계 여유 1.5도, 페이지당 최대 6슬롯 | `pages/ring.js`의 `RING_DEAD`, `RING_KEEP`, `PER_PAGE` |
| 1도당 30픽셀 | `pages/space.js`의 `PX_PER_DEG` |
| 다이얼 무시 속도 1.5도/초, 전체 배율 속도 15도/초 | `pages/nod.js`의 `SLOW`, `FAST` |
| 손목 마커 대기 3초, 무응답 안전망 7초, 초기 안정화 5샘플 | `wrist.js`의 `PROBE_MS`, `SILENCE_MS`, `SETTLE_SAMPLES` |
| 위치 요청 타임아웃 10초 | `pages/perm.js`의 `GEO_TIMEOUT_MS` |
