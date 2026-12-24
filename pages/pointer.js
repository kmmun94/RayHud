// 손목 포인터: 손목이 가리키는 쪽의 칸을 고르고 집어서 누르기. 켜진 칸 10개를 누르는 연습

import { wrist, useWrist, recenterWrist, WRIST_TEXT } from '../wrist.js?v=12-24-0951';
import { log } from '../log.js?v=12-24-0951';
import { IDLE } from '../loop.js?v=12-24-0951';
import { el, setText } from './dom.js?v=12-24-0951';
import { clamp, wrapDeg, valueBefore } from './dial.js?v=12-24-0951';

const GAIN = 13;        // 손목 1도당 커서 이동(px). 약 20도면 화면 끝
const EDGE_X = 270;     // 커서가 가운데에서 벗어나는 한계(px)
const EDGE_Y = 150;
const KEEP_PX = 24;     // 칸 경계에서 선택이 떨리지 않게 두는 여유(px)
const BACK_MS = 120;    // 집는 순간의 손목 튐을 피하려고 되돌아보는 시간
const KEEP_MS = 400;
const PINCH_MS = 250;   // 집기가 반복 입력으로 들어와도 한 번으로 처리
const ROUND = 10;       // 한 판에 누를 칸 수

const COLS = [-190, 0, 190];
const ROWS = [-80, 80];
const TILES = ROWS.flatMap((y) => COLS.map((x) => ({ x, y })));

