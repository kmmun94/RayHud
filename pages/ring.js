// 링 메뉴: 항목을 가운데를 비운 고리 모양으로 배치하고 밴드로 밀어 고르고 집어서 열기. 시작 화면과 묶음 화면이 함께 사용
// 끌기를 켠 안경(body의 touch-action: none)에서는 집기가 포인터로 들어와 화면 한 점을 누름.
// 그래서 가운데에는 버튼을 두지 않고, 버튼이 아닌 곳을 누르면 초점이 있는 항목을 누른 것으로 처리

import { el } from './dom.js?v=12-24-1146';

const RADIUS = 200;     // 가운데에서 바깥 항목까지의 거리(px)
const SLOT_H = 104;     // 버튼의 가장 큰 높이(px). 폭은 style.css의 .slot
const GAP = 12;         // 위아래 버튼 사이(px)
const FONT = 30;
const VERSION = new URL(import.meta.url).searchParams.get('v') || '개발'; // 안경이 새 버전을 받았는지 확인용

// 위 가운데부터 시계 방향. 위·아래 가운데에 하나씩 두고 나머지는 양옆 기둥에 나눔(홀수면 아래 가운데는 비움).
// 폭이 넓은 글자 버튼이라 기둥은 세로로만 좁아짐. 기둥에 3개를 넘으면 높이를, 더 많으면 글자도 줄임
export function ringLayout(count) {
  const side = Math.floor((count - 1) / 2);
  const reach = side > 2 ? RADIUS : (side - 1) * (RADIUS / 2); // 기둥 맨 위·아래 항목의 높이
  const step = side > 1 ? (2 * reach) / (side - 1) : Infinity;
  const height = Math.min(SLOT_H, Math.floor(step - GAP));
  const column = Array.from({ length: side }, (_, i) => (side > 1 ? i * step - reach : 0));
  const spots = [
    { x: 0, y: -RADIUS },
    ...column.map((y) => ({ x: RADIUS, y })),
    ...(count % 2 ? [] : [{ x: 0, y: RADIUS }]),
    ...column.map((y) => ({ x: -RADIUS, y })).reverse(),
  ];
  return { spots, height, font: Math.min(FONT, Math.floor(height * 0.4)) };
}

export function createRing({ id, title, items, name = '' }) {
  return {
    id,
    title,
    className: 'ring',
    mount(root, ctx) {
      let last = items[0]?.id ?? null; // 돌아오면 직전에 연 항목부터. 처음에는 첫 항목
      let pressed = null;  // 포인터를 누른 순간 초점이 있던 버튼

      const { spots, height, font } = ringLayout(items.length);
      const slots = items.map((item, i) => {
        const btn = el('button', {
          className: 'slot',
          type: 'button',
          dataset: { open: item.id },
          text: item.title,
          on: { click: () => { last = item.id; ctx.open(item.id); } },
        });
        btn.style.left = `${((300 + spots[i].x) / 6).toFixed(2)}%`;
        btn.style.top = `${((300 + spots[i].y) / 6).toFixed(2)}%`;
        btn.style.height = `${height}px`;
        btn.style.fontSize = `${font}px`;
        return { id: item.id, btn };
      });

      root.append(
        ...slots.map((s) => s.btn),
        el('p', { className: 'ring-name', text: name }),
        el('p', { className: 'ring-state', text: '밀어서 고르고 집어서 열기' }),
        el('p', { className: 'ring-ver', text: VERSION }),
      );

      // 버튼이 아닌 곳을 누르면 초점을 잃지 않게 막고, 초점이 있던 버튼을 누름
      root.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        pressed = root.contains(document.activeElement) ? document.activeElement : null;
        e.preventDefault();
      });
      root.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const btn = pressed ?? (root.contains(document.activeElement) ? document.activeElement : null);
        pressed = null;
        if (btn?.tagName === 'BUTTON') btn.click();
      });

      return {
        enter() {
          slots.find((s) => s.id === last)?.btn.focus();
        },
      };
    },
  };
}
