# RayHud

Meta Ray-Ban Display에서 실행하는 웹 앱. 고개 움직임과 Neural Band로 조작하는 인터랙션 모음.

실행 주소: https://kmmun94.github.io/RayHud/

## 안경에 추가

1. Meta AI 앱의 메뉴 → 기기 설정 → Apps → Manage
2. Add a shortcut에 실행 주소 입력
3. 안경의 앱 목록에서 실행

조건은 만 18세 이상, 안경 소프트웨어 v131 이상. 상세는 [메타 도움말](https://www.meta.com/help/ai-glasses/1472020155098207/).

## 권한

안경에서 앱 메뉴의 Permissions로 허용·해제. 허용과 별도로 기능별 조건이 있음.

| 기능 | 조건 | 앱에서 사용 |
|---|---|---|
| 고개·손목 센서 | 센서 권한 | 사용 중 |
| 위치 | 위치 권한, 휴대폰 GPS 연결 | 권한 시험(`#perm`)에서 실기 확인용 |
| 카메라·마이크 | 권한, 메타 개발자 인증, 개발자 모드. 주소만 추가한 앱은 `NotFoundError`로 차단될 수 있음 | 권한 시험(`#perm`)에서 실기 확인용 |

근거: 메타 문서의 [센서·위치](https://wearables.developer.meta.com/docs/develop/webapps/build/sensors-and-location/), [카메라·마이크](https://wearables.developer.meta.com/docs/develop/webapps/build/camera-and-mic/). `권한 시험` 화면에서 버튼을 눌러 직접 요청했을 때만 호출.

## 조작

| 동작 | 안경 | PC 브라우저 |
|---|---|---|
| 버튼 이동 | 엄지로 밀기 | 방향키 (공간 탐색을 켠 Chrome·Edge), 그 밖은 Tab |
| 누르기 | 검지 집기 | Enter |
| 고개로 고르기 | 가운데 버튼을 눌러 켠 뒤 고개 돌리기 | 방향키로 대신 |
| 3DoF 모의 입력 | 실제 머리·손목 센서 사용 | `WASD`(머리), `IJKL`·`U`/`O`(손목), `R`(0점), 또는 `모의 입력` 버튼 |
| 뒤로 | 중지 집기 | 브라우저 뒤로 가기 |

## 구성

| 경로 | 역할 |
|---|---|
| `index.html` | 최소 앱 셸, 보안 정책(CSP) |
| `style.css` | 600×600 화면용 공통·페이지별 모양 |
| `app.js` | 해시 라우터, 프레임 루프, 키 입력 분배 |
| `head.js` | 공용 고개 방향(IMU) 모듈 |
| `wrist.js` | 공용 손목 뉴럴 밴드(3DoF) 모듈 |
| `pages/index.js` | 허브(링 메뉴)에 노출되는 페이지 레지스트리 |
| `pages/dom.js` | CSP 안전 DOM 생성 도우미 |
| `pages/dial.js` | 고개·손목 다이얼 공용 PRISM 계산 |
| `pages/ring.js` | 홈 허브(등록 페이지를 방사형 슬롯으로 자동 배치) |
| `pages/apps.js` | 웹앱 모음(추천 HTTPS 웹앱 분류·선택 후 바로 실행) |
| `pages/space.js` | 공간 카드 |
| `pages/nod.js` | 고개 다이얼 |
| `pages/glance.js` | 곁눈 신호 |
| `pages/dof.js` | 머리·손목 3DoF 시험 |
| `pages/perm.js` | 위치·마이크·카메라 권한 시험 |
| `pages/alert.js` | 고개 답장(잠깐 뜨는 질문에 끄덕임·가로젓기 응답) |
| `pages/twist.js` | 손목 다이얼(손목 비틀기로 값 조절) |
| `pages/check.js` | 입력 확인 |

### 새 페이지 추가

1. `pages/<이름>.js`에 `{ id, title, className?, mount(root, ctx) }` 형태로 페이지 모듈 작성 (`mount`는 `{ enter, frame, key, leave }` 반환).
2. `pages/index.js`의 `PAGES` 배열에 해당 모듈을 등록.

허브 링 메뉴는 등록된 페이지를 자동으로 배치하며, 6개를 넘으면 다음 페이지 버튼으로 나눠 표시.

`main` 브랜치에 푸시하면 GitHub Pages로 자동 배포.

## 문서

| 문서 | 내용 |
|---|---|
| [AGENTS.md](AGENTS.md) | 에이전트 규칙 |
| [md/interactions.md](md/interactions.md) | 인터랙션별 근거와 정한 값 |
| [md/commit-topics.md](md/commit-topics.md) | 커밋 주제 |