export default {
  className: 'pointer-page',
  mount(root) {
    let mode = 'ready';  // ready → play → done
    let origin = { yaw: 0, pitch: 0 }; // 커서가 가운데에 오는 손목 방향
    let frame = -1;      // origin을 잡은 손목 센서의 기준 번호
    let cursor = { x: 0, y: 0 };
    let pick = 1;
    let goal = -1;
    let history = [];    // 최근에 고른 칸 [{ t, value }]
    let hits = 0;
    let misses = 0;
    let shownAt = 0;
    let total = 0;       // 맞힌 칸의 반응 시간 합(ms)
    let pinchAt = -Infinity;
    let note = '';

    const countEl = el('h1', { id: 'pointer-count' });
    const stateEl = el('p', { id: 'pointer-state', className: 'twist-state', role: 'status' });
    const tipEl = el('p', { id: 'pointer-tip', role: 'status' });
    const dot = el('div', { id: 'pointer-dot', className: 'ring-dot' });
    const tiles = TILES.map((t) => {
      const node = el('div', { className: 'pointer-tile' });
      node.style.transform = `translate(${t.x}px, ${t.y}px)`;
      return node;
    });
    // 화면 전체를 덮는 투명 버튼. 집기가 어디로 들어와도 같은 동작
    const mainBtn = el('button', { id: 'pointer-main', className: 'pinch-all', type: 'button', 'aria-label': '집기', on: { click: pinch } });
    root.append(el('div', { className: 'pointer-top' }, countEl, stateEl), ...tiles, dot, tipEl, mainBtn);

    const live = () => wrist.state === 'on';

    function clearOrigin() {
      origin = { yaw: 0, pitch: 0 };
      cursor = { x: 0, y: 0 };
      history = [];
      frame = wrist.frameId;
    }

    function center() {
      recenterWrist();
      clearOrigin();
    }

    // 센서가 다시 연결되면 0점이 달라져 옛 가운데와 최근 기록을 쓸 수 없음
    function syncFrame() {
      if (frame !== wrist.frameId) clearOrigin();
    }

    function nextGoal(now) {
      let next;
      do next = Math.floor(Math.random() * TILES.length); while (next === goal || next === pick);
      goal = next;
      shownAt = now;
    }

    function pinch() {
      const now = performance.now();
      const repeated = now - pinchAt < PINCH_MS;
      pinchAt = now;
      if (repeated || wrist.state === 'wait') return;
      if (mode !== 'play') {
        center();
        [hits, misses, total, note] = [0, 0, 0, ''];
        mode = 'play';
        nextGoal(now);
        return;
      }
      syncFrame();
      const chosen = live() ? valueBefore(history, now, BACK_MS, pick) : pick;
      if (chosen !== goal) {
        misses++;
        note = '빗나감';
        return;
      }
      hits++;
      total += now - shownAt;
      note = '';
      if (hits < ROUND) return nextGoal(now);
      goal = -1;
      mode = 'done';
      log('포인터', `${live() ? '손목' : '방향키'} · 평균 ${(total / hits / 1000).toFixed(2)}초 · 빗나감 ${misses}`);
    }

    // 커서에서 가장 가까운 칸. 지금 고른 칸은 조금 더 가깝게 봄
    function nearest() {
      let best = pick;
      let bestFar = Infinity;
      TILES.forEach((t, i) => {
        const far = Math.hypot(t.x - cursor.x, t.y - cursor.y) - (i === pick ? KEEP_PX : 0);
        if (far < bestFar) [best, bestFar] = [i, far];
      });
      return best;
    }

    function track(now) {
      syncFrame();
      let x = wrapDeg(wrist.yaw - origin.yaw) * GAIN;
      let y = -(wrist.pitch - origin.pitch) * GAIN;
      // 화면 끝을 넘으면 기준을 끌고 감. 되돌리면 바로 반응하고, 손목 센서의 좌우 밀림도 여기서 풀림
      if (Math.abs(x) > EDGE_X) {
        x = clamp(x, -EDGE_X, EDGE_X);
        origin.yaw = wrapDeg(wrist.yaw - x / GAIN);
      }
      if (Math.abs(y) > EDGE_Y) {
        y = clamp(y, -EDGE_Y, EDGE_Y);
        origin.pitch = wrist.pitch + y / GAIN;
      }
      cursor = { x, y };
      pick = nearest();
      history.push({ t: now, value: pick });
      while (history.length > 1 && history[0].t < now - KEEP_MS) history.shift();
    }

    function tip() {
      if (wrist.state === 'wait') return '밴드를 찾는 중';
      const how = live() ? '손목으로 가리키고 집기 · 밀면 가운데 맞추기' : '밀어서 고르고 집기';
      if (mode === 'ready') return live() ? '팔을 앞으로 편하게 두고 집어서 시작' : '집어서 시작';
      if (mode === 'done') return `평균 ${(total / hits / 1000).toFixed(2)}초 · 빗나감 ${misses}\n집으면 다시`;
      return note ? `${note} · ${how}` : how;
    }

    return {
      useWrist,
      enter() {
        mode = 'ready';
        goal = -1;
        note = '';
        pick = 1;
        history = [];
        mainBtn.focus({ preventScroll: true });
      },
      key(key) {
        if (key === 'Enter' && document.activeElement !== mainBtn) {
          pinch();
          mainBtn.focus({ preventScroll: true });
          return true;
        }
        if (!key.startsWith('Arrow')) return false;
        if (live()) {
          center();
          return true;
        }
        const n = COLS.length;
        if (key === 'ArrowLeft' && pick % n > 0) pick--;
        if (key === 'ArrowRight' && pick % n < n - 1) pick++;
        if (key === 'ArrowUp' && pick >= n) pick -= n;
        if (key === 'ArrowDown' && pick < n) pick += n;
        return true;
      },
      frame(now) {
        if (live()) track(now);
        dot.hidden = !live();
        dot.style.transform = `translate(${cursor.x.toFixed(1)}px, ${cursor.y.toFixed(1)}px)`;
        tiles.forEach((node, i) => {
          node.classList.toggle('is-goal', i === goal);
          node.classList.toggle('is-pick', i === pick);
        });
        setText(countEl, mode === 'ready' ? '손목 포인터' : `${hits} / ${ROUND}`);
        setText(stateEl, live() ? `좌우 ${Math.round(wrist.yaw)}° · 상하 ${Math.round(wrist.pitch)}°` : WRIST_TEXT[wrist.state]);
        setText(tipEl, tip());
        return IDLE;
      },
    };
  },
};
