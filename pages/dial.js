// 고개 다이얼·손목 다이얼 공용 PRISM 배율 및 목표 생성 도우미

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const wrapDeg = (deg) => ((deg + 540) % 360) - 180;

// PRISM(TOCHI 2007): 느린 움직임은 흔들림 무시·정밀 배율, 빠른 움직임은 전체 배율
export function prismGain(speed, { slow, fast, gain }) {
  return speed < slow ? 0 : gain * clamp(speed / fast, 0.1, 1);
}

export function pickGoal(current) {
  let goal;
  do goal = 5 + Math.floor(Math.random() * 91); while (Math.abs(goal - current) < 20);
  return goal;
}

// 집기 직전 흔들림을 피하기 위해 backMs 이전 시점의 최근 값을 선택
export function valueBefore(history, now, backMs, fallback) {
  if (!history.length) return fallback;
  const cutoff = now - backMs;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].t <= cutoff) return history[i].value;
  }
  return history[0].value;
}
