// 공간 카드: 카드를 집어 끌거나 고개로 옮겨 주변에 고정(3DoF)

import { head, startHead } from '../head.js?v=12-24-1146';
import { el, setText } from './dom.js?v=12-24-1146';
import { DIRS, wrap, clamp, project, unproject, createView } from './world.js?v=12-24-1146';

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
// toLocale…String은 부를 때마다 형식을 새로 만들어 느림
const TIME = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
const DATE = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' });
const WEEKDAY = new Intl.DateTimeFormat('ko-KR', { weekday: 'long' });

function loadPlaces() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {}; // 저장소를 못 쓰면 처음 배치
  }
}

export default {
  head: true,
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
      card('guide', 0, 0, '공간 카드', el('span', { text: '집어 들고 고개로 옮긴 뒤 다시 집기' })),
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
    const view = createView(); // 카드 배치의 기준 방향
    let eye = { yaw: 0, pitch: 0 };
    let held = null;    // { card, x, y, from, drag }
    let press = null;   // { id, card, x, y, at, eye, moved, fresh }
    let viewed = null;  // 고개로 보고 있는 카드
    let muteClickUntil = 0;
    let note = '';

    const centerBtn = el('button', {
      id: 'space-center', type: 'button', text: '정면 맞추기',
      on: { click: () => {
        cancelHold();
        look = { yaw: 0, pitch: 0 };
        view.reset();
        if (head.state !== 'on' && head.state !== 'wait') startHead();
        updateEye();
        note = '걸어서 옮기면 정면 다시 맞추기';
      } },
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
      const frame = view.frame;
      view.update(look);
      eye = view.eye;
      if (frame !== view.frame && (held || press)) {
        cancelHold();
        note = '센서 기준이 바뀜 · 카드를 다시 집기';
      }
    }

    function cancelHold() {
      if (held) Object.assign(held.card, held.from);
      held = null;
      press = null;
    }

    function grab(c, drag) {
      if (!drag) updateEye();
      const at = project(c, eye) ?? { x: 0, y: 0 };
      held = { card: c, x: clamp(at.x, -EDGE, EDGE), y: clamp(at.y, -EDGE, EDGE), from: { yaw: c.yaw, pitch: c.pitch }, drag };
      c.node.focus({ preventScroll: true });
    }

    function place() {
      // 마지막 밀기와 집기가 같은 프레임에 들어와도 현재 위치를 저장
      updateEye();
      if (!held) return;
      const { card: c } = held;
      Object.assign(c, unproject(held, eye));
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
        else if (key !== 'ArrowDown') tools[clamp(tool + (key === 'ArrowLeft' ? -1 : 1), 0, tools.length - 1)].focus();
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
      updateEye();
      if (!press) return;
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
        updateEye();
        (nearest(LOOK_PX)?.node ?? root).focus({ preventScroll: true });
      },
      leave: cancelHold,
      key(key) {
        if (!DIRS[key]) return false;
        if (held) nudge(DIRS[key]);
        else moveFocus(key);
        return true;
      },
      frame(now) {
        const time = new Date();
        setText(clockEl, TIME.format(time));
        setText(dateEl, DATE.format(time));
        setText(weekdayEl, WEEKDAY.format(time));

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
        setText(tipEl, held
          ? (held.drag ? '손을 떼면 고정' : '고개로 옮기고, 다시 집으면 고정')
          : note || (head.state === 'on' ? '카드를 보고 집기' : '정면 맞추기를 누르면 고개로 둘러보기'));
        return press && !held?.drag ? 0 : 60000 - (Date.now() % 60000); // 오래 집는지 보는 중이거나 다음 분까지
      },
    };
  },
};
