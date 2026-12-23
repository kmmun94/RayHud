// 고개 방향(좌우·상하 각도). 정면 맞추기를 한 자세가 0도, 오른쪽과 위가 +

const RAD = Math.PI / 180;
const FLIP_KEY = 'rayhud.flipPitch';

// 1€ 필터(Casiez 외, CHI 2012). 멈추면 떨림 제거, 움직이면 지연 축소
class OneEuro {
  constructor(minCutoff = 1.5, beta = 0.2) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.value = null;
    this.speed = 0;
  }
  next(x, dt) {
    if (this.value === null || dt <= 0) return (this.value = x);
    const alpha = (cutoff) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
    this.speed += alpha(1) * ((x - this.value) / dt - this.speed);
    this.value += alpha(this.minCutoff + this.beta * Math.abs(this.speed)) * (x - this.value);
    return this.value;
  }
}

const wrap = (deg) => ((deg + 540) % 360) - 180;

let raw = null;        // 마지막 센서 행렬
let forwardIsY = false;
let zero = null;
let filters = [new OneEuro(), new OneEuro()];
let lastAt = 0;
let flip = false;
try { flip = localStorage.getItem(FLIP_KEY) === '1'; } catch { /* 저장소를 못 쓰면 기본값 */ }

// zeroYaw·zeroPitch는 0도로 삼은 방향. yaw·pitch에 더하면 정면을 다시 맞춰도 바뀌지 않는 방향
export const head = { state: 'off', yaw: 0, pitch: 0, zeroYaw: 0, zeroPitch: 0 };
export const HEAD_TEXT = {
  off: '고개 조작 꺼짐',
  wait: '센서 기다리는 중',
  on: '고개 조작 켜짐',
  denied: '센서 권한 없음',
  none: '센서 값 없음',
};

// 기기 좌표를 세계 좌표(z가 위)로 바꾸는 행렬의 y열·z열. W3C DeviceOrientation 정의
function columns(e) {
  const [a, b, g] = [e.alpha * RAD, e.beta * RAD, e.gamma * RAD];
  const [sA, cA, sB, cB, sG, cG] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(g), Math.cos(g)];
  return {
    y: [-cB * sA, cA * cB, sB],
    z: [cG * sA * sB + cA * sG, sA * sG - cA * cG * sB, cB * cG],
  };
}

function angles() {
  const f = forwardIsY ? raw.y : raw.z.map((v) => -v);
  return { yaw: Math.atan2(f[0], f[1]) / RAD, pitch: Math.asin(Math.max(-1, Math.min(1, f[2]))) / RAD };
}

export function recenter() {
  head.yaw = 0;
  head.pitch = 0;
  if (!raw) return;
  // 안경의 축 기준이 문서에 없어, 정면을 볼 때 수평인 축을 정면으로 선택
  forwardIsY = Math.abs(raw.z[2]) > Math.abs(raw.y[2]);
  zero = angles();
  head.zeroYaw = zero.yaw;
  head.zeroPitch = zero.pitch * (flip ? -1 : 1);
  filters = [new OneEuro(), new OneEuro()];
}

function onOrientation(e) {
  if (![e.alpha, e.beta, e.gamma].every(Number.isFinite)) return;
  raw = columns(e);
  if (!zero) recenter();
  const now = performance.now();
  const dt = Math.min((now - lastAt) / 1000, 0.1);
  lastAt = now;
  const at = angles();
  head.yaw = filters[0].next(wrap(at.yaw - zero.yaw), dt);
  head.pitch = filters[1].next((at.pitch - zero.pitch) * (flip ? -1 : 1), dt);
  head.state = 'on';
}

export function flipPitch() {
  flip = !flip;
  try { localStorage.setItem(FLIP_KEY, flip ? '1' : '0'); } catch { /* 이번 실행에만 적용 */ }
  recenter();
}

// 버튼을 누른 순간에 호출. 권한 요청에 사용자 동작이 필요한 브라우저 대응
export async function startHead() {
  if (head.state === 'on') return recenter();
  if (!('DeviceOrientationEvent' in window)) return void (head.state = 'none');
  try {
    const ask = DeviceOrientationEvent.requestPermission;
    if (ask && (await ask.call(DeviceOrientationEvent)) !== 'granted') return void (head.state = 'denied');
  } catch {
    return void (head.state = 'denied');
  }
  head.state = 'wait';
  addEventListener('deviceorientation', onOrientation);
  setTimeout(() => { if (head.state === 'wait') head.state = 'none'; }, 3000);
}
