// 공간 카드: 카드를 집어 끌거나 고개로 옮겨 주변에 고정(3DoF)

import { head, startHead, recenter } from '../head.js?v=12-23h';
import { el } from './dom.js?v=12-23h';

const RAD = Math.PI / 180;
const FOCAL = 300 / Math.tan(7 * RAD); // 600px 화면이 약 14도. 1도에 약 43px
const EDGE = 230;       // 들고 있는 카드가 화면 가운데에서 벗어나는 한계(px)
const DRAG_GAIN = 1;    // 밴드로 끈 거리의 배율
const MOVE_PX = 12;     // 이보다 많이 끌면 끌기로 판정
const HOLD_MS = 250;    // 이보다 오래 집고 있으면 들기로 판정
const TAP_MS = 600;     // 움직임 없이 이 안에 놓으면 짧은 집기로 판정
const STILL_DEG = 1.5;  // 집은 동안 고개가 이보다 적게 움직이면 멈춘 것으로 판정
const STEP_PX = 24;     // 들고 있을 때 방향키 한 번의 이동
const STEP_DEG = 2;     // 센서가 없을 때 방향키 한 번의 시점 이동
const LOOK_PX = 200;    // 가운데에서 이 안에 있는 카드를 보고 있는 것으로 판정
const STORE_KEY = 'rayhud.space';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;
const DIRS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

// 방향(도)을 화면 위치(px, 가운데 기준)로. 뒤쪽이면 null
function project(dir, eye) {
  const [dy, p, e] = [wrap(dir.yaw - eye.yaw) * RAD, dir.pitch * RAD, eye.pitch * RAD];
  const [a, b, c] = [Math.cos(p) * Math.sin(dy), Math.cos(p) * Math.cos(dy), Math.sin(p)];
  const front = b * Math.cos(e) + c * Math.sin(e);
  if (front < 0.1) return null;
  return { x: (FOCAL * a) / front, y: (-FOCAL * (c * Math.cos(e) - b * Math.sin(e))) / front };
}

// 화면 위치를 방향으로. project의 반대
function unproject(at, eye) {
  const e = eye.pitch * RAD;
  const [a, up] = [at.x / FOCAL, -at.y / FOCAL];
  const b = Math.cos(e) - up * Math.sin(e);
  const c = Math.sin(e) + up * Math.cos(e);
  return { yaw: wrap(eye.yaw + Math.atan2(a, b) / RAD), pitch: Math.atan2(c, Math.hypot(a, b)) / RAD };
}

function loadPlaces() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {}; // 저장소를 못 쓰면 처음 배치
  }
}

