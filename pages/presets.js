// 월드 프리셋: 데스크·외출·발표 3종 3DoF 공간을 전환하고 고개+집기로 조작·재배치

import { head, startHead, recenter } from '../head.js?v=12-23-1650';
import { el } from './dom.js?v=12-23-1650';
import { DIRS, clamp, wrap, project, unproject, createView } from './world.js?v=12-23-1650';

const STORE_KEY = 'rayhud.presets';
const ACTIVE_PX = 240; // 화면 가운데에서 이 안에 들어온 가장 가까운 카드를 활성 창으로 판정
const LOOK_YAW = 11;   // PC 방향키 한 번의 좌우 시점 이동(도). 2번이면 ±22도 카드 중앙
const LOOK_PITCH = 10; // PC 방향키 한 번의 상하 시점 이동(도). 2번이면 +20도 카드 중앙
const DESK_SEC = 25 * 60;
const STAGE_SEC = 5 * 60;

const DESK_CHECKS = ['집중 목표 정하기', '알림 잠시 끄기', '핵심 작업 1건', '정리 메모 남기기'];
const DESK_MEMOS = ['지금 한 가지에만 집중', '완벽보다 끝내기 먼저', '25분 집중 뒤 5분 휴식', '딴생각은 메모만 남기기'];
const WALK_CHECKS = ['열쇠 챙기기', '지갑 확인', '휴대폰 확인', '배터리 잔량 확인'];
const STAGE_CUES = [
  '도입: 오늘 문제와 목표를 한 문장으로 공유',
  '핵심: 시연 흐름 3단계와 기대 효과 설명',
  '검증: 실기 확인 결과와 제약 사항 정리',
  '마무리: 다음 일정 안내 후 질의응답 시작',
];
const STAGE_KEYS = ['• 핵심 문제 1줄 요약', '• 실기 동작과 체감', '• 다음 단계와 질문'];

const DEFAULT_SLOTS = {
  front: [0, 0],
  left: [-22, 0],
  right: [22, 0],
  top: [0, 20],
};

