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
| 카메라·마이크 | 권한, 메타 개발자 계정의 본인(또는 사업자) 인증, 시험 계정 지정, 개발자 모드. 하나라도 없으면 권한을 허용해도 `NotFoundError` | 권한 시험(`#perm`)에서 실기 확인용 |

근거: 메타 문서의 [센서·위치](https://wearables.developer.meta.com/docs/develop/webapps/build/sensors-and-location/), [카메라·마이크](https://wearables.developer.meta.com/docs/develop/webapps/build/camera-and-mic/), [인증](https://wearables.developer.meta.com/docs/develop/verification/). `권한 시험` 화면에서 버튼을 눌러 직접 요청했을 때만 호출.

## 조작

| 동작 | 안경 | PC 브라우저 |
|---|---|---|
| 버튼 이동 | 엄지로 밀기 | 방향키 (공간 탐색을 켠 Chrome·Edge), 그 밖은 Tab |
| 누르기 | 검지 집기 | Enter |
| 버전 확인 | 점검 → 버전 확인을 집으면 현재·배포 버전을 비교하고 새 버전이면 자동 적용. 오류 시 다시 확인을 집기 | 해당 없음 |
| 센서 맞추기 | 점검 묶음의 `센서 맞추기`(공간 카드에도 버튼). 정면 → 오른쪽 → 위 → 정면 순서로 보고 집기. 반전·축·센서는 같은 화면 아래 버튼 | 해당 없음 |
| 3DoF 모의 입력 | 실제 머리·손목 센서 사용 | `WASD`(머리), `IJKL`·`U`/`O`(손목), `R`(0점), 또는 `모의 입력` 버튼 |
| 카드 옮기기 | 집어 들고 고개로 옮긴 뒤 다시 집기. 들고 있을 때 밀면 조금씩 이동 | 마우스 끌기, 또는 Enter와 방향키 |
| 뒤로 | 중지 집기 | 브라우저 뒤로 가기 |

## 구성

| 경로 | 역할 |
|---|---|
| `index.html` | 최소 앱 셸, 보안 정책(CSP), 첫 파일을 못 받았을 때의 안내 |
| `style.css` | 600×600 화면용 공통·페이지별 모양 |
| `app.js` | 해시 라우터, 화면 파일 불러오기, 키 입력 분배, 새 버전 확인 |
| `loop.js` | 공용 프레임 루프(바뀔 때만 그림)와 화면 속도 측정 |
| `head.js` | 공용 고개 방향(IMU) 모듈 |
| `wrist.js` | 공용 손목 뉴럴 밴드(3DoF) 모듈 |
| `conn-test.html`·`.js`·`.css` | 연결 시험(본체와 분리된 임시 페이지, 자체 CSP로 공개 시험 브로커 하나만 접속) |
| `log.js` | 안경 안 기록(localStorage, 외부 전송 없음)과 처리되지 않은 오류 기록 |
| `version.txt` | 배포된 버전. 앱이 확인해 새 버전이면 다시 불러옴 |
| `tools/bump-version.sh` | 버전을 `version.txt`·`index.html`·`conn-test.html`·모든 import 주소에 함께 넣는 스크립트 |
| `.github/workflows/deploy.yml` | 시험을 통과하면 배포 |
| `tests/` | 가짜 센서로 모든 화면을 드나드는 자동 시험 |
| `pages/index.js` | 시작 화면과 묶음(데모·조작·점검)의 화면 이름 목록 |
| `pages/dom.js` | CSP 안전 DOM 생성 도우미 |
| `pages/dial.js` | 고개·손목 다이얼 공용 PRISM 계산 |
| `pages/ring.js` | 시작 화면과 묶음 화면의 링 메뉴 |
| `pages/apps.js` | 웹앱 모음(추천 HTTPS 웹앱 분류·선택 후 바로 실행) |
| `pages/apps-trace.js` | 웹앱 모음 링크 진단(누름·이동 과정을 기록에 남김) |
| `pages/world.js` | 주변 방향에 고정하는 화면의 공용 계산(방향과 화면 위치 변환, 기준 방향 유지) |
| `pages/space.js` | 공간 카드(옮겨서 주변에 고정) |
| `pages/cover.js` | 광고 가리기(모서리 두 곳을 겨눠 포스터 자리에 밝은 그림 고정) |
| `pages/height.js` | 높이 재기(바닥과 꼭대기를 겨눠 거리·높이 어림) |
| `pages/weather.js` | 서울 날씨(지금·3시간 간격·내일, 미세먼지. 이 화면만 Open-Meteo에 접속) |
| `pages/presets.js` | 월드 프리셋(데스크·외출·발표 3종 3DoF 공간, 손목 비틀기 전환·8종 슬롯 위젯 교체) |
| `pages/rhythm.js` | 손목 리듬(손목 비틀기와 집기로 하는 리듬게임) |
| `pages/snap.js` | 순간 포착(손목으로 시간을 감아 박자에 맞춰 절정의 순간을 찍는 게임) |
| `pages/moments.js` | 순간 포착의 피사체 8종 그림 |
| `pages/headpick.js` | 고개 고르기(고개를 돌린 쪽 칸 고르기) |
| `pages/nod.js` | 고개 다이얼 |
| `pages/glance.js` | 곁눈 신호 |
| `pages/calib.js` | 센서 맞추기(정면·오른쪽·위를 차례로 보고 축·부호 자동 설정, 머리 좌우·상하 반전, 앞뒤 축, 머리 센서 바꾸기, 손목 좌우 반전) |
| `pages/dof.js` | 머리·손목 3DoF 시험 |
| `pages/perm.js` | 위치·마이크·카메라 권한 시험 |
| `pages/alert.js` | 고개 답장(잠깐 뜨는 질문에 끄덕임·가로젓기 응답) |
| `pages/twist.js` | 손목 다이얼(손목 비틀기로 값 조절) |
| `pages/pointer.js` | 손목 포인터(손목으로 가리켜 칸 고르기) |
| `pages/conn.js` | 연결 시험 페이지로 가는 안내 |
| `pages/update.js` | 현재·배포 버전과 갱신 상태 표시 |
| `pages/check.js` | 입력 확인(고개 각도·원본 값, 시작 시간과 최근 화면의 fps·드랍) |
| `pages/logs.js` | 기록(권한 결과·센서 상태·고개 답장 판정·다이얼·웹앱 링크 진단·처리되지 않은 오류) |

### 새 페이지 추가

1. `pages/<id>.js`에 `{ className?, head?, mount(root, ctx) }` 형태로 페이지 모듈 작성 (`mount`는 `{ enter, frame, key, leave }` 반환).
2. `pages/index.js`의 `GROUPS`에서 알맞은 묶음의 `pages`에 `{ id, title }` 추가. 시작 화면에는 직접 추가하지 않음.

안경은 느리고 배터리가 작으므로 다음을 지킴.

- 센서·통신은 쓰는 화면에서만 켬. 고개는 화면 모듈에 `head: true` 선언. 손목은 `wrist.js`에서 가져온 `useWrist`를 `mount` 반환 객체에 포함. 화면 전환 시 `app.js`가 센서 사용 시작·중지 처리. 통신은 나가거나 숨겨지면 끊음
- 화면마다 `enter(signal)`에 새 `AbortSignal` 전달. 화면에서만 필요한 이벤트와 요청에는 `{ signal }` 사용. 나갈 때 신호 취소 후 `leave()` 호출. 타이머는 신호 취소 시 또는 `leave()`에서 정리
- 초점이 있는 버튼을 숨기거나 `disabled`로 바꾸면 초점이 사라져 집기가 먹지 않음. 숨길 때는 다음 버튼에 초점을 주고, 잠시 못 쓰는 버튼은 `aria-disabled` 사용
- 화면 파일은 처음 열 때 불러옴. `app.js`나 `pages/index.js`에서 화면 파일을 직접 import하지 않음
- `head.yaw`·`wrist.yaw` 같은 각도를 기억해 두고 비교하면 `head.frameId`·`wrist.frameId`도 함께 기억. 번호가 달라지면 0점이 바뀐 것이므로 버림
- 바뀔 때만 그림. `frame`은 다음에 그릴 때까지의 시간(ms)을 돌려주고, 입력이나 센서 값만 기다리면 `IDLE`. 그 밖의 이유로 바뀌면 `wake()` 호출. 글자는 `setText`로 바꿈
- 무거운 계산은 안경 밖(휴대폰·서버)에서 하고 결과만 받음
- 만든 뒤 화면을 쓰고 점검의 `입력 확인`에서 fps와 드랍 확인

### 시험

`node tests/run.mjs`로 모두 실행(약 30초). Node 22 이상과 Chrome 또는 Edge 필요, 외부 라이브러리와 외부 접속 없음. 이름 일부를 붙이면 그 시험만 실행. 새 화면은 드나들기 시험에 저절로 포함됨. 가짜 센서라 실제 축 방향과 화면 속도는 안경에서 확인.

`main` 브랜치에 푸시하면 GitHub Actions가 시험을 돌리고, 모두 통과했을 때만 GitHub Pages에 배포(`.github/workflows/deploy.yml`). 실패하면 공개된 버전은 그대로이고, 저장소의 [Actions](https://github.com/kmmun94/RayHud/actions)에서 실패한 실행의 `시험` 기록 확인. 푸시 전에도 시험 실행.

### 배포와 캐시

GitHub Pages는 파일을 최대 10분 캐시하고, 안경은 재시작해도 그 캐시를 씀. 그래서 앱 파일을 바꾸면 푸시 전에 `tools/bump-version.sh`로 버전을 올림. 모든 파일 주소에 `?v=버전`이 붙고, 실행 중인 앱은 `version.txt` 주소에 매번 요청 시각을 붙여 캐시 없이 읽음. 연도 없는 월-일-시분 형식이라 연말을 넘어도 반년 미만 앞선 버전이면 새 주소로 다시 불러옴(메뉴로 돌아올 때와 메뉴에서 1분마다). 쓰던 화면을 처음으로 돌려놓지 않게 메뉴와 버전 확인 화면에서만 적용하고, 다른 화면에 있으면 메뉴로 돌아올 때 적용. 버전 번호는 어디서 올려도 한국 시각. 링 메뉴 오른쪽 아래 작은 글자가 실행 중인 버전.

GitHub Pages는 `?v=`와 상관없이 최신 파일을 주므로, 실행 중에 새 버전이 배포된 뒤 화면을 처음 열면 옛 파일과 섞일 수 있음. `app.js`가 불러온 파일의 버전을 확인해 섞였으면 그 화면을 쓰지 않고, 새 버전으로 다시 열거나 `다시 시도`를 보여 줌. 화면 파일 응답이 10초 넘게 없어도 `다시 시도`를 보여 주고, 그사이 파일이 오면 그 화면을 엶.

## 문서

| 문서 | 내용 |
|---|---|
| [AGENTS.md](AGENTS.md) | 에이전트 규칙 |
| [md/interactions.md](md/interactions.md) | 인터랙션별 근거와 정한 값 |
| [md/commit-topics.md](md/commit-topics.md) | 커밋 주제 |
