// 높이 재기: 물건의 바닥과 꼭대기를 차례로 겨눠 집으면 눈높이와 고개 각도로 거리와 높이를 계산
// 바닥이 평평하고 같은 높이에 서 있을 때의 어림값. 카메라 미사용

import { head, headSetup, startHead, HEAD_TEXT } from '../head.js?v=12-24-1146';
import { log } from '../log.js?v=12-24-1146';
import { IDLE } from '../loop.js?v=12-24-1146';
import { el, setText } from './dom.js?v=12-24-1146';
import { RAD, DIRS, wrap, clamp, project } from './world.js?v=12-24-1146';

const EYE = { min: 80, max: 210, first: 160 }; // 눈높이(cm)
const MIN_DOWN = 3;     // 바닥을 이보다 덜 내려다보면 너무 먼 것으로 봄(도)
const MAX_UP = 75;      // 꼭대기를 이보다 올려다보면 너무 가까운 것으로 봄(도)
const MAX_SIDE = 10;    // 꼭대기를 겨눌 때 세로선에서 옆으로 벗어날 수 있는 각도(도)
const ERR_DEG = 1;      // 오차 표시에 쓰는 겨눔 오차(도)
const MAX_LEVEL = 30;   // 거울로 맞춘 값이 이보다 크면 다시 요청(도)
const BACK_MS = 100;    // 집는 순간의 고개 흔들림을 피하려고 이만큼 전까지의 값만 사용
const KEEP_MS = 400;    // 이만큼 전부터의 평균
const PINCH_MS = 400;   // 집기가 반복 입력으로 들어와도 한 번으로 처리
const STORE_KEY = 'rayhud.height';

const tan = (deg) => Math.tan(deg * RAD);
const distanceOf = (eye, base) => eye / tan(-base);
const heightOf = (eye, base, top) => eye + distanceOf(eye, base) * tan(top);

// 두 각도가 ERR_DEG만큼 틀렸을 때의 높이 오차(cm)
function errorOf(eye, base, top) {
  const byBase = (heightOf(eye, base - ERR_DEG, top) - heightOf(eye, base + ERR_DEG, top)) / 2;
  const byTop = (heightOf(eye, base, top + ERR_DEG) - heightOf(eye, base, top - ERR_DEG)) / 2;
  return Math.hypot(byBase, byTop);
}

const cm = (v) => (v < 300 ? `${Math.round(v)}cm` : `${(v / 100).toFixed(v < 1000 ? 2 : 1)}m`);
const far = (v) => `${(v / 100).toFixed(1)}m`;

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY)) ?? {};
    return {
      eye: Number.isFinite(s.eye) ? clamp(Math.round(s.eye), EYE.min, EYE.max) : EYE.first,
      level: Number.isFinite(s.level) ? clamp(s.level, -MAX_LEVEL, MAX_LEVEL) : 0,
      setup: typeof s.setup === 'string' ? s.setup : '',
    };
  } catch {
    return { eye: EYE.first, level: 0, setup: '' };
  }
}

