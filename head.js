// 고개 방향(좌우·상하 각도). 정면 맞추기를 한 자세가 0도, 오른쪽과 위가 +

import { log } from './log.js?v=12-24-0951';
import { wake } from './loop.js?v=12-24-0951';

const RAD = Math.PI / 180;
const FLIP_KEY = 'rayhud.flipPitch';
const SWAP_KEY = 'rayhud.swapAxis';
const SOURCE_KEY = 'rayhud.headSource';
const YAW_KEY = 'rayhud.yawSign';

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
let forwardAxis = 'x'; // 정면으로 삼은 기기 축
let upAxis = 'y';      // 위로 삼은 기기 축
let zero = null;
let filters = [new OneEuro(), new OneEuro()];
let lastAt = 0;
let flip = false;
let swap = false;
let yawSign = -1; // 안경 실기(2026-12-23)에서 좌우가 반대로 나와 기본을 반전
let axesPicked = false; // 축은 처음 정면 맞추기 때 한 번만 고름. 다시 고르면 절대 방향이 바뀌어 공간 카드가 틀어짐
let useSensor = true; // 쿼터니언 센서(자기장·오일러 특이점 없음) 우선, 안 되면 기기 방향 이벤트
let sensor = null;
let loggedEvent = false;
const GRACE_MS = 20000; // 고개를 쓰는 화면에서 나온 뒤 센서를 켜 두는 시간. 메뉴를 거쳐 바로 돌아오면 기준 방향 유지
let allowed = false;    // 버튼 등으로 한 번 켠 뒤. 다음부터는 화면에 들어오면 저절로 켜짐
let inUse = false;      // 지금 화면이 고개를 쓰는지
let graceTimer = 0;
let waitTimer = 0;
let running = false;
try {
  flip = localStorage.getItem(FLIP_KEY) === '1';
  swap = localStorage.getItem(SWAP_KEY) === '1';
  yawSign = localStorage.getItem(YAW_KEY) === '1' ? 1 : -1;
  useSensor = localStorage.getItem(SOURCE_KEY) !== 'event';
} catch { /* 저장소를 못 쓰면 기본값 */ }

// zeroYaw·zeroPitch는 0도로 삼은 방향. yaw·pitch에 더하면 정면을 다시 맞춰도 바뀌지 않는 방향
export const head = { state: 'off', yaw: 0, pitch: 0, zeroYaw: 0, zeroPitch: 0, events: 0, hz: 0, axis: '-', source: '-', rawText: '', fastYaw: 0, fastPitch: 0, frameId: 0 };
// fastYaw·fastPitch는 필터 없는 값(공간 고정용, 지연 없음). frameId는 축·부호·출처가 바뀔 때마다 증가
let rateAt = 0;
let rateCount = 0;
export const HEAD_TEXT = {
  off: '고개 조작 꺼짐',
  wait: '센서 기다리는 중',
  on: '고개 조작 켜짐',
  denied: '센서 권한 없음',
  none: '센서 값 없음',
};

// 기기 좌표를 세계 좌표(z가 위)로 바꾸는 행렬의 x열·y열·z열. W3C DeviceOrientation 정의
function columns(e) {
  const [a, b, g] = [e.alpha * RAD, e.beta * RAD, e.gamma * RAD];
  const [sA, cA, sB, cB, sG, cG] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(g), Math.cos(g)];
  return {
    x: [cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG],
    y: [-cB * sA, cA * cB, sB],
    z: [cG * sA * sB + cA * sG, sA * sG - cA * cG * sB, cB * cG],
  };
}

// 안경의 축 기준이 메타 문서에 없음. 정면 맞추기 순간 가장 수직인 축을 위로 보고,
// 남은 두 수평 축 중 하나를 정면으로 선택(기본 x 우선, 앞뒤 축 바꾸기로 다른 쪽).
// 좌우 각도는 어느 수평 축을 써도 같고, 끄덕임이 상하로 잡히려면 정면 축이 맞아야 함
function pickAxes() {
  const names = ['x', 'y', 'z'];
  upAxis = names.reduce((u, n) => (Math.abs(raw[n][2]) > Math.abs(raw[u][2]) ? n : u), 'x');
  const flat = names.filter((n) => n !== upAxis);
  const pref = flat.includes('z') ? 'z' : 'x';
  forwardAxis = swap ? flat.find((n) => n !== pref) : pref;
  head.axis = `정면 ${forwardAxis === 'z' ? '-z' : forwardAxis} · 위 ${upAxis}`;
  log('머리', `축 ${head.axis} · 위 성분 x ${raw.x[2].toFixed(2)} y ${raw.y[2].toFixed(2)} z ${raw.z[2].toFixed(2)}`);
}

