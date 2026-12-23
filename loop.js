// 공용 프레임 루프. 그릴 것이 있을 때만 돌고, 없으면 입력·센서 값·예약한 시각까지 멈춤.
// 화면의 frame(now)은 다음에 그릴 때까지의 시간(ms)을 돌려줌.
// 돌려주지 않으면 매 프레임, IDLE이면 입력이나 센서 값이 올 때까지 멈춤

export const IDLE = Infinity;

// 불러온 파일의 버전. 둘 이상이면 실행 중에 새 버전이 배포돼 파일이 섞인 것(app.js가 확인)
(globalThis.rayhudBuilds ??= new Set()).add(new URL(import.meta.url).searchParams.get('v'));

let draw = null; // 지금 화면의 frame
let raf = 0;
let timer = 0;

// 입력 확인 화면에 보여 줄 측정값. 이 안에서만 쓰고 저장·전송하지 않음.
// 쉬는 동안은 빼고, 이어서 그린 구간의 fps와 LATE_MS를 넘긴 프레임(드랍)만 셈
const LATE_MS = 50;
const REST_MS = 40; // 앞 프레임 뒤 이만큼 요청이 없었으면 쉰 것으로 봄
const MIN_FRAMES = 30;
export const stats = { start: 0, frames: 0, ms: 0, late: 0, max: 0 }; // 지금 화면
export const results = new Map(); // 화면 이름 → 마지막으로 봤을 때의 측정값
let name = '';
let lastAt = -Infinity;
let askedAt = 0;
let lateAt = -Infinity;  // 마지막으로 센 긴 프레임
let shownAt = 0;         // 이 화면에 들어온 시각

// 다음 프레임에 다시 그림. 입력·센서·비동기 결과처럼 화면이 바뀔 일이 생기면 호출
export function wake() {
  if (raf || !draw || document.hidden) return;
  askedAt = performance.now();
  raf = requestAnimationFrame(tick);
}

function tick(now) {
  raf = 0;
  clearTimeout(timer);
  count(now);
  const wait = draw?.(now) ?? 0;
  if (!(wait > 0)) wake();
  else if (wait < IDLE) timer = setTimeout(wake, wait);
}

function count(now) {
  const rested = askedAt - lastAt > REST_MS;
  const gap = now - (rested ? askedAt : lastAt);
  if (!rested) {
    stats.frames++;
    stats.ms += gap;
  }
  if (gap > LATE_MS) lateAt = now;
  late(gap);
  lastAt = now;
}

function late(gap) {
  if (gap > LATE_MS) stats.late++;
  if (gap > stats.max) stats.max = gap;
}

// 센서 값으로 깨어나는 화면은 처리가 밀리면 요청도 늦어 쉰 것처럼 보임. 브라우저가 알려 주는 긴 프레임으로 채움
if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes('long-animation-frame')) {
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      const counted = lateAt > e.startTime - LATE_MS && lateAt < e.startTime + e.duration + LATE_MS;
      if (!counted && e.startTime >= shownAt) late(e.duration);
    }
  }).observe({ type: 'long-animation-frame' });
}

// 화면이 바뀔 때 app.js가 호출
export function setDraw(frame, title) {
  shownAt = performance.now();
  stats.start ||= shownAt; // 페이지를 열고 첫 화면이 나올 때까지
  if (stats.frames >= MIN_FRAMES) {
    results.delete(name); // 다시 넣어 최근 순서 유지
    results.set(name, { ...stats });
  }
  Object.assign(stats, { frames: 0, ms: 0, late: 0, max: 0 });
  lastAt = -Infinity;
  name = title;
  draw = frame ?? null;
  clearTimeout(timer);
  wake();
}

for (const type of ['keydown', 'click', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
  addEventListener(type, wake, { capture: true, passive: true });
}
addEventListener('pageshow', wake);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return wake();
  cancelAnimationFrame(raf); // 숨긴 시간이 긴 프레임으로 세지지 않게 비움
  raf = 0;
  lastAt = -Infinity;
});
