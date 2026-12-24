// 고개 고르기: 고개를 돌린 쪽의 칸을 고르고 집어서 누르기. 메뉴에서 쓰던 방식을 따로 시험하는 화면

import { head, startHead, HEAD_TEXT } from '../head.js?v=12-24-1146';
import { IDLE } from '../loop.js?v=12-24-1146';
import { el, setText } from './dom.js?v=12-24-1146';

const DEAD = 6;         // 가운데로 치는 각도. 이 안에서는 고른 칸을 바꾸지 않음
const KEEP = 2;         // 경계에서 선택이 떨리지 않게 두는 여유(도)
const PX_PER_DEG = 20;  // 고개 표시 점의 배율. 10도 돌리면 칸 위치
const DOT_MAX = 230;    // 고개 표시 점이 나갈 수 있는 거리(px)
const PINCH_MS = 250;   // 집기가 반복 입력으로 들어와도 한 번으로 처리

const SLOTS = [
  { name: '위', key: 'ArrowUp', x: 0, y: 1 },
  { name: '오른쪽', key: 'ArrowRight', x: 1, y: 0 },
  { name: '아래', key: 'ArrowDown', x: 0, y: -1 },
  { name: '왼쪽', key: 'ArrowLeft', x: -1, y: 0 },
];

export default {
  head: true,
  className: 'headpick-page',
  mount(root) {
    let pick = 0;
    let goal = 1;
    let hits = 0;
    let misses = 0;
    let origin = null;   // 가운데로 삼은 고개 방향과 그때의 센서 기준 번호
    let pinchAt = -Infinity;

    const slotEls = SLOTS.map((s) => {
      const node = el('div', { className: 'headpick-slot', text: s.name });
      node.style.transform = `translate(${s.x * 200}px, ${-s.y * 170}px)`;
      return node;
    });
    const dot = el('div', { id: 'headpick-dot', className: 'ring-dot', hidden: true });
    const countEl = el('p', { id: 'headpick-count' });
    const tipEl = el('p', { id: 'headpick-tip', role: 'status' });
    const mainBtn = el('button', { id: 'headpick-main', className: 'pinch-all', type: 'button', 'aria-label': '집기', on: { click: pinch } });
    root.append(...slotEls, dot, countEl, tipEl, mainBtn);

    function pinch() {
      const now = performance.now();
      const repeated = now - pinchAt < PINCH_MS;
      pinchAt = now;
      if (repeated || head.state === 'wait') return;
      if (head.state === 'off') {
        startHead();
        return;
      }
      if (pick !== goal) {
        misses++;
        return;
      }
      hits++;
      goal = (goal + 1 + Math.floor(Math.random() * (SLOTS.length - 1))) % SLOTS.length;
    }

    function track() {
      // 켜거나 화면을 연 순간 보던 방향이 가운데. 센서 기준이 바뀌면 다시 잡음
      if (origin?.frame !== head.frameId) origin = { yaw: head.yaw, pitch: head.pitch, frame: head.frameId };
      const x = head.yaw - origin.yaw;
      const y = head.pitch - origin.pitch;
      const far = Math.hypot(x, y);
      const scale = PX_PER_DEG * Math.min(1, DOT_MAX / (far * PX_PER_DEG || 1));
      dot.style.transform = `translate(${(x * scale).toFixed(1)}px, ${(-y * scale).toFixed(1)}px)`;
      if (far < DEAD) return;
      const score = (i) => x * SLOTS[i].x + y * SLOTS[i].y + (i === pick ? KEEP : 0);
      pick = SLOTS.reduce((best, _, i) => (score(i) > score(best) ? i : best), pick);
    }

    return {
      enter() {
        origin = null;
        [pick, hits, misses] = [0, 0, 0];
        goal = 1;
        mainBtn.focus({ preventScroll: true });
      },
      key(key) {
        if (key === 'Enter' && document.activeElement !== mainBtn) {
          pinch();
          mainBtn.focus({ preventScroll: true });
          return true;
        }
        const i = SLOTS.findIndex((s) => s.key === key);
        if (i < 0) return false;
        if (head.state === 'on') origin = null; // 밀면 지금 보는 쪽이 가운데
        else pick = i;
        return true;
      },
      frame() {
        const on = head.state === 'on';
        if (on) track();
        dot.hidden = !on;
        slotEls.forEach((node, i) => {
          node.classList.toggle('is-goal', i === goal);
          node.classList.toggle('is-pick', i === pick);
        });
        setText(countEl, `맞힘 ${hits}\n빗나감 ${misses}`);
        setText(tipEl, on ? '주황 칸 쪽으로 고개를 돌리고 집기 · 밀면 가운데 맞추기'
          : head.state === 'off' ? '집으면 고개 센서 켜기'
            : `${HEAD_TEXT[head.state]}${head.state === 'wait' ? '' : ' · 밀어서 고르고 집기'}`);
        return IDLE;
      },
    };
  },
};