function angles() {
  // 화면 좌표계(z가 눈 쪽)라 z축은 뒤를 향함. 정면은 -z
  const f = forwardAxis === 'z' ? raw.z.map((v) => -v) : raw[forwardAxis];
  return { yaw: Math.atan2(f[0], f[1]) / RAD, pitch: Math.asin(Math.max(-1, Math.min(1, f[2]))) / RAD };
}

// 상하 각도의 기준이 되는 설정. 달라지면 전에 맞춘 수평은 쓸 수 없음
export const headSetup = () => `${head.source}|${head.axis}|${flip ? -1 : 1}`;

export function recenter() {
  // fast 값도 함께 비움. 남겨 두면 다음 센서 값까지 옛 방향만큼 더해 보임
  head.yaw = head.pitch = head.fastYaw = head.fastPitch = 0;
  if (!raw) return;
  if (!axesPicked) {
    pickAxes();
    axesPicked = true;
    head.frameId++;
  }
  zero = angles();
  head.zeroYaw = zero.yaw * yawSign;
  head.zeroPitch = zero.pitch * (flip ? -1 : 1);
  filters = [new OneEuro(), new OneEuro()];
}

function rotate(q, v) {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
}

function onOrientation(e) {
  if (![e.alpha, e.beta, e.gamma].every(Number.isFinite)) return;
  if (!loggedEvent) {
    loggedEvent = true;
    log('머리', `기기 방향 이벤트 · absolute ${e.absolute} · a ${e.alpha.toFixed(0)} b ${e.beta.toFixed(0)} g ${e.gamma.toFixed(0)}`);
  }
  head.rawText = `a ${e.alpha.toFixed(0)} b ${e.beta.toFixed(0)} g ${e.gamma.toFixed(0)}${e.absolute ? ' 절대' : ''}`;
  onPose(columns(e));
}

function onQuaternion(e) {
  if (e.target !== sensor) return;
  const q = sensor?.quaternion;
  if (!q || q.length < 4 || !Array.from(q).every(Number.isFinite)) return;
  head.rawText = `q ${Array.from(q, (v) => v.toFixed(2)).join(' ')}`;
  onPose({ x: rotate(q, [1, 0, 0]), y: rotate(q, [0, 1, 0]), z: rotate(q, [0, 0, 1]) });
}

function setState(state) {
  head.state = state;
  wake();
}

function onPose(cols) {
  raw = cols;
  if (!zero) recenter();
  const now = performance.now();
  head.events++;
  rateCount++;
  if (now - rateAt >= 1000) {
    head.hz = Math.round((rateCount * 1000) / (now - rateAt || 1));
    rateAt = now;
    rateCount = 0;
  }
  const dt = Math.min((now - lastAt) / 1000, 0.1);
  lastAt = now;
  const at = angles();
  head.fastYaw = wrap(at.yaw - zero.yaw) * yawSign;
  head.fastPitch = (at.pitch - zero.pitch) * (flip ? -1 : 1);
  head.yaw = filters[0].next(head.fastYaw, dt);
  head.pitch = filters[1].next(head.fastPitch, dt);
  setState('on');
}

// 끄덕임이 좌우로 잡히면 정면 축이 옆 축인 것. 남은 수평 축으로 바꿈
export function swapAxis() {
  swap = !swap;
  axesPicked = false;
  try { localStorage.setItem(SWAP_KEY, swap ? '1' : '0'); } catch { /* 이번 실행에만 적용 */ }
  recenter();
}

// 머리 값 출처를 쿼터니언 센서와 기기 방향 이벤트 사이에서 바꿈. 다음 시작부터 적용
export function swapSource() {
  useSensor = !useSensor;
  try { localStorage.setItem(SOURCE_KEY, useSensor ? 'sensor' : 'event'); } catch { /* 이번 실행에만 적용 */ }
  close();
  forget();
  axesPicked = false;
  return startHead();
}

function stopSources() {
  removeEventListener('deviceorientation', onOrientation);
  if (sensor) {
    try { sensor.stop(); } catch { /* 이미 멈춤 */ }
    sensor = null;
  }
}

function startEvent() {
  head.source = '기기 방향 이벤트';
  addEventListener('deviceorientation', onOrientation);
}

