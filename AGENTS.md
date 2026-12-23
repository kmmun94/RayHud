# RayHud 에이전트 규칙

이 저장소에서 일하는 에이전트의 규칙 정본.

- 구분: 개인. 공개 저장소이므로 모든 내용이 공개된다는 전제로 작성
- 공통 규칙은 비공개 conventions 저장소가 정본. 이 저장소에 복사하지 않음
- 비밀값·개인 정보·호스트명·절대 경로·LAN 주소는 코드·문서·커밋에 쓰지 않음
- 커밋 첫 줄은 `<주제> : <설명>`, 설명 끝은 체언형. 에이전트 이름과 `Co-Authored-By` 금지
- `index.html`의 Content-Security-Policy 유지. 외부 접속이 필요하면 해당 주소만 추가
- 빌드 도구와 외부 라이브러리 없이 HTML·CSS·JavaScript만 사용

## 커밋 주제

| 주제 | 범위 |
|---|---|
| 앱 | `index.html`, `style.css`, `app.js` |
| 문서 | `README.md`, `AGENTS.md`, `CLAUDE.md` |
| 저장소 | 배포·git 설정 |