const WORLDS = [
  { id: 'desk', name: '데스크', tag: '집중' },
  { id: 'walk', name: '외출', tag: '이동' },
  { id: 'stage', name: '발표', tag: '발표' },
];

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function fmtStopwatch(ms) {
  const tenths = Math.floor(Math.max(0, ms) / 100);
  const t = tenths % 10;
  const totalSec = Math.floor(tenths / 10);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${t}`;
}

function relHeading(yaw) {
  const a = wrap(yaw);
  const abs = Math.round(Math.abs(a));
  if (abs < 8) return `정면 ${abs}°`;
  if (abs > 165) return `뒤쪽 ${abs}°`;
  return `${a > 0 ? '오른쪽' : '왼쪽'} ${abs}°`;
}

function loadStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function readBoolList(src, len) {
  return Array.from({ length: len }, (_, i) => Boolean(Array.isArray(src) && src[i]));
}

function toggleNextCheck(list) {
  const next = list.findIndex((v) => !v);
  if (next >= 0) {
    list[next] = true;
    return `완료 (${list.filter(Boolean).length}/${list.length})`;
  }
  for (let i = 0; i < list.length; i++) list[i] = false;
  return '체크리스트 전체 초기화';
}

export default {
  id: 'presets',
  title: '월드 프리셋',
  className: 'presets-page',
  mount(root) {
    const saved = loadStore();
    let worldId = WORLDS.some((w) => w.id === saved.world) ? saved.world : 'desk';

    // 월드별 커스텀 배치 복원
    const places = {};
    for (const w of WORLDS) {
      places[w.id] = {};
      const src = saved.places?.[w.id];
      for (const [slotId, def] of Object.entries(DEFAULT_SLOTS)) {
        const pair = src?.[slotId];
        if (Array.isArray(pair) && Number.isFinite(pair[0]) && Number.isFinite(pair[1])) {
          places[w.id][slotId] = [wrap(pair[0]), clamp(pair[1], -80, 80)];
        } else {
          places[w.id][slotId] = [...def];
        }
      }
    }

    // 내장 위젯 상태 (외부 요청 없음)
    const state = {
      deskTimer: { remMs: DESK_SEC * 1000, running: false, lastAt: 0 },
      deskChecks: readBoolList(saved.checks?.desk, DESK_CHECKS.length),
      memoIdx: Number.isInteger(saved.memoIdx) && saved.memoIdx >= 0 ? saved.memoIdx % DESK_MEMOS.length : 0,
      walkWatch: { ms: 0, running: false, lastAt: 0 },
      walkCount: Number.isInteger(saved.walkCount) && saved.walkCount >= 0 ? saved.walkCount : 0,
      walkChecks: readBoolList(saved.checks?.walk, WALK_CHECKS.length),
      cueIdx: Number.isInteger(saved.cueIdx) && saved.cueIdx >= 0 ? saved.cueIdx % STAGE_CUES.length : 0,
      stageTimer: { remMs: STAGE_SEC * 1000, running: false, lastAt: 0 },
    };

    function save() {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify({
          world: worldId,
          places,
          checks: { desk: state.deskChecks, walk: state.walkChecks },
          memoIdx: state.memoIdx,
          walkCount: state.walkCount,
          cueIdx: state.cueIdx,
        }));
      } catch { /* 저장소를 못 쓰면 이번 실행에만 적용 */ }
    }

    const view = createView();
    let look = { yaw: 0, pitch: 0 };
    let eye = { yaw: 0, pitch: 0 };
    let activeSlot = 'front';
    let lastActiveSlot = 'front';
    let note = '';
    let noteUntil = 0;

    const headWorldEl = el('span', { id: 'presets-world-tag', className: 'presets-world-tag' });
    const headActiveEl = el('span', { id: 'presets-active-tag', className: 'dof-badge' });
    const stageEl = el('div', { id: 'presets-stage', className: 'presets-stage' });
    const more = {
      left: el('span', { id: 'presets-more-left', className: 'more presets-more', text: '◀' }),
      right: el('span', { id: 'presets-more-right', className: 'more presets-more', text: '▶' }),
      up: el('span', { id: 'presets-more-up', className: 'more presets-more', text: '▲' }),
      down: el('span', { id: 'presets-more-down', className: 'more presets-more', text: '▼' }),
    };
    const noteEl = el('p', { id: 'presets-note', className: 'presets-note', role: 'status' });

    function say(text) {
      note = text;
      noteUntil = performance.now() + 3500;
    }

    function toggleCountdown(timer, totalSec, label) {
      const now = performance.now();
      if (timer.remMs <= 0) {
        timer.remMs = totalSec * 1000;
        timer.running = true;
        timer.lastAt = now;
        say(`${label} 다시 시작`);
        return;
      }
      timer.running = !timer.running;
      timer.lastAt = now;
      say(timer.running ? `${label} 시작` : `${label} 일시정지`);
    }

    // 월드별 4슬롯 정의 (정면, 좌, 우, 상)
    function slotDefs(wId) {
      if (wId === 'desk') {
        return [
          {
            slot: 'front',
            title: '시계 · 날짜',
            big: true,
            render(now) {
              const d = new Date();
              return {
                main: d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
                sub: d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }),
              };
            },
          },
          {
            slot: 'left',
            title: '집중 타이머',
            big: true,
            actionLabel: () => (state.deskTimer.remMs <= 0 ? '다시 시작' : state.deskTimer.running ? '일시정지' : '타이머 시작'),
            action: () => toggleCountdown(state.deskTimer, DESK_SEC, '집중 타이머'),
            render() {
              const done = state.deskTimer.remMs <= 0;
              return {
                main: done ? '완료!' : fmtClock(state.deskTimer.remMs / 1000),
                sub: done ? '집기로 25:00 다시 시작' : state.deskTimer.running ? '집중 진행 중' : '집기로 시작 · 일시정지',
              };
            },
          },
          {
            slot: 'right',
            title: '체크리스트',
            actionLabel: () => '항목 체크',
            action: () => {
              const msg = toggleNextCheck(state.deskChecks);
              save();
              say(`체크리스트 ${msg}`);
            },
            render() {
              const lines = DESK_CHECKS.map((t, i) => `${state.deskChecks[i] ? '☑' : '☐'} ${t}`);
              return { main: lines.join('\n'), sub: `${state.deskChecks.filter(Boolean).length}/${DESK_CHECKS.length} 완료` };
            },
          },
          {
            slot: 'top',
            title: '집중 메모',
            actionLabel: () => '다음 메모',
            action: () => {
              state.memoIdx = (state.memoIdx + 1) % DESK_MEMOS.length;
              save();
              say(`메모 변경 (${state.memoIdx + 1}/${DESK_MEMOS.length})`);
            },
            render() {
              return {
                main: DESK_MEMOS[state.memoIdx],
                sub: `${state.memoIdx + 1} / ${DESK_MEMOS.length} · 집기로 전환`,
              };
            },
          },
        ];
      }

      if (wId === 'walk') {
        return [
          {
            slot: 'front',
            title: '시계 · 상대 방위',
            big: true,
            render() {
              const d = new Date();
              return {
                main: d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false }),
                sub: `머리 기준 ${relHeading(eye.yaw)}`,
              };
            },
          },
          {
            slot: 'left',
            title: '스톱워치',
            big: true,
            actionLabel: () => {
              if (state.walkWatch.running) return '일시정지';
              return state.walkWatch.ms > 0 ? '재설정' : '시작';
            },
            action: () => {
              const now = performance.now();
              if (state.walkWatch.running) {
                state.walkWatch.running = false;
                say('스톱워치 일시정지');
              } else if (state.walkWatch.ms > 0) {
                state.walkWatch.ms = 0;
                say('스톱워치 00:00.0 재설정');
              } else {
                state.walkWatch.running = true;
                state.walkWatch.lastAt = now;
                say('스톱워치 시작');
              }
            },
            render() {
              const status = state.walkWatch.running
                ? '기록 중 · 집으면 정지'
                : state.walkWatch.ms > 0 ? '정지됨 · 집으면 재설정' : '집기로 시작';
              return { main: fmtStopwatch(state.walkWatch.ms), sub: status };
            },
          },
          {
            slot: 'right',
            title: '이동 활동',
            big: true,
            actionLabel: () => '카운트 +1',
            action: () => {
              state.walkCount++;
              save();
              say(`이동 활동 ${state.walkCount}회`);
            },
            render() {
              return {
                main: `${state.walkCount}회`,
                sub: `경과 ${fmtStopwatch(state.walkWatch.ms)} · 집기로 +1`,
              };
            },
          },
          {
            slot: 'top',
            title: '외출 체크',
            actionLabel: () => '항목 체크',
            action: () => {
              const msg = toggleNextCheck(state.walkChecks);
              save();
              say(`외출 체크 ${msg}`);
            },
            render() {
              const lines = WALK_CHECKS.map((t, i) => `${state.walkChecks[i] ? '☑' : '☐'} ${t}`);
              return { main: lines.join('\n'), sub: `${state.walkChecks.filter(Boolean).length}/${WALK_CHECKS.length} 확인` };
            },
          },
        ];
      }

      // stage (발표)
      return [
        {
          slot: 'front',
          title: '발표 큐카드',
          actionLabel: () => '다음 장',
          action: () => {
            state.cueIdx = (state.cueIdx + 1) % STAGE_CUES.length;
            save();
            say(`큐카드 ${state.cueIdx + 1}/${STAGE_CUES.length}`);
          },
          render() {
            return {
              main: STAGE_CUES[state.cueIdx],
              sub: `${state.cueIdx + 1} / ${STAGE_CUES.length} · 집기로 다음 장`,
            };
          },
        },
        {
          slot: 'left',
          title: '발표 타이머',
          big: true,
          actionLabel: () => (state.stageTimer.remMs <= 0 ? '다시 시작' : state.stageTimer.running ? '일시정지' : '타이머 시작'),
          action: () => toggleCountdown(state.stageTimer, STAGE_SEC, '발표 타이머'),
          render() {
            const done = state.stageTimer.remMs <= 0;
            return {
              main: done ? '시간 종료' : fmtClock(state.stageTimer.remMs / 1000),
              sub: done ? '집기로 05:00 다시 시작' : state.stageTimer.running ? '발표 진행 중' : '집기로 시작 · 일시정지',
            };
          },
        },
        {
          slot: 'right',
          title: '핵심 키워드',
          render() {
            return { main: STAGE_KEYS.join('\n'), sub: '발표 중 빠른 참고' };
          },
        },
        {
          slot: 'top',
          title: '진행 안내',
          render() {
            const status = state.stageTimer.remMs <= 0 ? '종료' : state.stageTimer.running ? '진행 중' : '대기';
            return {
              main: `큐카드 ${state.cueIdx + 1} / ${STAGE_CUES.length}\n남은 ${fmtClock(state.stageTimer.remMs / 1000)}`,
              sub: `타이머 ${status}`,
            };
          },
        },
      ];
    }

    let cardItems = [];

    function buildWorldCards() {
      stageEl.textContent = '';
      const defs = slotDefs(worldId);
      cardItems = defs.map((def) => {
        const titleEl = el('span', { className: 'card-title', text: def.title });
        const mainEl = el('span', { className: def.big ? 'preset-main preset-big' : 'preset-main' });
        const subEl = el('span', { className: 'preset-sub' });
        const node = el('button', {
          className: 'card preset-card',
          type: 'button',
          tabindex: '-1',
          dataset: { slot: def.slot },
          on: {
            click: () => {
              if (def.action) def.action();
              else say(`${def.title}: 동작 없음`);
            },
          },
        }, titleEl, mainEl, subEl);
        stageEl.append(node);
        return { def, node, mainEl, subEl };
      });
      activeSlot = 'front';
      lastActiveSlot = 'front';
    }

    function currentWorld() {
      return WORLDS.find((w) => w.id === worldId) || WORLDS[0];
    }

    function activeItem() {
      return cardItems.find((c) => c.def.slot === activeSlot) || null;
    }

    function placeHere() {
      view.update(look);
      eye = view.eye;
      const targetSlot = activeSlot || lastActiveSlot || 'front';
      const target = cardItems.find((c) => c.def.slot === targetSlot);
      if (!target) return;
      const dir = unproject({ x: 0, y: 0 }, eye);
      const yaw = wrap(dir.yaw);
      const pitch = clamp(dir.pitch, -80, 80);
      places[worldId][targetSlot] = [yaw, pitch];
      save();
      const side = (v, plus, minus) => `${v < 0 ? minus : plus} ${Math.abs(Math.round(v))}°`;
      say(`${target.def.title} 여기 둠 (${side(yaw, '오른쪽', '왼쪽')} · ${side(pitch, '위', '아래')})`);
    }

    function cycleWorld() {
      const idx = WORLDS.findIndex((w) => w.id === worldId);
      worldId = WORLDS[(idx + 1) % WORLDS.length].id;
      look = { yaw: 0, pitch: 0 };
      save();
      buildWorldCards();
      const w = currentWorld();
      say(`월드 전환: ${w.name} (${w.tag})`);
    }

    function runActiveAction() {
      const item = activeItem();
      if (!item || !item.def.action) {
        say(item ? `${item.def.title}: 동작 없음` : '시선 중앙에 활성 창 없음');
        return;
      }
      item.def.action();
    }

    function recenterView() {
      look = { yaw: 0, pitch: 0 };
      view.reset();
      recenter();
      if (head.state !== 'on' && head.state !== 'wait') startHead();
      say('정면 기준 다시 맞춤');
    }

    function resetLayout() {
      for (const [slotId, def] of Object.entries(DEFAULT_SLOTS)) {
        places[worldId][slotId] = [...def];
      }
      save();
      say(`${currentWorld().name} 배치 초기화`);
    }

    const worldBtn = el('button', { id: 'presets-world', type: 'button', on: { click: cycleWorld } });
    const actionBtn = el('button', { id: 'presets-action', type: 'button', on: { click: runActiveAction } });
    const placeBtn = el('button', { id: 'presets-place', type: 'button', text: '여기 두기', on: { click: placeHere } });
    const centerBtn = el('button', { id: 'presets-center', type: 'button', text: '정면 맞추기', on: { click: recenterView } });
    const resetBtn = el('button', { id: 'presets-reset', type: 'button', text: '배치 초기화', on: { click: resetLayout } });

    root.append(
      el('header', { className: 'presets-head' }, headWorldEl, headActiveEl),
      stageEl,
      ...Object.values(more),
      noteEl,
      el('div', { className: 'presets-dock' },
        el('div', { className: 'presets-row presets-row-main' }, worldBtn, actionBtn),
        el('div', { className: 'presets-row presets-row-sub' }, placeBtn, centerBtn, resetBtn),
      ),
    );

    buildWorldCards();

    function tickTimers(now) {
      for (const t of [state.deskTimer, state.stageTimer]) {
        if (!t.running) continue;
        const dt = Math.min(Math.max(0, now - t.lastAt), 1000);
        t.lastAt = now;
        t.remMs = Math.max(0, t.remMs - dt);
        if (t.remMs === 0) t.running = false;
      }
      if (state.walkWatch.running) {
        const dt = Math.min(Math.max(0, now - state.walkWatch.lastAt), 1000);
        state.walkWatch.lastAt = now;
        state.walkWatch.ms += dt;
      }
    }

    return {
      enter() {
        note = '';
        if (head.state === 'on' && !view.anchored()) recenter();
        worldBtn.focus({ preventScroll: true });
      },
      leave() {
        // 나가도 타이머 기준 시각이 크게 튀지 않도록 일시정지 없이 lastAt만 보정 유지
      },
      key(key) {
        if (!DIRS[key]) return false;
        // 실기에서 고개 센서가 켜져 있으면 엄지 밀기(방향키)를 하단 버튼 포커스 이동에 그대로 넘김
        if (head.state === 'on') return false;
        const [dx, dy] = DIRS[key];
        look = {
          yaw: wrap(look.yaw + dx * LOOK_YAW),
          pitch: clamp(look.pitch + dy * LOOK_PITCH, -60, 60),
        };
        return true;
      },
      frame(now) {
        tickTimers(now);
        view.update(look);
        eye = view.eye;

        const out = { left: false, right: false, up: false, down: false };
        let bestSlot = null;
        let bestFar = ACTIVE_PX;

        for (const item of cardItems) {
          const [yaw, pitch] = places[worldId][item.def.slot];
          const at = project({ yaw, pitch }, eye);
          const content = item.def.render(now);
          item.mainEl.textContent = content.main;
          item.subEl.textContent = content.sub;

          if (at) {
            item.node.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
            const far = Math.hypot(at.x, at.y);
            if (Math.abs(at.x) < 280 && Math.abs(at.y) < 230 && far < bestFar) {
              bestFar = far;
              bestSlot = item.def.slot;
            }
          } else {
            item.node.style.transform = 'translate(-9999px, 0)';
          }

          const [x, y] = at ? [at.x, at.y] : [wrap(yaw - eye.yaw) * 43, 0];
          if (x < -280) out.left = true;
          else if (x > 280) out.right = true;
          if (y < -210) out.up = true;
          else if (y > 210) out.down = true;
        }

        activeSlot = bestSlot;
        if (bestSlot) lastActiveSlot = bestSlot;
        for (const item of cardItems) {
          item.node.classList.toggle('is-active', item.def.slot === activeSlot);
        }
        for (const side in out) more[side].hidden = !out[side];

        const w = currentWorld();
        headWorldEl.textContent = w.name === w.tag ? w.name : `${w.name} · ${w.tag}`;
        worldBtn.textContent = `월드: ${w.name}`;

        const act = activeItem();
        if (act) {
          headActiveEl.textContent = `활성: ${act.def.title}`;
          if (act.def.action) {
            actionBtn.disabled = false;
            actionBtn.textContent = act.def.actionLabel();
          } else {
            actionBtn.disabled = true;
            actionBtn.textContent = '동작 없음';
          }
        } else {
          const fallback = cardItems.find((c) => c.def.slot === lastActiveSlot);
          headActiveEl.textContent = fallback ? `대상: ${fallback.def.title}` : '시야 밖';
          actionBtn.disabled = true;
          actionBtn.textContent = '창을 바라보기';
        }

        if (now < noteUntil && note) {
          noteEl.textContent = note;
        } else {
          noteEl.textContent = head.state === 'on'
            ? '고개로 창 선택 · 집기로 실행 · 여기 두기로 배치'
            : '방향키로 시선 이동 · Tab/Enter로 버튼 실행';
        }
      },
    };
  },
};
