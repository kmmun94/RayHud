// 광고 가리기: 포스터의 두 모서리를 겨눠 집으면 그 방향에 밝은 그림을 고정(3DoF, 카메라 미사용)
// 빛을 더하는 화면이라 어둡게 지울 수 없음. 그래서 덮개에는 검은 부분을 두지 않음

import { head, startHead, HEAD_TEXT } from '../head.js?v=12-24-0857';
import { log } from '../log.js?v=12-24-0857';
import { IDLE } from '../loop.js?v=12-24-0857';
import { el, setText } from './dom.js?v=12-24-0857';
import { RAD, FOCAL, DIRS, wrap, clamp, project, offsetDirection, createView } from './world.js?v=12-24-0857';

const MARGIN = 1.04;    // 맞춘 크기보다 조금 크게 덮는 배율
const MIN_DEG = 2;      // 두 모서리가 이보다 가까우면 다시 요청
const MAX_DEG = 40;     // 두 모서리가 이보다 멀면 다시 요청
const VIEW_PX = 560;    // 포스터가 이보다 크게 보이면 물러서라고 안내
const PINCH_MS = 400;   // 집기가 반복 입력으로 들어와도 한 번으로 처리
const NOTE_MS = 5000;   // 안내 문구가 떠 있는 시간
const SIZE_STEP = 0.03; // 옮기는 중 밀기 한 번의 크기 변화
const NUDGE_PX = 8;     // 미세 조정 중 한 번 밀 때 가운데를 옮기는 거리
const LOOK_STEP = 1;    // 센서가 없을 때 방향키 한 번의 시점 이동(도)

const ARTS = [
  { id: 'sunset', title: '노을' },
  { id: 'wave', title: '물결' },
  { id: 'clock', title: '시계' },
];
const TIME = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
const DATE = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
const HELP = '집어 켜고 끄기 · 좌우로 그림 변경\n위로 미세 조정 · 아래로 메뉴';

// 두 모서리 방향에서 가운데 방향과 크기(px). 어느 대각선이든 상관없음
function rectOf(a, b) {
  const dx = wrap(b.yaw - a.yaw);
  const dy = b.pitch - a.pitch;
  const pitch = a.pitch + dy / 2;
  return {
    yaw: wrap(a.yaw + dx / 2),
    pitch,
    w: 2 * FOCAL * Math.tan((Math.abs(dx) / 2) * RAD) * Math.cos(pitch * RAD),
    h: 2 * FOCAL * Math.tan((Math.abs(dy) / 2) * RAD),
    degX: Math.abs(dx),
    degY: Math.abs(dy),
  };
}

