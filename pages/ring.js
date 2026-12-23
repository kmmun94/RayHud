// 링 메뉴: 항목을 방사형으로 배치하고 밴드 또는 고개로 선택. 시작 화면과 묶음 화면이 함께 사용
// 기본은 밴드(밀기·집기). 고개로 고르기는 오른쪽 위 버튼으로 켜고 끄며, 밴드를 쓰면 고개는 잠시 쉼
// 끌기를 켠 안경(body의 touch-action: none)에서는 집기가 포인터로 들어와 화면 한 점을 누름.
// 그래서 가운데에는 버튼을 두지 않고, 버튼이 아닌 곳을 누르면 초점이 있는 항목을 누른 것으로 처리

import { head, startHead, HEAD_TEXT } from '../head.js?v=12-23-1642';
import { el } from './dom.js?v=12-23-1642';

const RING_DEAD = 6;    // 가운데로 치는 각도. 이 안에서는 초점을 바꾸지 않음
const RING_KEEP = 2;    // 경계에서 선택이 떨리지 않게 두는 여유(도)
const RESUME = 8;       // 밴드로 고른 뒤 고개가 이만큼 움직이면 다시 고개로 선택(도)
const RADIUS = 200;     // 가운데에서 항목까지의 거리(px)
const PX_PER_DEG = 20;  // 고개 표시 점의 배율. 10도 돌리면 항목 위치
const DOT_MAX = 230;    // 고개 표시 점이 나갈 수 있는 거리(px)
const VERSION = new URL(import.meta.url).searchParams.get('v') || '개발'; // 안경이 새 버전을 받았는지 확인용
const HEAD_PICK = true; // 고개로 고르기 버튼 표시(오른쪽 위). 기본은 꺼짐이라 켜야 동작

// 모든 링 화면이 공유. 홈에서 켜면 묶음 화면에서도 켜져 있음. 앱을 다시 열면 꺼짐
let useHead = false;

export function createRing({ id, title, items, name = '' }) {
  return {
    id,
    title,
    className: 'ring',
    mount(root, ctx) {
      let pick = items[0]?.id ?? null;
      let last = pick;     // 돌아오면 직전에 연 항목부터. 처음에는 첫 항목
      let origin = null;   // 고개 선택의 가운데로 삼은 방향
      let band = null;     // 밴드로 고른 순간의 고개 방향. 있으면 고개 선택을 쉼
      let selfFocus = false;
      let pressed = null;  // 포인터를 누른 순간 초점이 있던 버튼

      const headBtn = el('button', { className: 'ring-head', type: 'button', hidden: !HEAD_PICK, on: { click: toggleHead } });
      const dot = el('div', { className: 'ring-dot', hidden: true });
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

      root.append(
        ...slots.map((s) => s.btn), headBtn, dot,
        el('p', { className: 'ring-name', text: name }), stateEl,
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

      // 밴드 밀기·방향키·마우스로 초점이 옮겨지면 고개 선택을 잠시 멈춤
      root.addEventListener('focusin', (e) => {
        if (selfFocus) return;
        const s = slots.find((x) => x.btn === e.target);
        if (s) pick = s.id;
        if (useHead) band = { yaw: head.yaw, pitch: head.pitch };
      });

      async function toggleHead() {
        origin = null;
        band = null;
        if (useHead) {
          useHead = false;
          return;
        }
        useHead = true;
        await startHead(); // 이미 켜져 있으면 정면만 다시 맞춤
      }

      function target(x, y) {
        const far = Math.hypot(x, y);
        if (far < RING_DEAD) return pick;
        let best = pick;
        let bestScore = -Infinity;
        for (const s of slots) {
          const score = x * s.sin + y * s.cos + (s.id === pick ? RING_KEEP : 0);
          if (score > bestScore) [best, bestScore] = [s.id, score];
        }
        return best;
      }

      function focusPick(next) {
        pick = next;
        selfFocus = true;
        (slots.find((s) => s.id === next)?.btn ?? headBtn).focus();
        selfFocus = false;
      }

      return {
        enter() {
          origin = null;
          band = null;
          focusPick(last);
        },
        frame() {
          const on = useHead && head.state === 'on';
          headBtn.textContent = useHead ? '고개 끄기' : '고개 켜기';
          dot.hidden = !on;
          if (!useHead) {
            stateEl.textContent = '밀어서 고르고 집어서 열기';
            return;
          }
          if (!on) {
            stateEl.textContent = HEAD_TEXT[head.state];
            return;
          }
          if (!origin) {
            // 켜거나 화면을 연 순간 보던 방향이 가운데. 지금 초점은 고개를 크게 움직일 때까지 유지
            origin = { yaw: head.yaw, pitch: head.pitch };
            band = { ...origin };
          }

          const x = head.yaw - origin.yaw;
          const y = head.pitch - origin.pitch;
          const far = Math.hypot(x, y) * PX_PER_DEG;
          const k = far > DOT_MAX ? DOT_MAX / far : 1;
          dot.style.transform = `translate(${(x * PX_PER_DEG * k).toFixed(1)}px, ${(-y * PX_PER_DEG * k).toFixed(1)}px)`;

          if (band && Math.hypot(head.yaw - band.yaw, head.pitch - band.pitch) < RESUME) {
            dot.classList.add('rest');
            stateEl.textContent = '고개를 돌리면 그쪽을 고름';
            return;
          }
          band = null;
          dot.classList.remove('rest');
          stateEl.textContent = '고개를 돌려 고르고 집어서 열기';
          const next = target(x, y);
          if (next && next !== pick) focusPick(next);
        },
      };
    },
  };
}
