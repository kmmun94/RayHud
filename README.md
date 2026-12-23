# RayHud

Meta Ray-Ban Display에서 실행하는 웹 앱. 지금은 숫자 올리기로 화면 표시와 Neural Band 조작 확인.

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

## 구성

| 경로 | 역할 |
|---|---|
| `index.html` | 화면 구조, 보안 정책(CSP) |
| `style.css` | 600×600 화면용 모양 |
| `app.js` | 숫자와 마지막 입력 표시 |

`main` 브랜치에 푸시하면 GitHub Pages로 자동 배포.

## 문서

| 문서 | 내용 |
|---|---|
| [AGENTS.md](AGENTS.md) | 에이전트 규칙 |
| [md/commit-topics.md](md/commit-topics.md) | 커밋 주제 |