// 밴드용 sensorId 없이 만들면 안경 자체 방향(메타 손목 문서). 지자기를 쓰지 않는 상대 방향
function startSensor() {
  try {
    const mine = new window.RelativeOrientationSensor({ frequency: 60 });
    sensor = mine;
    sensor.addEventListener('reading', onQuaternion);
    sensor.addEventListener('error', (e) => {
      if (mine !== sensor) return; // 이미 끈 센서의 늦은 오류
      log('머리', `쿼터니언 센서 오류 ${e.error?.name || ''} · 기기 방향 이벤트로 전환`);
      stopSources();
      // 센서마다 0도와 축이 달라 앞의 기준을 이어 쓸 수 없음. 새 값이 올 때까지 기다림
      forget();
      axesPicked = false;
      startEvent();
      expect();
    });
    sensor.start();
    head.source = '쿼터니언 센서';
    return true;
  } catch (err) {
    log('머리', `쿼터니언 센서 못 씀 ${err?.name || ''}`);
    sensor = null;
    return false;
  }
}

export function flipYaw() {
  yawSign = -yawSign;
  try { localStorage.setItem(YAW_KEY, yawSign > 0 ? '1' : '-1'); } catch { /* 이번 실행에만 적용 */ }
  head.frameId++;
  recenter();
}

export function flipPitch() {
  flip = !flip;
  head.frameId++;
  try { localStorage.setItem(FLIP_KEY, flip ? '1' : '0'); } catch { /* 이번 실행에만 적용 */ }
  recenter();
}

// 센서 켜기. 고개를 쓰는 화면이거나 유예 중이고 화면이 보일 때만
function open() {
  if (running || !allowed || !(inUse || graceTimer) || document.hidden) return;
  running = true;
  const canSensor = useSensor && typeof window.RelativeOrientationSensor === 'function';
  if (!(canSensor && startSensor())) startEvent();
  if (head.state === 'wait') expect();
}

// 3초 안에 값이 오지 않으면 센서 없음으로 알림
function expect() {
  clearTimeout(waitTimer);
  setState('wait');
  waitTimer = setTimeout(() => {
    if (head.state === 'wait') setState('none');
    log('머리', `${head.source} · 3초 뒤 ${HEAD_TEXT[head.state]} · 이벤트 ${head.events}`);
  }, 3000);
}

function close() {
  running = false;
  clearTimeout(waitTimer);
  stopSources();
}

// 상대 방향 센서는 껐다 켜면 0도가 달라질 수 있음. 기준을 버려 고정한 방향도 다시 잡게 함
function forget() {
  setState('off');
  raw = null;
  zero = null;
  head.yaw = head.pitch = head.fastYaw = head.fastPitch = 0;
  head.zeroYaw = head.zeroPitch = 0;
  head.hz = rateCount = lastAt = 0;
  rateAt = performance.now();
  head.frameId++;
}

// 화면이 바뀔 때마다 app.js가 호출. 고개를 쓰는 화면이면 켜고, 아니면 유예 뒤 끔
export function useHead(on) {
  inUse = on;
  if (on) {
    clearTimeout(graceTimer);
    graceTimer = 0;
    if (allowed && head.state === 'off') setState('wait');
    open();
  } else if (allowed && !graceTimer && head.state !== 'off') {
    graceTimer = setTimeout(() => {
      graceTimer = 0;
      close();
      forget();
    }, GRACE_MS);
  }
}

// 버튼을 누른 순간에 호출. 권한 요청에 사용자 동작이 필요한 브라우저 대응
export async function startHead() {
  if (head.state === 'on') return recenter();
  if (!('DeviceOrientationEvent' in window) && typeof window.RelativeOrientationSensor !== 'function') return setState('none');
  if (!allowed) {
    try {
      const ask = window.DeviceOrientationEvent?.requestPermission;
      if (ask && (await ask.call(DeviceOrientationEvent)) !== 'granted') { log('머리', '권한 거부'); return setState('denied'); }
    } catch (err) {
      log('머리', `권한 오류 ${err?.name || ''}`);
      return setState('denied');
    }
    allowed = true;
  }
  if (!inUse) return; // 권한을 묻는 동안 다른 화면으로 나감. 고개를 쓰는 화면에 들어오면 켜짐
  close();
  setState('wait');
  open();
}

// 상대 센서를 다시 켜면 정면이 달라질 수 있음. 숨긴 동안의 기준으로 위치를 확정하지 않음
function suspend() {
  clearTimeout(graceTimer);
  graceTimer = 0;
  if (!running) return;
  close();
  forget();
}
addEventListener('pagehide', suspend);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend();
  else if (inUse) useHead(true);
});
