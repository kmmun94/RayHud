// 링 메뉴: 항목을 방사형으로 배치하고 고개 또는 밴드로 선택. 시작 화면과 묶음 화면이 함께 사용
// 고개로 고르기는 수정 전까지 임시로 끔(HEAD_PICK). 밴드 밀기·집기만 사용

import { head, startHead, HEAD_TEXT } from '../head.js';
import { el } from './dom.js';

const RING_DEAD = 5;   // 가운데로 치는 각도
const RING_KEEP = 1.5; // 경계에서 선택이 떨리지 않게 두는 여유
const RADIUS = 200;    // 가운데에서 항목까지의 거리(px)
const HEAD_PICK = false; // 고개로 고르기 사용 여부

export function createRing({ id, title, items, name = '' }) {
  return {
    id,
    title,
    className: 'ring',
    mount(root, ctx) {
      let pick = 'hub';
      let armed = false; // 고개가 가운데를 한 번 지난 뒤에만 고개로 선택
      let last = HEAD_PICK ? 'hub' : (items[0]?.id ?? 'hub');

      const hub = el('button', { className: 'slot hub', type: 'button', hidden: !HEAD_PICK, on: { click: startHead } });
      const stateEl = el('p', { className: 'ring-state', role: 'status' });
      const slots = items.map((item, i) => {
        const rad = (i * 2 * Math.PI) / items.length;
        const [sin, cos] = [Math.sin(rad), Math.cos(rad)];
        const btn = el('button', {
          className: 'slot',
          type: 'button',
          dataset: { open: item.id },
          text: item.title,
          on: { click: () => { last = item.id; ctx.open(item.id); } },
        });
        btn.style.left = `${((300 + RADIUS * sin) / 6).toFixed(2)}%`;
        btn.style.top = `${((300 - RADIUS * cos) / 6).toFixed(2)}%`;
        return { id: item.id, btn, sin, cos };
      });

      root.append(...slots.map((s) => s.btn), hub, el('p', { className: 'ring-name', text: name }), stateEl);

      function target() {
        const { yaw, pitch } = head;
        const far = Math.hypot(yaw, pitch);
        if (far < RING_DEAD + (pick === 'hub' ? RING_KEEP : -RING_KEEP)) return 'hub';
        let best = 'hub';
        let bestScore = -Infinity;
        for (const s of slots) {
          const score = yaw * s.sin + pitch * s.cos + (s.id === pick ? RING_KEEP : 0);
          if (score > bestScore) [best, bestScore] = [s.id, score];
        }
        return best;
      }

      function focusPick(next) {
        pick = next;
        (slots.find((s) => s.id === next)?.btn ?? hub).focus();
      }

      return {
        enter() {
          armed = false;
          focusPick(last); // 돌아오면 직전에 연 항목부터
        },
        frame() {
          if (!HEAD_PICK) {
            stateEl.textContent = '밀어서 고르고 집어서 열기';
            return;
          }
          const on = head.state === 'on';
          hub.textContent = on ? '정면 맞추기' : '고개로 고르기';
          stateEl.textContent = on && !armed ? '가운데를 보면 고개로 선택' : HEAD_TEXT[head.state];
          if (!on) return;
          if (!armed) {
            if (Math.hypot(head.yaw, head.pitch) >= RING_DEAD) return;
            armed = true;
            pick = 'hub';
            return;
          }
          const next = target();
          // 바뀔 때만 초점을 옮겨, 고개가 멈춰 있으면 밴드로 고른 것이 유지됨
          if (next !== pick) focusPick(next);
        },
      };
    },
  };
}
