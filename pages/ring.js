// 홈 허브(링 메뉴): 등록된 페이지를 방사형 슬롯으로 배치, 고개 또는 밴드로 선택

import { head, startHead, HEAD_TEXT } from '../head.js';
import { el } from './dom.js';

const RING_DEAD = 5;   // 가운데로 치는 각도
const RING_KEEP = 1.5; // 경계에서 선택이 떨리지 않게 두는 여유
const PER_PAGE = 6;    // 한 화면에 놓는 최대 슬롯 수 (초과 시 자동 페이지 나눔)

function ringRadius(count) {
  if (count <= 4) return { rx: 198, ry: 198 };
  if (count === 5) return { rx: 204, ry: 202 };
  return { rx: 204, ry: 208 };
}

export default {
  id: 'ring',
  title: '홈',
  mount(root, ctx) {
    const pages = ctx.pages;
    const totalPages = Math.max(1, Math.ceil(pages.length / PER_PAGE));
    let ringPage = 0;
    let ringPick = 'hub';
    let slots = [];

    const hub = el('button', {
      className: 'slot',
      id: 'hub',
      type: 'button',
      text: '고개로 고르기',
      on: { click: startHead },
    });
    const stateEl = el('p', { id: 'ring-state', role: 'status' });
    const slotsWrap = el('div', { className: 'ring-slots' });

    const pageBtn = el('button', {
      id: 'ring-page',
      type: 'button',
      hidden: totalPages <= 1,
      on: {
        click: () => {
          ringPage = (ringPage + 1) % totalPages;
          renderSlots();
          ringPick = 'hub';
          hub.focus();
        },
      },
    });

    root.append(slotsWrap, hub, stateEl, pageBtn);

    function renderSlots() {
      slotsWrap.textContent = '';
      const start = ringPage * PER_PAGE;
      const slice = pages.slice(start, start + PER_PAGE);
      const count = slice.length;
      const { rx, ry } = ringRadius(count);
      const compact = count >= 6;

      slots = slice.map((page, i) => {
        const rad = (i * 2 * Math.PI) / Math.max(1, count);
        const sin = Math.sin(rad);
        const cos = Math.cos(rad);
        const cx = 300 + rx * sin;
        const cy = 300 - ry * cos;
        const btn = el('button', {
          className: compact ? 'slot slot-compact' : 'slot',
          type: 'button',
          dataset: { open: page.id },
          text: page.title,
          on: { click: () => ctx.open(page.id) },
        });
        btn.style.left = `${(cx / 6).toFixed(2)}%`;
        btn.style.top = `${(cy / 6).toFixed(2)}%`;
        slotsWrap.append(btn);
        return { id: page.id, btn, sin, cos };
      });

      if (totalPages > 1) {
        pageBtn.textContent = `다음 (${ringPage + 1}/${totalPages})`;
      }
    }

    function ringTarget() {
      const { yaw, pitch } = head;
      const far = Math.hypot(yaw, pitch);
      if (far < RING_DEAD + (ringPick === 'hub' ? RING_KEEP : -RING_KEEP)) return 'hub';
      let bestId = 'hub';
      let bestScore = -Infinity;
      for (const s of slots) {
        const score = yaw * s.sin + pitch * s.cos + (s.id === ringPick ? RING_KEEP : 0);
        if (score > bestScore) {
          bestScore = score;
          bestId = s.id;
        }
      }
      return bestId;
    }

    function focusPick(id) {
      ringPick = id;
      if (id === 'hub') return hub.focus();
      const hit = slots.find((s) => s.id === id);
      if (hit) hit.btn.focus();
    }

    renderSlots();

    return {
      enter() {
        focusPick('hub');
      },
      frame() {
        hub.textContent = head.state === 'on' ? '정면 맞추기' : '고개로 고르기';
        stateEl.textContent = HEAD_TEXT[head.state];
        if (head.state !== 'on') return;
        const next = ringTarget();
        // 바뀔 때만 초점을 옮겨, 고개가 멈춰 있으면 밴드로 고른 것이 유지됨
        if (next !== ringPick) focusPick(next);
      },
    };
  },
};
