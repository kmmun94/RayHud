# RayHud

Meta Ray-Ban Display에서 실행하는 웹 앱. 고개 움직임과 Neural Band로 조작하는 인터랙션 모음.

실행 주소: https://kmmun94.github.io/RayHud/

## 안경에 추가

1. Meta AI 앱의 메뉴 → 기기 설정 → Apps → Manage
2. Add a shortcut에 실행 주소 입력
3. 안경의 앱 목록에서 실행

조건은 만 18세 이상, 안경 소프트웨어 v131 이상. 상세는 [메타 도움말](https://www.meta.com/help/ai-glasses/1472020155098207/).

## 조작

| 동작 | 안경 | PC 브라우저 |
|---|---|---|
| 버튼 이동 | 엄지로 밀기 | 방향키 (공간 탐색을 켠 Chrome·Edge), 그 밖은 Tab |
| 누르기 | 검지 집기 | Enter |
| 고개로 고르기 | 가운데 버튼을 눌러 켠 뒤 고개 돌리기 | 방향키로 대신 |
| 뒤로 | 중지 집기 | 브라우저 뒤로 가기 |

## 구성

| 경로 | 역할 |
|---|---|
| `index.html` | 화면 구조, 보안 정책(CSP) |
| `style.css` | 600×600 화면용 모양 |
| `app.js` | 화면별 인터랙션, 화면 전환 |
| `head.js` | 고개 방향 계산 |

`main` 브랜치에 푸시하면 GitHub Pages로 자동 배포.

## 문서

| 문서 | 내용 |
|---|---|
| [AGENTS.md](AGENTS.md) | 에이전트 규칙 |
| [md/interactions.md](md/interactions.md) | 인터랙션별 근거와 정한 값 |
| [md/commit-topics.md](md/commit-topics.md) | 커밋 주제 |