export default {
  head: true,
  className: 'height-page',
  mount(root) {
    const set = load();  // level: 수평을 볼 때 센서가 주는 각도, setup: 그때의 센서 설정
    let mode = 'idle';   // idle → base → top → done, idle·done → mirror, base·top → idle(위로 밀기)
    let look = { yaw: 0, pitch: 0 }; // 센서가 없을 때 방향키로 옮긴 시점
    let eye = look;
    let frame = null;    // 잰 방향의 기준 번호. 바뀌면 처음부터
    let base = null;
    let top = null;
    let trail = [];      // 최근 방향 [{ t, yaw, pitch }]
    let pinchAt = -Infinity;
    let note = '';

    const lineEl = el('div', { id: 'height-line', hidden: true });
    const crossEl = el('div', { id: 'height-cross', className: 'aim-cross', hidden: true });
    const titleEl = el('h1', { text: '높이 재기' });
    const introEl = el('p');
    const introBox = el('div', { className: 'cover-intro' }, titleEl, introEl, el('p', { className: 'cover-start', text: '집어서 시작' }));
    const bigEl = el('p', { id: 'height-big' });
    const subEl = el('p', { id: 'height-sub' });
    const tipEl = el('p', { id: 'height-tip', role: 'status' });
    // 화면 전체를 덮는 투명 버튼. 집기가 어디로 들어와도 같은 동작
    const mainBtn = el('button', { id: 'height-main', className: 'pinch-all', type: 'button', 'aria-label': '집기', on: { click: pinch } });
    root.append(lineEl, crossEl, introBox, bigEl, subEl, tipEl, mainBtn);

    const live = () => head.state === 'on';
    const leveled = () => set.setup !== '' && set.setup === headSetup();

    function save() {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(set)); } catch { /* 이번 실행에만 적용 */ }
    }

    // 센서가 주는 그대로의 상하 각도. 정면 맞추기와 상관없이 수평이 0도
    const rawPitch = () => head.fastPitch + head.zeroPitch;

    function updateEye(now) {
      eye = live()
        ? { yaw: wrap(head.fastYaw + head.zeroYaw), pitch: rawPitch() - (leveled() ? set.level : 0) }
        : look;
      trail.push({ t: now, ...eye });
      while (trail.length > 1 && trail[1].t < now - KEEP_MS) trail.shift();
    }

    // 집기 직전의 평균 방향. 고개를 멈추면 센서 값이 뜸할 수 있어, 값이 없는 동안은 앞 값을 이어서 셈
    function steady(now) {
      if (!live() || !trail.length) return { ...eye };
      const first = trail[0];
      let [i, n, yaw, pitch] = [0, 0, 0, 0];
      for (let t = now - KEEP_MS; t <= now - BACK_MS; t += 20) {
        while (trail[i + 1]?.t <= t) i++;
        yaw += wrap(trail[i].yaw - first.yaw);
        pitch += trail[i].pitch;
        n++;
      }
      return { yaw: wrap(first.yaw + yaw / n), pitch: pitch / n };
    }

    // 바닥 바로 위가 아니면 거리가 달라 높이를 셀 수 없음. 위를 볼수록 같은 좌우 각도도 실제로는 덜 벗어남
    const aside = (at) => Math.abs(wrap(at.yaw - base.yaw)) * Math.cos(at.pitch * RAD) > MAX_SIDE;

    function begin(next, text = '') {
      mode = next;
      note = text;
      base = null;
      top = null;
      trail = [];
      frame = live() ? head.frameId : null;
    }

    // 새 기준의 값을 이전 기준의 평균에 섞지 않음
    function syncFrame() {
      const id = live() ? head.frameId : null;
      if (id === frame) return true;
      frame = id;
      trail = [];
      if (base) begin('base', '센서 기준이 바뀜. 처음부터 다시');
      return false;
    }

    async function pinch() {
      const now = performance.now();
      const repeated = now - pinchAt < PINCH_MS;
      pinchAt = now;
      if (repeated || head.state === 'wait' || !syncFrame()) return;
      if (mode === 'idle') {
        if (!live()) await startHead();
        if (mode === 'idle' && !root.hidden) begin('base');
        return;
      }
      if (mode === 'done') return begin('base');
      const at = steady(now);
      if (mode === 'mirror') {
        if (!live()) {
          note = '';
          startHead();
          return;
        }
        const level = at.pitch + (leveled() ? set.level : 0);
        if (Math.abs(level) > MAX_LEVEL) return void (note = '너무 기울어짐. 눈높이 거울을 보고 다시');
        Object.assign(set, { level, setup: headSetup() });
        save();
        log('높이', `수평 맞춤 ${level.toFixed(1)}°`);
        begin('idle', '수평을 맞춤');
      } else if (mode === 'base') {
        if (at.pitch > -MIN_DOWN) return void (note = '바닥이 너무 멂. 더 가까이');
        base = at;
        mode = 'top';
        note = '';
      } else {
        if (aside(at)) return; // 안내는 tip()에서 계속 보여 줌
        if (at.pitch <= base.pitch) return void (note = '꼭대기가 바닥보다 낮음');
        if (at.pitch > MAX_UP) return void (note = '너무 가까움. 물러서서 다시');
        top = at;
        mode = 'done';
        note = '';
        log('높이', `${cm(heightOf(set.eye, base.pitch, top.pitch))} · 거리 ${far(distanceOf(set.eye, base.pitch))} · 각도 ${base.pitch.toFixed(1)}° ${top.pitch.toFixed(1)}° · 눈높이 ${set.eye}`);
      }
    }

    function numbers() {
      if (mode === 'base') return eye.pitch < -MIN_DOWN ? ['', `거리 ${far(distanceOf(set.eye, eye.pitch))}`] : ['', ''];
      if (mode !== 'top' && mode !== 'done') return ['', ''];
      const end = top ?? eye;
      const dist = `거리 ${far(distanceOf(set.eye, base.pitch))}`;
      if (end.pitch <= base.pitch || end.pitch > MAX_UP || aside(end)) return ['', dist];
      const error = top ? ` · 오차 약 ±${cm(errorOf(set.eye, base.pitch, end.pitch))}` : '';
      return [cm(heightOf(set.eye, base.pitch, end.pitch)), dist + error];
    }

    function tip() {
      if (head.state === 'wait') return HEAD_TEXT.wait;
      // 센서가 있으면 처음으로 가는 방법. 없으면 밀기가 시점 이동이라 센서 상태
      const after = live() ? '\n위로 밀면 처음으로' : `\n${HEAD_TEXT[head.state]}. 밀어서 시점 이동`;
      if (mode === 'idle') return `${note ? `${note}\n` : ''}아래로 밀면 수평 맞추기${leveled() ? '(맞춰 둠)' : '(더 정확)'}`;
      if (mode === 'mirror' && !live()) return `${HEAD_TEXT[head.state]}. 집으면 다시 켜기\n위로 밀면 처음으로`;
      if (mode === 'mirror') return note || '거울 속 내 눈을 십자에 맞추고 집기';
      if (mode === 'base') return `${note || '물건이 바닥에 닿은 곳을 겨누고 집기'}${after}`;
      if (mode === 'top' && aside(eye)) return `옆으로 벗어남. 겨눈 바닥 바로 위로${after}`;
      if (mode === 'top') return `${note || '바로 위 꼭대기를 겨누고 집기'}${after}`;
      return `눈높이 ◀ ${set.eye}cm ▶ · 집으면 다시\n아래로 밀면 수평 맞추기`;
    }

    // 바닥에서 꼭대기(재는 중이면 십자)까지의 세로선. 바닥을 겨눈 쪽에 고정
    function drawLine() {
      const from = base && project(base, eye);
      const to = base && project({ yaw: base.yaw, pitch: (top ?? eye).pitch }, eye);
      lineEl.hidden = !from || !to;
      if (lineEl.hidden) return;
      const [y1, y2] = [clamp(to.y, -400, 400), clamp(from.y, -400, 400)];
      lineEl.style.height = `${Math.max(0, y2 - y1).toFixed(1)}px`;
      lineEl.style.transform = `translate(${clamp(from.x, -400, 400).toFixed(1)}px, ${y1.toFixed(1)}px)`;
    }

    return {
      enter() {
        begin('idle');
        mainBtn.focus({ preventScroll: true });
      },
      key(key) {
        if (key === 'Enter' && document.activeElement !== mainBtn) {
          pinch();
          mainBtn.focus({ preventScroll: true });
          return true;
        }
        if (!DIRS[key]) return false;
        const [dx, dy] = DIRS[key];
        if (mode === 'idle' || mode === 'done') {
          if (dx) {
            set.eye = clamp(set.eye + dx, EYE.min, EYE.max);
            save();
          } else if (dy < 0) {
            if (!live() && head.state !== 'wait') startHead();
            begin('mirror');
          }
        } else if (mode === 'mirror') {
          if (dy > 0) begin('idle');
        } else if (!live()) {
          look = { yaw: wrap(look.yaw + dx), pitch: clamp(look.pitch + dy, -80, 80) };
        } else if (dy > 0) {
          begin('idle');
        }
        return true;
      },
      frame(now) {
        syncFrame();
        updateEye(now);
        introBox.hidden = mode !== 'idle';
        crossEl.hidden = mode === 'idle' || mode === 'done';
        setText(introEl, `눈높이 ◀ ${set.eye}cm ▶\n키에서 12cm쯤 뺀 값. 좌우로 밀어 조절`);
        const [big, sub] = numbers();
        setText(bigEl, big);
        setText(subEl, sub);
        setText(tipEl, tip());
        drawLine();
        return IDLE;
      },
    };
  },
};
