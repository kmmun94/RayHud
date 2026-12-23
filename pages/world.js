// 주변 방향에 고정(3DoF)하는 화면의 공용 계산. 방향(도)과 화면 위치(px) 변환, 기준 방향 유지

import { head } from '../head.js?v=12-24-0836';

export const RAD = Math.PI / 180;
export const FOCAL = 300 / Math.tan(7 * RAD); // 600px 화면이 약 14도. 1도에 약 43px

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const wrap = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;
export const DIRS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

// 방향(도)을 화면 위치(px, 가운데 기준)로. 뒤쪽이면 null
export function project(dir, eye) {
  const [dy, p, e] = [wrap(dir.yaw - eye.yaw) * RAD, dir.pitch * RAD, eye.pitch * RAD];
  const [a, b, c] = [Math.cos(p) * Math.sin(dy), Math.cos(p) * Math.cos(dy), Math.sin(p)];
  const front = b * Math.cos(e) + c * Math.sin(e);
  if (front < 0.1) return null;
  return { x: (FOCAL * a) / front, y: (-FOCAL * (c * Math.cos(e) - b * Math.sin(e))) / front };
}

// 화면 위치를 방향으로. project의 반대
export function unproject(at, eye) {
  const e = eye.pitch * RAD;
  const [a, up] = [at.x / FOCAL, -at.y / FOCAL];
  const b = Math.cos(e) - up * Math.sin(e);
  const c = Math.sin(e) + up * Math.cos(e);
  return { yaw: wrap(eye.yaw + Math.atan2(a, b) / RAD), pitch: Math.atan2(c, Math.hypot(a, b)) / RAD };
}

// 바라보는 방향. 처음 기준을 잡은 뒤에는 다른 화면에서 정면을 다시 맞춰도 유지
export function createView() {
  let anchor = null;
  const view = {
    eye: { yaw: 0, pitch: 0 },
    frame: null, // 기준의 번호. 값이 달라지면 전에 정한 방향은 쓸 수 없음
    anchored: () => anchor !== null,
    reset: () => { anchor = null; },
    // look은 센서가 없을 때 쓰는 시점
    update(look) {
      if (head.state !== 'on') {
        view.eye = { ...look };
        view.frame = null;
        return;
      }
      // 축·부호·센서가 바뀌면 절대 방향 기준도 바뀌므로 기준을 다시 잡음
      if (anchor && anchor.frame !== head.frameId) anchor = null;
      anchor ??= { yaw: head.zeroYaw, pitch: head.zeroPitch, frame: head.frameId };
      view.frame = head.frameId;
      // 필터 지연이 있으면 고정한 것이 고개를 따라왔다 돌아가므로 필터 없는 값 사용
      view.eye = { yaw: wrap(head.fastYaw + head.zeroYaw - anchor.yaw), pitch: head.fastPitch + head.zeroPitch - anchor.pitch };
    },
  };
  return view;
}
