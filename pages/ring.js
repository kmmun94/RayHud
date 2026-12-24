// 링 메뉴: 항목을 방사형으로 배치하고 밴드로 밀어 고르고 집어서 열기. 시작 화면과 묶음 화면이 함께 사용
// 끌기를 켠 안경(body의 touch-action: none)에서는 집기가 포인터로 들어와 화면 한 점을 누름.
// 그래서 가운데에는 버튼을 두지 않고, 버튼이 아닌 곳을 누르면 초점이 있는 항목을 누른 것으로 처리

import { el } from './dom.js?v=12-24-0951';

const RADIUS = 200;     // 가운데에서 항목까지의 거리(px)
const VERSION = new URL(import.meta.url).searchParams.get('v') || '개발'; // 안경이 새 버전을 받았는지 확인용

export function createRing({ id, title, items, name = '' }) {
  return {
    id,
    title,
    className: 'ring',
    mount(root, ctx) {
      let last = items[0]?.id ?? null; // 돌아오면 직전에 연 항목부터. 처음에는 첫 항목
      let pressed = null;  // 포인터를 누른 순간 초점이 있던 버튼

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