export default {
  id: 'space',
  title: '공간 카드',
  mount(root, ctx) {
    root.tabIndex = -1; // 보고 있는 카드가 없을 때 초점을 두는 곳
    const dateEl = el('span', { id: 'date', className: 'card-big' });
    const weekdayEl = el('span', { id: 'weekday' });
    const clockEl = el('span', { id: 'clock', className: 'card-big' });

    const card = (id, yaw, pitch, title, ...body) => {
      const node = el('button', { className: 'card', type: 'button', dataset: { card: id }, on: { click: () => tap(c) } },
        el('span', { className: 'card-title', text: title }), ...body);
      const c = { id, node, home: { yaw, pitch }, yaw, pitch };
      return c;
    };
    const cards = [
      card('guide', 0, 0, '공간 카드', el('span', { text: '집은 채 끌거나 고개를 돌려 옮기기' })),
      card('date', -12, 0, '날짜', dateEl, weekdayEl),
      card('clock', 12, 0, '시계', clockEl),
      card('upper', 0, 11, '위쪽 카드', el('span', { text: '자주 안 보는 정보 자리' })),
    ];
    const places = loadPlaces();
    for (const c of cards) {
      const [yaw, pitch] = Array.isArray(places[c.id]) ? places[c.id] : [];
      if (Number.isFinite(yaw) && Number.isFinite(pitch)) Object.assign(c, { yaw: wrap(yaw), pitch: clamp(pitch, -80, 80) });
    }

    const more = { left: '◀', right: '▶', up: '▲', down: '▼' };
    for (const side in more) more[side] = el('span', { id: `more-${side}`, className: 'more', text: more[side] });

    const tipEl = el('p', { id: 'space-tip', role: 'status' });
    let look = { yaw: 0, pitch: 0 }; // 센서가 없을 때 방향키로 옮긴 시점
    let anchor = null;  // 카드 배치의 기준 방향. 다른 화면에서 정면을 다시 맞춰도 유지
    let eye = { yaw: 0, pitch: 0 };
    let held = null;    // { card, x, y, from, drag }
    let press = null;   // { id, card, x, y, at, eye, moved, fresh }
    let viewed = null;  // 고개로 보고 있는 카드
    let muteClickUntil = 0;
    let note = '';

    const centerBtn = el('button', {
      id: 'space-center', type: 'button', text: '정면 맞추기',
      on: { click: () => { look = { yaw: 0, pitch: 0 }; anchor = null; startHead(); } },
    });
    const resetBtn = el('button', {
      id: 'space-reset', type: 'button', text: '처음 배치',
      on: {
        click: () => {
          for (const c of cards) Object.assign(c, c.home);
          save();
          note = '처음 배치로 되돌림';
        },
      },
    });
    const calibBtn = el('button', { id: 'space-calib', type: 'button', text: '센서 맞추기', on: { click: () => ctx.open('calib') } });
    const tools = [centerBtn, resetBtn, calibBtn];

    root.append(...cards.map((c) => c.node), ...Object.values(more), tipEl, el('div', { className: 'space-tools' }, ...tools));

    function save() {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(cards.map((c) => [c.id, [c.yaw, c.pitch]]))));
      } catch { /* 이번 실행에만 적용 */ }
    }

    function updateEye() {
      if (head.state !== 'on') return void (eye = { ...look });
      // 축·부호·센서가 바뀌면 절대 방향 기준도 바뀌므로 기준을 다시 잡음
      if (anchor && anchor.frame !== head.frameId) anchor = null;
      anchor ??= { yaw: head.zeroYaw, pitch: head.zeroPitch, frame: head.frameId };
      // 공간 고정은 필터 지연이 있으면 카드가 고개를 따라왔다 돌아가므로 필터 없는 값 사용
      eye = { yaw: wrap(head.fastYaw + head.zeroYaw - anchor.yaw), pitch: head.fastPitch + head.zeroPitch - anchor.pitch };
    }

    function grab(c, drag) {
      updateEye();
      const at = project(c, eye) ?? { x: 0, y: 0 };
      held = { card: c, x: clamp(at.x, -EDGE, EDGE), y: clamp(at.y, -EDGE, EDGE), from: { yaw: c.yaw, pitch: c.pitch }, drag };
      c.node.focus({ preventScroll: true });
    }

    function place() {
      const { card: c } = held;
      held = null;
      viewed = c;
      const side = (v, plus, minus) => `${v < 0 ? minus : plus} ${Math.abs(Math.round(v))}°`;
      note = `${side(c.yaw, '오른쪽', '왼쪽')} · ${side(c.pitch, '위', '아래')}에 고정`;
      save();
    }

    function tap(c) {
      if (held) place();
      else grab(c, false);
    }

    function nudge([dx, dy]) {
      if (head.state === 'on') {
        held.x = clamp(held.x + dx * STEP_PX, -EDGE, EDGE);
        held.y = clamp(held.y - dy * STEP_PX, -EDGE, EDGE);
      } else {
        look = { yaw: wrap(look.yaw + dx * STEP_DEG), pitch: clamp(look.pitch + dy * STEP_DEG, -80, 80) };
      }
    }

    const inView = (c) => {
      const at = project(c, eye);
      return at && Math.abs(at.x) < 300 && Math.abs(at.y) < 300 ? at : null;
    };
    const nearest = (limit) => {
      let best = null;
      let bestFar = limit;
      for (const c of cards) {
        const at = project(c, eye);
        const far = at ? Math.hypot(at.x, at.y) : Infinity;
        if (far < bestFar) [best, bestFar] = [c, far];
      }
      return best;
    };
    const focused = () => cards.find((c) => c.node === document.activeElement);

    function moveFocus(key) {
      const tool = tools.indexOf(document.activeElement);
      if (tool >= 0) {
        if (key === 'ArrowUp') (nearest(Infinity)?.node ?? root).focus({ preventScroll: true });
        else if (key !== 'ArrowDown') tools[key === 'ArrowLeft' ? 0 : 1].focus();
        return;
      }
      const [dx, dy] = DIRS[key];
      const cur = focused();
      const base = cur ?? eye;
      let best = null;
      let bestFar = Infinity;
      for (const c of cards) {
        if (c === cur || (head.state === 'on' && !inView(c))) continue;
        const [x, y] = [wrap(c.yaw - base.yaw), c.pitch - base.pitch];
        const along = x * dx + y * dy;
        const across = Math.abs(x * dy) + Math.abs(y * dx);
        if (along < 1 || across > along * 1.5) continue;
        if (along + across < bestFar) [best, bestFar] = [c, along + across];
      }
      if (best) {
        best.node.focus({ preventScroll: true });
        if (head.state !== 'on') look = { yaw: best.yaw, pitch: best.pitch };
      } else if (key === 'ArrowDown') centerBtn.focus();
    }

    root.addEventListener('pointerdown', (e) => {
      if (press || e.target.closest('.space-tools')) return;
      const c = held?.card ?? cards.find((k) => k.node.contains(e.target)) ?? focused() ?? nearest(LOOK_PX);
      if (c) press = { id: e.pointerId, card: c, x: e.clientX, y: e.clientY, at: performance.now(), eye: { ...eye }, moved: false, fresh: !held };
    });
    root.addEventListener('pointermove', (e) => {
      if (e.pointerId !== press?.id) return;
      const [dx, dy] = [e.clientX - press.x, e.clientY - press.y];
      if (!press.moved && Math.hypot(dx, dy) < MOVE_PX) return;
      press.moved = true;
      startDrag();
      held.x = clamp(held.x + dx * DRAG_GAIN, -EDGE, EDGE);
      held.y = clamp(held.y + dy * DRAG_GAIN, -EDGE, EDGE);
      press.x = e.clientX;
      press.y = e.clientY;
    });
    function startDrag() {
      if (held?.drag) return;
      if (!held) grab(press.card, true);
      held.drag = true;
      try { root.setPointerCapture(press.id); } catch { /* 이미 끝난 포인터 */ }
    }
    function endPress(e) {
      if (e.pointerId !== press?.id) return;
      const p = press;
      press = null;
      if (!held?.drag) return; // 짧은 집기는 click이 처리
      muteClickUntil = performance.now() + 80;
      const turned = Math.hypot(wrap(eye.yaw - p.eye.yaw), eye.pitch - p.eye.pitch);
      if (p.fresh && !p.moved && turned < STILL_DEG && performance.now() - p.at < TAP_MS) held.drag = false; // 계속 들고 있기
      else place();
    }
    root.addEventListener('pointerup', endPress);
    root.addEventListener('pointercancel', endPress);
    root.addEventListener('click', (e) => {
      if (performance.now() > muteClickUntil) return;
      e.stopPropagation();
      e.preventDefault();
    }, true);

    return {
      enter() {
        note = '';
        viewed = null;
        if (head.state === 'on' && !anchor) recenter();
        updateEye();
        (nearest(LOOK_PX)?.node ?? root).focus({ preventScroll: true });
      },
      leave() {
        if (held) Object.assign(held.card, held.from); // 들고 나가면 원래 자리로
        held = null;
        press = null;
      },
      key(key) {
        if (!DIRS[key]) return false;
        if (held) nudge(DIRS[key]);
        else moveFocus(key);
        return true;
      },
      frame(now) {
        const time = new Date();
        clockEl.textContent = time.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
        dateEl.textContent = time.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
        weekdayEl.textContent = time.toLocaleDateString('ko-KR', { weekday: 'long' });

        updateEye();
        if (press && !held?.drag && now - press.at > HOLD_MS) startDrag();
        if (held) Object.assign(held.card, unproject(held, eye));
        else if (head.state === 'on' && !press) {
          const next = nearest(LOOK_PX);
          // 바뀔 때만 초점을 옮겨, 밴드로 고른 버튼이 유지됨
          if (next !== viewed) {
            viewed = next;
            (next?.node ?? root).focus({ preventScroll: true });
          }
        }

        const out = { left: false, right: false, up: false, down: false };
        for (const c of cards) {
          const at = project(c, eye);
          c.node.classList.toggle('held', held?.card === c);
          c.node.style.transform = at ? `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)` : 'translate(-9999px, 0)';
          const [x, y] = at ? [at.x, at.y] : [wrap(c.yaw - eye.yaw) * 43, 0];
          if (x < -300) out.left = true;
          else if (x > 300) out.right = true;
          else if (y < -300) out.up = true;
          else if (y > 300) out.down = true;
        }
        for (const side in out) more[side].hidden = !out[side];
        tipEl.textContent = held
          ? (held.drag ? '손을 떼면 고정' : '고개로 옮기고, 다시 집으면 고정')
          : note || (head.state === 'on' ? '카드를 보고 집기' : '정면 맞추기를 누르면 고개로 둘러보기');
      },
    };
  },
};