export default {
  head: true,
  className: 'cover-page',
  mount(root) {
    const view = createView();
    let mode = 'idle';    // idle → first → second → cover ⇄ move / adjust
    let look = { yaw: 0, pitch: 0 };
    let corner = null;    // 먼저 집은 모서리 방향
    let poster = null;    // { yaw, pitch, w, h, frame }
    let before = null;    // 옮기기 전 상태. 나가면 되돌림
    let shown = true;
    let art = 0;
    let pinchAt = -Infinity;
    let note = '';
    let noteUntil = 0;

    const clockEl = el('span', { className: 'cover-time' });
    const dateEl = el('span', { className: 'cover-date' });
    const boxEl = el('div', { id: 'cover-box', hidden: true }, clockEl, dateEl);
    const crossEl = el('div', { id: 'cover-cross', hidden: true });
    const introEl = el('div', { className: 'cover-intro' },
      el('h1', { text: '광고 가리기' }),
      el('p', { text: '약 2m 앞에서 왼쪽 위와 오른쪽 아래 모서리를 차례로 겨눠 집기. 몸을 옮겨 어긋나면 위로 밀어 조정' }),
      el('p', { className: 'cover-start', text: '집어서 시작' }));
    const tipEl = el('p', { id: 'cover-tip', role: 'status' });
    // 화면 전체를 덮는 투명 버튼. 집기가 어디로 들어와도 같은 동작
    const mainBtn = el('button', { id: 'cover-main', className: 'pinch-all', type: 'button', 'aria-label': '집기', on: { click: pinch } });
    const moveBtn = el('button', { type: 'button', text: '위치 옮기기', on: { click: () => startMove('move') } });
    const againBtn = el('button', { type: 'button', text: '다시 맞추기', on: { click: () => aim() } });
    const tools = [moveBtn, againBtn];
    const toolsEl = el('div', { id: 'cover-tools', hidden: true }, ...tools);

    root.append(boxEl, crossEl, introEl, mainBtn, tipEl, toolsEl);

    function say(text) {
      note = text;
      noteUntil = performance.now() + NOTE_MS;
    }

    function openTools(on) {
      toolsEl.hidden = !on;
      (on ? moveBtn : mainBtn).focus({ preventScroll: true });
    }

    function aim(text = '') {
      pinchAt = performance.now();
      mode = 'first';
      corner = null;
      poster = null;
      openTools(false);
      say(text);
    }

    // 센서 전환과 집기가 같은 프레임에 들어올 수 있어 입력 때도 확인
    function updateView() {
      view.update(look);
      const base = poster ?? corner;
      if (!base || base.frame === view.frame) return true;
      before = null;
      aim('머리 센서 기준이 바뀜. 처음부터 다시');
      return false;
    }

    function startMove(nextMode) {
      if (!poster || !updateView()) return;
      if (nextMode === 'adjust' && !offsetDirection(poster, view.eye, 0, 0)) {
        say('포스터 가운데를 보거나 아래로 밀어 위치 옮기기');
        return;
      }
      pinchAt = performance.now();
      before = { poster: { ...poster }, shown };
      shown = true;
      mode = nextMode;
      openTools(false);
      say('');
    }

    async function pinch() {
      const now = performance.now();
      const repeated = now - pinchAt < PINCH_MS;
      pinchAt = now;
      if (repeated) return;
      if (mode === 'idle') {
        if (head.state !== 'on' && head.state !== 'wait') await startHead();
        if (mode === 'idle' && !root.hidden) aim();
        return;
      }
      if (!updateView()) return;
      if (mode === 'first') {
        if (head.state === 'wait') return;
        corner = { ...view.eye, frame: view.frame };
        mode = 'second';
        say('');
      } else if (mode === 'second') {
        const r = rectOf(corner, view.eye);
        const small = Math.min(r.degX, r.degY) < MIN_DEG;
        if (small || Math.max(r.degX, r.degY) > MAX_DEG) {
          aim(small ? '두 모서리가 너무 가까움. 처음부터 다시' : '두 모서리가 너무 멂. 처음부터 다시');
          return;
        }
        log('가리기', `맞춤 · 가로 ${r.degX.toFixed(1)}° 세로 ${r.degY.toFixed(1)}°`);
        poster = { yaw: r.yaw, pitch: r.pitch, w: r.w, h: r.h, frame: view.frame };
        shown = true;
        mode = 'cover';
        say(Math.max(r.w, r.h) > VIEW_PX ? '포스터가 화면보다 큼. 더 물러서서 다시 맞추기' : HELP);
      } else if (mode === 'move' || mode === 'adjust') {
        if (mode === 'move') Object.assign(poster, view.eye);
        before = null;
        mode = 'cover';
        say('이 자리에 고정');
      } else {
        shown = !shown;
        say(shown ? HELP : '가리기 꺼짐 · 집으면 다시 가리기');
      }
    }

    function coverKey(key) {
      if (!toolsEl.hidden) {
        if (key === 'ArrowUp') openTools(false);
        else if (key !== 'ArrowDown') tools[key === 'ArrowLeft' ? 0 : 1].focus();
      } else if (key === 'ArrowDown') {
        openTools(true);
      } else if (key === 'ArrowUp') {
        startMove('adjust');
      } else {
        art = (art + (key === 'ArrowRight' ? 1 : ARTS.length - 1)) % ARTS.length;
        shown = true;
        say(ARTS[art].title);
      }
    }

    function tip(now) {
      if (mode === 'idle' || !toolsEl.hidden) return '';
      if (head.state === 'wait') return HEAD_TEXT.wait;
      const extra = now < noteUntil ? note : '';
      const noHead = head.state === 'on' ? '' : `\n${HEAD_TEXT[head.state]}. 밀어서 시점 이동`;
      if (mode === 'first') return `${extra || '왼쪽 위 모서리를 십자에 맞추고 집기'}${noHead}`;
      if (mode === 'second') return `오른쪽 아래 모서리를 맞추고 집기${noHead}`;
      if (mode === 'adjust') return extra || '미세 조정 · 밀어 테두리 이동 · 집어 고정';
      if (mode === 'move') return head.state === 'on' ? '고개로 옮기고 집어서 고정\n밀면 크기 조절' : '집어서 고정';
      if (extra) return extra;
      return '';
    }

    return {
      enter() {
        mode = poster ? 'cover' : 'idle';
        openTools(false);
      },
      leave() {
        if (before) ({ poster, shown } = before); // 옮기다 나가면 원래 자리로
        before = null;
        corner = null;
        mode = poster ? 'cover' : 'idle';
      },
      key(key) {
        if (key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') {
          pinch();
          mainBtn.focus({ preventScroll: true });
          return true;
        }
        if (!DIRS[key]) return false;
        const [dx, dy] = DIRS[key];
        if (mode === 'cover') {
          coverKey(key);
        } else if (mode === 'adjust') {
          if (!updateView()) return true;
          const next = offsetDirection(poster, view.eye, dx * NUDGE_PX, -dy * NUDGE_PX);
          if (next) Object.assign(poster, next);
          say(next ? '' : '포스터 가운데를 보고 다시 밀기');
        } else if (mode !== 'idle' && head.state !== 'on') {
          look = { yaw: wrap(look.yaw + dx * LOOK_STEP), pitch: clamp(look.pitch + dy * LOOK_STEP, -80, 80) };
        } else if (mode === 'move') {
          poster.w = clamp(poster.w * (1 + dx * SIZE_STEP), 60, 1200);
          poster.h = clamp(poster.h * (1 + dy * SIZE_STEP), 60, 1200);
        }
        return true;
      },
      frame(now) {
        updateView();

        const aiming = mode === 'first' || mode === 'second';
        introEl.hidden = mode !== 'idle';
        crossEl.hidden = !aiming;
        if (mode === 'move') Object.assign(poster, view.eye);

        const box = mode === 'second' ? rectOf(corner, view.eye) : poster;
        const at = box && (aiming || shown) ? project(box, view.eye) : null;
        boxEl.hidden = !at;
        boxEl.className = mode === 'second' || mode === 'adjust' || mode === 'move' ? 'is-preview' : `art-${ARTS[art].id}`;
        if (at) {
          const grow = mode === 'second' ? 1 : MARGIN;
          boxEl.style.width = `${(box.w * grow).toFixed(1)}px`;
          boxEl.style.height = `${(box.h * grow).toFixed(1)}px`;
          boxEl.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -50%)`;
          const time = new Date();
          setText(clockEl, TIME.format(time));
          setText(dateEl, DATE.format(time));
        }
        setText(tipEl, tip(now));
        tipEl.hidden = !tipEl.textContent;
        return Math.min(now < noteUntil ? noteUntil - now : IDLE, at ? 60000 - (Date.now() % 60000) : IDLE);
      },
    };
  },
};
