// 손목 방향(Meta Neural Band 3DoF). 진입 또는 0점 맞추기 자세를 0도로 본 상대 회전
// 공식 가이드: RelativeOrientationSensor({ sensorId: 'emg-wrist' }),
// __imuQuatWrapped 감지 및 __imuQuatOrder(기본 wxyz) 변환 후 W3C [x, y, z, w]로 처리

import { log } from './log.js?v=12-24-0951';
import { wake } from './loop.js?v=12-24-0951';

const RAD = Math.PI / 180;
const FOREARM_AXIS = [0, 1, 0]; // 밴드 로컬 +Y: 전완이 가리키는 축
const ACROSS_AXIS = [1, 0, 0];  // 밴드 로컬 +X: 전완을 가로지르는 축
const PROBE_MS = 3000;          // __imuQuatWrapped 주입 대기 시간
const PROBE_STEP_MS = 150;
const SILENCE_MS = 7000;        // NotReadableError(약 5초)보다 넉넉한 무응답 안전망
const SETTLE_SAMPLES = 5;       // 시작 직후 융합 안정화 구간 폐기 샘플 수
const ROLL_CONF_MIN = 0.2;      // 전완이 수직에 가까울 때 중력 기반 비틀림 게이트

class OneEuro {
  constructor(minCutoff = 2.0, beta = 0.25) {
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

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrapDeg = (deg) => ((deg + 540) % 360) - 180;

export const wrist = {
  state: 'off',
  roll: 0,
  pitch: 0,
  yaw: 0,
  rollConf: 0,
  order: '-',
  hz: 0,
  quat: null,
  frameId: 0, // 센서를 새로 열거나 끌 때마다 증가. 달라지면 전에 기억한 각도는 쓸 수 없음
};

export const WRIST_TEXT = {
  off: '손목 센서 꺼짐',
  wait: '뉴럴 밴드 찾는 중',
  on: '손목 센서 켜짐',
  denied: '센서 권한 없음',
  unworn: '밴드 미착용',
  silent: '신호 없음 · 다시 열기',
  none: '뉴럴 밴드 없음',
  error: '손목 센서 오류',
};

export function hasWristSensor() {
  const Ctor = window.RelativeOrientationSensor;
  return typeof Ctor === 'function' && Ctor.__imuQuatWrapped === true;
}

export function wristQuaternionOrder() {
  const Ctor = window.RelativeOrientationSensor;
  return (Ctor && Ctor.__imuQuatOrder) || 'wxyz';
}

// 들어온 쿼터니언을 경계에서 한 번만 W3C [x, y, z, w] 단위 쿼터니언으로 정규화
export function toW3C(raw, order = wristQuaternionOrder()) {
  if (!raw || raw.length < 4) return null;
  const q = order === 'xyzw'
    ? [raw[0], raw[1], raw[2], raw[3]]
    : [raw[1], raw[2], raw[3], raw[0]];
  if (!q.every(Number.isFinite)) return null;
  const norm = Math.hypot(q[0], q[1], q[2], q[3]);
  return norm > 1e-6 ? [q[0] / norm, q[1] / norm, q[2] / norm, q[3] / norm] : null;
}

function rotateVec(q, v) {
  const [x, y, z, w] = q;
  const [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx),
  ];
}

function quatConj(q) {
  return [-q[0], -q[1], -q[2], q[3]];
}

function quatMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

function twistDeg(q) {
  const d = q[0] * FOREARM_AXIS[0] + q[1] * FOREARM_AXIS[1] + q[2] * FOREARM_AXIS[2];
  return wrapDeg((2 * Math.atan2(d, q[3])) / RAD);
}

// 세계 위(+Z)를 전완 법선 평면에 투영해 중력 기준 비틀림각 계산 (장시간 드리프트 방지)
function gravityRoll(q) {
  const f = rotateVec(q, FOREARM_AXIS);
  const a = rotateVec(q, ACROSS_AXIS);
  const ux = -f[2] * f[0];
  const uy = -f[2] * f[1];
  const uz = 1 - f[2] * f[2];
  const conf = Math.hypot(ux, uy, uz);
  if (conf < ROLL_CONF_MIN) return { angle: null, conf };
  const upN = [ux / conf, uy / conf, uz / conf];
  const rightN = [
    f[1] * upN[2] - f[2] * upN[1],
    f[2] * upN[0] - f[0] * upN[2],
    f[0] * upN[1] - f[1] * upN[0],
  ];
  const c = a[0] * rightN[0] + a[1] * rightN[1] + a[2] * rightN[2];
  const s = a[0] * upN[0] + a[1] * upN[1] + a[2] * upN[2];
  return { angle: Math.atan2(-s, c) / RAD, conf };
}

function pointingAngles(q) {
  const f = rotateVec(q, FOREARM_AXIS);
  const horiz = Math.hypot(f[0], f[1]);
  return {
    yaw: horiz > 0.15 ? Math.atan2(f[0], f[1]) / RAD : null,
    pitch: Math.asin(clamp(f[2], -1, 1)) / RAD,
  };
}

function setState(next, why = '') {
  if (wrist.state !== next) log('손목', `${WRIST_TEXT[next] || next}${why ? ` · ${why}` : ''}`);
  wrist.state = next;
  wake();
}

let sensor = null;
let probeTimer = 0;
let silenceTimer = 0;
let wanted = false;
let settleCount = 0;
let lastTs = 0;
let lastQuat = null;
let ref = null; // { quat, yaw, pitch, roll }
let filters = [new OneEuro(), new OneEuro(), new OneEuro()];
let lastRawYaw = 0;
const WRIST_YAW_KEY = 'rayhud.wristYawSign';
let wristYawSign = -1; // 안경 실기(2026-12-23)에서 왼쪽이 +로 나와 기본 반전. 오른쪽이 +
try { if (localStorage.getItem(WRIST_YAW_KEY) === '1') wristYawSign = 1; } catch { /* 기본값 */ }

export function flipWristYaw() {
  wristYawSign = -wristYawSign;
  try { localStorage.setItem(WRIST_YAW_KEY, String(wristYawSign)); } catch { /* 이번 실행에만 적용 */ }
}

function clearTimers() {
  clearInterval(probeTimer);
  clearTimeout(silenceTimer);
  probeTimer = 0;
  silenceTimer = 0;
}

function detachSensor() {
  if (!sensor) return;
  const s = sensor;
  sensor = null;
  try { s.stop(); } catch { /* 이미 멈춘 센서 무시 */ }
}

// 센서가 바뀌면 0점도 달라짐
function dropRef() {
  lastQuat = null;
  ref = null;
  wrist.frameId++;
}

function captureRef(q) {
  const pt = pointingAngles(q);
  const gr = gravityRoll(q);
  ref = {
    quat: q,
    yaw: pt.yaw ?? lastRawYaw,
    pitch: pt.pitch,
    roll: gr.angle ?? 0,
  };
  filters = [new OneEuro(), new OneEuro(), new OneEuro()];
  wrist.roll = 0;
  wrist.pitch = 0;
  wrist.yaw = 0;
}

export function recenterWrist() {
  if (!lastQuat) {
    ref = null;
    wrist.roll = 0;
    wrist.pitch = 0;
    wrist.yaw = 0;
    return;
  }
  captureRef(lastQuat);
}

function openSensor() {
  clearTimers();
  detachSensor();
  const order = wristQuaternionOrder();
  wrist.order = order;
  settleCount = 0;
  lastTs = 0;
  dropRef();

  let s;
  try {
    s = new window.RelativeOrientationSensor({ sensorId: 'emg-wrist' });
  } catch {
    setState('error');
    return;
  }
  sensor = s;

  s.addEventListener('reading', () => {
    if (s !== sensor) return;
    const q = toW3C(s.quaternion, wristQuaternionOrder());
    if (!q) return;

    const ts = Number.isFinite(s.timestamp) && s.timestamp > 0 ? s.timestamp : performance.now();
    const dt = lastTs > 0 ? clamp((ts - lastTs) / 1000, 0.001, 0.2) : 0;
    lastTs = ts;
    if (dt > 0) wrist.hz = wrist.hz ? wrist.hz * 0.8 + (1 / dt) * 0.2 : 1 / dt;

    // 시작 직후 몇 샘플은 융합·좌우 미러 안정화 구간으로 폐기
    if (settleCount < SETTLE_SAMPLES) {
      settleCount++;
      lastQuat = q;
      return;
    }

    // 쓸 수 있는 값이 온 뒤에만 무응답 확인을 끝냄
    clearTimeout(silenceTimer);
    silenceTimer = 0;
    lastQuat = q;
    wrist.quat = q;
    if (!ref) captureRef(q);

    const pt = pointingAngles(q);
    if (pt.yaw !== null) lastRawYaw = pt.yaw;
    const gr = gravityRoll(q);
    wrist.rollConf = gr.conf;

    const relYaw = wrapDeg((pt.yaw ?? lastRawYaw) - ref.yaw);
    const relPitch = pt.pitch - ref.pitch;
    const relRoll = gr.angle !== null
      ? wrapDeg(gr.angle - ref.roll)
      : twistDeg(quatMul(quatConj(ref.quat), q));

    wrist.roll = filters[0].next(relRoll, dt);
    wrist.pitch = filters[1].next(relPitch, dt);
    wrist.yaw = filters[2].next(relYaw * wristYawSign, dt);
    setState('on');
  });

  s.addEventListener('error', (e) => {
    if (s !== sensor) return;
    pauseWrist();
    const name = e?.error?.name || '';
    if (name === 'NotAllowedError') setState('denied');
    else if (name === 'NotReadableError') setState('unworn');
    else setState('error');
  });

  silenceTimer = setTimeout(() => {
    if (s !== sensor || wrist.state === 'on') return;
    detachSensor();
    setState('silent');
  }, SILENCE_MS);

  try {
    s.start();
  } catch (err) {
    clearTimers();
    detachSensor();
    setState(err?.name === 'NotAllowedError' ? 'denied' : 'error', err?.name);
  }
}

function beginProbe() {
  clearTimers();
  setState('wait');
  wrist.order = '-';
  if (hasWristSensor()) {
    openSensor();
    return;
  }
  const deadline = performance.now() + PROBE_MS;
  probeTimer = setInterval(() => {
    if (!wanted) return clearTimers();
    if (hasWristSensor()) {
      openSensor();
    } else if (performance.now() >= deadline) {
      clearTimers();
      setState('none');
    }
  }, PROBE_STEP_MS);
}

// 화면을 열고 닫을 때 라우터가 호출. 3DoF 시험에서는 손목 버튼으로도 전환
export function useWrist(on) {
  if (!on) return stopWrist();
  if (sensor || probeTimer) return;
  wanted = true;
  if (!document.hidden) beginProbe();
}

function pauseWrist() {
  clearTimers();
  detachSensor();
  wrist.hz = 0;
  wrist.quat = null;
  dropRef();
  settleCount = 0;
  lastTs = 0;
  wrist.roll = 0;
  wrist.pitch = 0;
  wrist.yaw = 0;
  wrist.rollConf = 0;
  if (wrist.state === 'on' || wrist.state === 'wait') setState('off');
}

function stopWrist() {
  wanted = false;
  pauseWrist();
  if (wrist.state !== 'off') setState('off');
  wrist.order = '-';
}

// 페이지 이탈은 라우터가 처리. 화면만 숨겼을 때는 복귀할 때 다시 시작
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (sensor || probeTimer) pauseWrist();
  } else if (wanted && !sensor && !probeTimer) {
    beginProbe();
  }
});
