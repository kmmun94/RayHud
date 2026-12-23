// 공간 카드: 고개를 돌려 주변에 고정된 카드 보기

import { head, recenter } from '../head.js';
import { el } from './dom.js';

const PX_PER_DEG = 30; // 600px 화면이 약 20도
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export default {
  id: 'space',
  title: '공간 카드',
  mount(root) {
    const dateEl = el('p', { id: 'date', className: 'big' });
    const weekdayEl = el('p', { id: 'weekday' });
    const clockEl = el('p', { id: 'clock', className: 'big' });

    const cardDefs = [
      { yaw: -22, pitch: 0, node: el('section', { className: 'card' }, el('h2', { text: '날짜' }), dateEl, weekdayEl) },
      { yaw: 0, pitch: 0, node: el('section', { className: 'card' }, el('h2', { text: '공간 카드' }), el('p', { text: '고개를 왼쪽, 오른쪽, 위로 돌리면 다른 카드가 보임' })) },
      { yaw: 22, pitch: 0, node: el('section', { className: 'card' }, el('h2', { text: '시계' }), clockEl) },
      { yaw: 0, pitch: 20, node: el('section', { className: 'card' }, el('h2', { text: '위쪽 카드' }), el('p', { text: '자주 안 보는 정보를 두는 자리' })) },
    ];

    const more = {
      left: el('span', { id: 'more-left', className: 'more', text: '◀' }),
      right: el('span', { id: 'more-right', className: 'more', text: '▶' }),
      up: el('span', { id: 'more-up', className: 'more', text: '▲' }),
    };

    let look = { yaw: 0, pitch: 0 }; // 방향키로 옮긴 시점

    const centerBtn = el('button', {
      id: 'space-center',
      type: 'button',
      text: '정면 맞추기',
      on: {
        click: () => {
          look = { yaw: 0, pitch: 0 };
          recenter();
        },
      },
    });

    root.append(
      ...cardDefs.map((c) => c.node),
      more.left,
      more.right,
      more.up,
      centerBtn,
    );

    return {
      enter() {
        look = { yaw: 0, pitch: 0 };
        recenter();
        centerBtn.focus();
      },
      key(key) {
        const step = { ArrowLeft: [-22, 0], ArrowRight: [22, 0], ArrowUp: [0, 20], ArrowDown: [0, -20] }[key];
        if (!step) return false;
        look = { yaw: clamp(look.yaw + step[0], -22, 22), pitch: clamp(look.pitch + step[1], 0, 20) };
        return true;
      },
      frame() {
        const now = new Date();
        clockEl.textContent = now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
        dateEl.textContent = now.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
        weekdayEl.textContent = now.toLocaleDateString('ko-KR', { weekday: 'long' });
        const eye = { yaw: head.yaw + look.yaw, pitch: head.pitch + look.pitch };
        const hidden = { left: false, right: false, up: false };
        for (const c of cardDefs) {
          const x = (c.yaw - eye.yaw) * PX_PER_DEG;
          const y = -(c.pitch - eye.pitch) * PX_PER_DEG;
          c.node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
          if (x < -300) hidden.left = true;
          if (x > 300) hidden.right = true;
          if (y < -300) hidden.up = true;
        }
        for (const side in hidden) more[side].hidden = !hidden[side];
      },
    };
  },
};
