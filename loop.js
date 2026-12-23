// 공용 프레임 루프. 그릴 것이 있을 때만 돌고, 없으면 입력·센서 값·예약한 시각까지 멈춤.
// 화면의 frame(now)은 다음에 그릴 때까지의 시간(ms)을 돌려줌.
// 돌려주지 않으면 매 프레임, IDLE이면 입력이나 센서 값이 올 때까지 멈춤

export const IDLE = Infinity;

// 불러온 파일의 버전. 둘 이상이면 실행 중에 새 버전이 배포돼 파일이 섞인 것(app.js가 확인)
(globalThis.rayhudBuilds ??= new Set()).add(new URL(import.meta.url).searchParams.get('v'));

let draw = null; // 지금 화면의 frame
let raf = 0;
let timer = 0;

// 다음 프레임에 다시 그림. 입력·센서·비동기 결과처럼 화면이 바뀔 일이 생기면 호출
export function wake() {
  if (raf || !draw || document.hidden) return;
  raf = requestAnimationFrame(tick);
}

function tick(now) {
  raf = 0;
  clearTimeout(timer);
  const wait = draw?.(now) ?? 0;
  if (!(wait > 0)) wake();
  else if (wait < IDLE) timer = setTimeout(wake, wait);
}

export function setDraw(frame) {
  draw = frame ?? null;
  clearTimeout(timer);
  wake();
}

for (const type of ['keydown', 'click', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
  addEventListener(type, wake, { capture: true, passive: true });
}
addEventListener('pageshow', wake);
document.addEventListener('visibilitychange', wake);
