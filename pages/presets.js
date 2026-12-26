// 월드 프리셋: 데스크·외출·발표 3종 3DoF 공간, 손목 비틀기 전환 및 8종 슬롯 위젯 자유 교체

import { head, startHead, HEAD_TEXT } from '../head.js?v=12-26-1651';
import { wrist, useWrist, recenterWrist, WRIST_TEXT } from '../wrist.js?v=12-26-1651';
import { el, setText } from './dom.js?v=12-26-1651';
import { DIRS, clamp, wrap, project, unproject, createView } from './world.js?v=12-26-1651';

const STORE_KEY = 'rayhud.presets';
const TIMER_KEY = 'rayhud.timers';
const ACTIVE_PX = 240;         // 화면 가운데에서 이 안에 들어온 가장 가까운 카드를 활성 창으로 판정
const LOOK_YAW = 11;           // 센서가 없을 때 밀기 한 번의 좌우 시점 이동(도)
const LOOK_PITCH = 10;         // 센서가 없을 때 밀기 한 번의 상하 시점 이동(도)
const TWIST_TRIG_DEG = 38;     // 손목 비틀기 월드 전환 임계각(도). +다음, -이전
const TWIST_NEUTRAL_DEG = 15;  // 전환 후 중립 복귀 판정 각도(도)
const TWIST_COOLDOWN_MS = 900; // 전환 직후 튐 방지 쿨다운(ms)
const FLASH_MS = 650;          // 월드 전환 시각 강조 시간(ms)

const DESK_CHECKS = ['집중 목표 정하기', '알림 잠시 끄기', '핵심 작업 1건', '정리 메모 남기기'];
const WALK_CHECKS = ['열쇠 챙기기', '지갑 확인', '휴대폰 확인', '배터리 잔량 확인'];
const STAGE_CHECKS = ['발표 자료 열기', '타이머 기준 확인', '핵심 메시지 점검', '질의응답 준비'];
const MEMO_LINES = [
  '지금 한 가지에만 집중',
  '완벽보다 끝내기 먼저',
  '25분 집중 뒤 5분 휴식',
  '핵심 문제 1줄로 정리',
];
const STAGE_CUES = [
  '도입: 오늘 문제와 목표를 한 문장으로 공유',
  '핵심: 시연 흐름 3단계와 기대 효과 설명',
  '검증: 실기 확인 결과와 제약 사항 정리',
  '마무리: 다음 일정 안내 후 질의응답 시작',
];

const SLOT_IDS = ['front', 'left', 'right', 'top'];
const DEFAULT_SLOTS = {
  front: [0, 0],
  left: [-22, 0],
  right: [22, 0],
  top: [0, 20],
};

const WORLDS = [
  { id: 'desk', name: '데스크', tag: '집중', timerSec: 25 * 60, checks: DESK_CHECKS },
  { id: 'walk', name: '외출', tag: '이동', timerSec: 10 * 60, checks: WALK_CHECKS },
  { id: 'stage', name: '발표', tag: '무대', timerSec: 5 * 60, checks: STAGE_CHECKS },
];

// 재사용 가능한 8종 위젯 카탈로그
const WIDGET_ORDER = ['clock', 'timer', 'stopwatch', 'checklist', 'memo', 'compass', 'counter', 'cue'];
const WIDGET_SET = new Set(WIDGET_ORDER);

const DEFAULT_WIDGETS = {
  desk: { front: 'clock', left: 'timer', right: 'checklist', top: 'memo' },
  walk: { front: 'compass', left: 'stopwatch', right: 'counter', top: 'checklist' },
  stage: { front: 'cue', left: 'timer', right: 'memo', top: 'checklist' },
};

// toLocale…String은 부를 때마다 형식을 새로 만들어 느림
const CLOCK = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const TIME = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
const DATE = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });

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

// 타이머는 새 버전으로 다시 불러와도 이어지게 이번 실행 동안만 보관. 앱을 닫으면 사라짐
function loadTimers() {
  try {
    return JSON.parse(sessionStorage.getItem(TIMER_KEY)) ?? {};
  } catch {
    return {};
  }
}

const readNumber = (value, max) => (Number.isFinite(value) ? clamp(value, 0, max) : null);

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
  return '전체 초기화';
}

export default {
  head: true,
  className: 'presets-page',
  mount(root) {
    const saved = loadStore();
    let worldId = WORLDS.some((w) => w.id === saved.world) ? saved.world : 'desk';

    // 월드별 좌표 및 슬롯 위젯 구성 복원 (기존 rayhud.presets와 하위 호환)
    const places = {};
    const widgets = {};
    for (const w of WORLDS) {
      places[w.id] = {};
      widgets[w.id] = {};
      const srcPlaces = saved.places?.[w.id];
      const srcWidgets = saved.widgets?.[w.id];
      for (const slotId of SLOT_IDS) {
        const pair = srcPlaces?.[slotId];
        places[w.id][slotId] = Array.isArray(pair) && Number.isFinite(pair[0]) && Number.isFinite(pair[1])
          ? [wrap(pair[0]), clamp(pair[1], -80, 80)]
          : [...DEFAULT_SLOTS[slotId]];
        const wt = srcWidgets?.[slotId];
        widgets[w.id][slotId] = typeof wt === 'string' && WIDGET_SET.has(wt)
          ? wt
          : DEFAULT_WIDGETS[w.id][slotId];
      }
    }

    // 흐르는 동안은 끝날 시각(타이머)과 시작한 시각(스톱워치)만 기억. 다른 화면에 있거나 숨겨도 실제 시간과 맞음.
    // performance.now()는 기기가 잠들면 멈출 수 있어 Date.now() 사용
    const timers = Object.fromEntries(
      WORLDS.map((w) => [w.id, { remMs: w.timerSec * 1000, totalSec: w.timerSec, running: false, endAt: 0 }]),
    );
    const savedTimers = loadTimers();
    for (const [id, t] of Object.entries(timers)) {
      const src = savedTimers.timers?.[id];
      t.remMs = readNumber(src?.remMs, t.totalSec * 1000) ?? t.remMs;
      t.endAt = readNumber(src?.endAt, Infinity) ?? 0;
      t.running = src?.running === true && t.endAt > 0;
    }
    const checks = Object.fromEntries(
      WORLDS.map((w) => [w.id, readBoolList(saved.checks?.[w.id], w.checks.length)]),
    );
    const state = {
      stopwatch: {
        ms: readNumber(savedTimers.stopwatch?.ms, Infinity) ?? 0,
        startAt: readNumber(savedTimers.stopwatch?.startAt, Infinity) ?? 0,
        running: savedTimers.stopwatch?.running === true && savedTimers.stopwatch.startAt > 0,
      },
      memoIdx: Number.isInteger(saved.memoIdx) && saved.memoIdx >= 0 ? saved.memoIdx % MEMO_LINES.length : 0,
      walkCount: Number.isInteger(saved.walkCount) && saved.walkCount >= 0 ? saved.walkCount : 0,
      cueIdx: Number.isInteger(saved.cueIdx) && saved.cueIdx >= 0 ? saved.cueIdx % STAGE_CUES.length : 0,
    };

    function save() {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify({
          world: worldId,
          places,
          widgets,
          checks,
          memoIdx: state.memoIdx,
          walkCount: state.walkCount,
          cueIdx: state.cueIdx,
        }));
      } catch { /* 저장소를 못 쓰면 이번 실행에만 적용 */ }
    }

    // 흐르는 동안에도 끝날 시각과 시작한 시각은 그대로라, 누를 때만 저장
    function saveTimers() {
      try {
        sessionStorage.setItem(TIMER_KEY, JSON.stringify({ timers, stopwatch: state.stopwatch }));
      } catch { /* 저장소를 못 쓰면 다시 불러올 때 사라짐 */ }
    }

    const view = createView();
    let look = { yaw: 0, pitch: 0 };
    let eye = { yaw: 0, pitch: 0 };
    let activeSlot = 'front';
    let lastActiveSlot = 'front';
    let wristReady = true;
    let twistCooldownUntil = 0;
    let flashUntil = 0;
    let note = '';
    let noteUntil = 0;
    let audio = null; // 타이머가 끝날 때 소리. 브라우저가 사용자 동작을 요구해 타이머를 시작할 때 엶

    const headWorldEl = el('span', { id: 'presets-world-tag', className: 'presets-world-tag' });
    const headWristEl = el('span', { id: 'presets-wrist-tag', className: 'presets-wrist-tag' });
    const headActiveEl = el('span', { id: 'presets-active-tag', className: 'dof-badge' });
    // 센서가 없을 때 초점을 받아 밀기로 둘러보는 곳
    const stageEl = el('div', { id: 'presets-stage', className: 'presets-stage', tabindex: '-1', role: 'group', 'aria-label': '둘러보기' });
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

    // 소리는 앱에서 만들고 파일을 쓰지 않음. 못 쓰면 안내만
    function openAudio() {
      try {
        audio ??= new AudioContext();
        audio.resume().catch(() => {});
      } catch {
        audio = null;
      }
    }

    function closeAudio() {
      audio?.close().catch(() => {});
      audio = null;
    }

    function chime() {
      openAudio(); // 다른 화면에 있는 동안 끝났으면 여기서 엶. 허락되지 않으면 소리 없이 안내만
      const ctx = audio;
      ctx?.resume().then(() => {
        if (audio !== ctx || ctx.state !== 'running') return;
        [880, 1175].forEach((freq, i) => {
          const t = ctx.currentTime + i * 0.18;
          const osc = ctx.createOscillator();
          const amp = ctx.createGain();
          osc.frequency.value = freq;
          amp.gain.setValueAtTime(0.25, t);
          amp.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
          osc.connect(amp).connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.3);
        });
      }, () => {});
    }

    function currentWorld() {
      return WORLDS.find((w) => w.id === worldId) || WORLDS[0];
    }

    // 8종 위젯 정의 카탈로그
    const WIDGETS = {
      clock: {
        title: '시계 · 날짜',
        big: true,
        render() {
          const d = new Date();
          return {
            main: CLOCK.format(d),
            sub: DATE.format(d),
          };
        },
      },
      timer: {
        title: '타이머',
        big: true,
        actionLabel() {
          const t = timers[worldId];
          return t.remMs <= 0 ? '다시 시작' : t.running ? '일시정지' : '타이머 시작';
        },
        action() {
          tickTimers();
          const t = timers[worldId];
          openAudio(); // 집은 순간에 열어야 끝날 때 소리가 남
          if (t.remMs <= 0) {
            t.remMs = t.totalSec * 1000;
            t.running = true;
            t.endAt = Date.now() + t.remMs;
            saveTimers();
            say('타이머 다시 시작');
            return;
          }
          t.running = !t.running;
          t.endAt = Date.now() + t.remMs;
          saveTimers();
          say(t.running ? '타이머 시작' : '타이머 일시정지');
        },
        render() {
          const t = timers[worldId];
          const done = t.remMs <= 0;
          return {
            main: done ? '완료!' : fmtClock(t.remMs / 1000),
            sub: done ? `집기로 ${fmtClock(t.totalSec)} 다시 시작` : t.running ? '카운트다운 진행 중' : '집기로 시작 · 일시정지',
          };
        },
      },
      stopwatch: {
        title: '스톱워치',
        big: true,
        actionLabel() {
          if (state.stopwatch.running) return '일시정지';
          return state.stopwatch.ms > 0 ? '재설정' : '시작';
        },
        action() {
          tickTimers();
          const sw = state.stopwatch;
          if (sw.running) {
            sw.running = false;
            say('스톱워치 일시정지');
          } else if (sw.ms > 0) {
            sw.ms = 0;
            say('스톱워치 재설정');
          } else {
            sw.running = true;
            sw.startAt = Date.now();
            say('스톱워치 시작');
          }
          saveTimers();
        },
        render() {
          const sw = state.stopwatch;
          const status = sw.running ? '기록 중 · 집으면 정지' : sw.ms > 0 ? '정지됨 · 집으면 재설정' : '집기로 시작';
          return { main: fmtStopwatch(sw.ms), sub: status };
        },
      },
      checklist: {
        title: '체크리스트',
        big: false,
        actionLabel: () => '항목 체크',
        action() {
          const msg = toggleNextCheck(checks[worldId]);
          save();
          say(`체크리스트 ${msg}`);
        },
        render() {
          const labels = currentWorld().checks;
          const flags = checks[worldId];
          const lines = labels.map((t, i) => `${flags[i] ? '☑' : '☐'} ${t}`);
          return { main: lines.join('\n'), sub: `${flags.filter(Boolean).length}/${labels.length} 완료` };
        },
      },
      memo: {
        title: '한 줄 메모',
        big: false,
        actionLabel: () => '다음 메모',
        action() {
          state.memoIdx = (state.memoIdx + 1) % MEMO_LINES.length;
          save();
          say(`메모 변경 (${state.memoIdx + 1}/${MEMO_LINES.length})`);
        },
        render() {
          return {
            main: MEMO_LINES[state.memoIdx],
            sub: `${state.memoIdx + 1} / ${MEMO_LINES.length} · 집기로 전환`,
          };
        },
      },
      compass: {
        title: '상대 방위',
        big: true,
        render() {
          const d = new Date();
          return {
            main: TIME.format(d),
            sub: `머리 기준 ${relHeading(eye.yaw)}`,
          };
        },
      },
      counter: {
        title: '활동 카운터',
        big: true,
        actionLabel: () => '카운트 +1',
        action() {
          state.walkCount++;
          save();
          say(`활동 카운터 ${state.walkCount}회`);
        },
        render() {
          return {
            main: `${state.walkCount}회`,
            sub: `경과 ${fmtStopwatch(state.stopwatch.ms)} · 집기로 +1`,
          };
        },
      },
      cue: {
        title: '발표 큐카드',
        big: false,
        actionLabel: () => '다음 장',
        action() {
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
    };

    const cardItems = SLOT_IDS.map((slot) => {
      const titleEl = el('span', { className: 'card-title' });
      const mainEl = el('span', { className: 'preset-main' });
      const subEl = el('span', { className: 'preset-sub' });
      const node = el('button', {
        className: 'card preset-card',
        type: 'button',
        tabindex: '-1',
        dataset: { slot },
        on: {
          click: () => {
            const w = widgetOf(slot);
            if (w.action) w.action();
            else say(`${w.title}: 동작 없음`);
          },
        },
      }, titleEl, mainEl, subEl);
      stageEl.append(node);
      return { slot, node, titleEl, mainEl, subEl };
    });

    function widgetTypeOf(slot) {
      return widgets[worldId][slot] || DEFAULT_WIDGETS[worldId][slot];
    }

    function widgetOf(slot) {
      return WIDGETS[widgetTypeOf(slot)] || WIDGETS.clock;
    }

    function syncCardMeta() {
      for (const item of cardItems) {
        const type = widgetTypeOf(item.slot);
        const w = WIDGETS[type] || WIDGETS.clock;
        item.node.dataset.widget = type;
        item.titleEl.textContent = w.title;
        item.mainEl.className = w.big ? 'preset-main preset-big' : 'preset-main';
      }
    }

    function switchWorld(delta, via = '') {
      const idx = WORLDS.findIndex((w) => w.id === worldId);
      worldId = WORLDS[(idx + delta + WORLDS.length) % WORLDS.length].id;
      look = { yaw: 0, pitch: 0 };
      activeSlot = 'front';
      lastActiveSlot = 'front';
      flashUntil = performance.now() + FLASH_MS;
      save();
      syncCardMeta();
      const w = currentWorld();
      say(`${via ? `${via} · ` : ''}월드: ${w.name} (${w.tag})`);
    }

    function runActiveAction() {
      if (!activeSlot) {
        say('시선 중앙에 활성 창 없음');
        return;
      }
      const w = widgetOf(activeSlot);
      if (!w.action) {
        say(`${w.title}: 동작 없음`);
        return;
      }
      w.action();
    }

    function swapActiveWidget() {
      const slot = activeSlot || lastActiveSlot || 'front';
      const curType = widgetTypeOf(slot);
      const nextType = WIDGET_ORDER[(WIDGET_ORDER.indexOf(curType) + 1) % WIDGET_ORDER.length];
      widgets[worldId][slot] = nextType;
      save();
      syncCardMeta();
      say(`위젯 교체: ${WIDGETS[nextType].title}`);
    }

    function placeHere() {
      view.update(look);
      eye = view.eye;
      const slot = activeSlot || lastActiveSlot || 'front';
      const dir = unproject({ x: 0, y: 0 }, eye);
      const yaw = wrap(dir.yaw);
      const pitch = clamp(dir.pitch, -80, 80);
      places[worldId][slot] = [yaw, pitch];
      save();
      const side = (v, plus, minus) => `${v < 0 ? minus : plus} ${Math.abs(Math.round(v))}°`;
      say(`${widgetOf(slot).title} 여기 둠 (${side(yaw, '오른쪽', '왼쪽')} · ${side(pitch, '위', '아래')})`);
    }

    function recenterView() {
      look = { yaw: 0, pitch: 0 };
      view.reset();
      view.update(look);
      eye = view.eye;
      recenterWrist();
      wristReady = true;
      if (head.state === 'on') return say('정면·손목 기준 다시 맞춤');
      note = ''; // 센서 상태를 안내 줄에 바로 보여 줌
      if (head.state !== 'wait') startHead();
    }

    function resetWorld() {
      for (const slotId of SLOT_IDS) {
        places[worldId][slotId] = [...DEFAULT_SLOTS[slotId]];
        widgets[worldId][slotId] = DEFAULT_WIDGETS[worldId][slotId];
      }
      save();
      syncCardMeta();
      say(`${currentWorld().name} 위젯·배치 초기화`);
    }

    const worldBtn = el('button', { id: 'presets-world', type: 'button', on: { click: () => switchWorld(1) } });
    const actionBtn = el('button', { id: 'presets-action', type: 'button', on: { click: runActiveAction } });
    const swapBtn = el('button', { id: 'presets-swap', type: 'button', text: '위젯 교체', on: { click: swapActiveWidget } });
    const placeBtn = el('button', { id: 'presets-place', type: 'button', text: '여기 두기', on: { click: placeHere } });
    const centerBtn = el('button', { id: 'presets-center', type: 'button', text: '정면 맞추기', on: { click: recenterView } });
    const resetBtn = el('button', { id: 'presets-reset', type: 'button', text: '초기화', on: { click: resetWorld } });

    root.append(
      el('header', { className: 'presets-head' },
        el('div', { className: 'presets-head-left' }, headWorldEl, headWristEl),
        headActiveEl,
      ),
      stageEl,
      ...Object.values(more),
      noteEl,
      el('div', { className: 'presets-dock' },
        el('div', { className: 'presets-grid' },
          worldBtn, actionBtn, swapBtn,
          placeBtn, centerBtn, resetBtn,
        ),
      ),
    );

    syncCardMeta();

    const looking = () => document.activeElement === stageEl;

    function guide() {
      if (looking()) return '밀어서 둘러보기 · 집으면 버튼으로';
      if (head.state === 'off') return '정면 맞추기를 집으면 고개로 둘러보기';
      if (head.state === 'wait') return HEAD_TEXT.wait;
      if (head.state !== 'on') return `${HEAD_TEXT[head.state]} · 맨 윗줄에서 위로 밀면 둘러보기`;
      return `밀어서 고르고 집기${wrist.state === 'on' ? ' · 손목 비틀면 월드 전환' : ''}`;
    }

    // 끝난 타이머는 안내와 소리. 다른 화면에 있거나 숨긴 동안 끝났으면 돌아왔을 때
    function tickTimers() {
      const now = Date.now();
      for (const [id, t] of Object.entries(timers)) {
        if (!t.running) continue;
        t.remMs = clamp(t.endAt - now, 0, t.totalSec * 1000);
        if (t.remMs > 0) continue;
        t.running = false;
        saveTimers(); // 다시 불러와도 또 알리지 않음
        say(`${WORLDS.find((w) => w.id === id).name} 타이머 끝`);
        chime();
      }
      if (state.stopwatch.running) state.stopwatch.ms = Math.max(0, now - state.stopwatch.startAt);
    }

    function handleWristTwist(now) {
      if (wrist.state !== 'on') return;
      const roll = wrist.roll;
      if (!wristReady) {
        if (Math.abs(roll) <= TWIST_NEUTRAL_DEG) wristReady = true;
        return;
      }
      if (now < twistCooldownUntil || Math.abs(roll) < TWIST_TRIG_DEG) return;
      wristReady = false;
      twistCooldownUntil = now + TWIST_COOLDOWN_MS;
      switchWorld(roll > 0 ? 1 : -1, '손목 비틀기');
    }

    return {
      useWrist,
      leave: closeAudio,
      enter() {
        note = '';
        wristReady = true;
        twistCooldownUntil = 0;
        (head.state === 'off' ? centerBtn : worldBtn).focus({ preventScroll: true }); // 꺼져 있으면 켜는 버튼부터
      },
      key(rawKey) {
        const lower = rawKey.toLowerCase();
        if (rawKey === '[' || lower === 'q') {
          switchWorld(-1, '키보드');
          return true;
        }
        if (rawKey === ']' || lower === 'e') {
          switchWorld(1, '키보드');
          return true;
        }
        if (looking() && rawKey === 'Enter') {
          actionBtn.focus({ preventScroll: true });
          return true;
        }
        if (!DIRS[rawKey]) return false;
        if (!looking()) {
          // 밀기는 버튼 이동. 고개를 못 쓰면 맨 윗줄에서 위로 밀어 둘러보기로 넘어감
          if (rawKey !== 'ArrowUp' || head.state === 'on' || ![worldBtn, actionBtn, swapBtn].includes(document.activeElement)) return false;
          stageEl.focus({ preventScroll: true });
          return true;
        }
        const [dx, dy] = DIRS[rawKey];
        look = {
          yaw: wrap(look.yaw + dx * LOOK_YAW),
          pitch: clamp(look.pitch + dy * LOOK_PITCH, -60, 60),
        };
        return true;
      },
      frame(now) {
        tickTimers();
        handleWristTwist(now);
        view.update(look);
        eye = view.eye;
        if (head.state === 'on' && looking()) worldBtn.focus({ preventScroll: true }); // 이제 고개로 둘러봄

        const out = { left: false, right: false, up: false, down: false };
        let bestSlot = null;
        let bestFar = ACTIVE_PX;

        for (const item of cardItems) {
          const [yaw, pitch] = places[worldId][item.slot];
          const at = project({ yaw, pitch }, eye);
          const content = widgetOf(item.slot).render(now);
          setText(item.mainEl, content.main);
          setText(item.subEl, content.sub);

          if (at) {
            item.node.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
            const far = Math.hypot(at.x, at.y);
            if (Math.abs(at.x) < 280 && Math.abs(at.y) < 230 && far < bestFar) {
              bestFar = far;
              bestSlot = item.slot;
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
          item.node.classList.toggle('is-active', item.slot === activeSlot);
        }
        for (const side in out) more[side].hidden = !out[side];

        const w = currentWorld();
        setText(headWorldEl, `${w.name} · ${w.tag}`);
        headWorldEl.classList.toggle('is-flash', now < flashUntil);
        setText(headWristEl, wrist.state === 'on'
          ? `손목 ${Math.round(wrist.roll)}°`
          : WRIST_TEXT[wrist.state]);
        setText(worldBtn, `월드: ${w.name}`);

        if (activeSlot) {
          const actW = widgetOf(activeSlot);
          setText(headActiveEl, `활성: ${actW.title}`);
          setText(actionBtn, actW.action ? actW.actionLabel() : '동작 없음');
        } else {
          const fallbackW = widgetOf(lastActiveSlot);
          setText(headActiveEl, `대상: ${fallbackW.title}`);
          setText(actionBtn, '창 바라보기');
        }
        // disabled로 바꾸면 초점이 사라져 다시 켜져도 집기가 먹지 않음
        actionBtn.setAttribute('aria-disabled', String(!(activeSlot && widgetOf(activeSlot).action)));

        if (now < noteUntil && note) {
          setText(noteEl, note);
        } else {
          setText(noteEl, guide());
        }

        // 고개·손목이 멈춰 있으면 다음에 바뀔 때까지 쉼
        if (state.stopwatch.running) return 50;
        let wait = 1000 - (Date.now() % 1000); // 시계의 초
        if (Object.values(timers).some((t) => t.running)) wait = Math.min(wait, 200);
        if (now < flashUntil) wait = Math.min(wait, flashUntil - now);
        if (now < noteUntil) wait = Math.min(wait, noteUntil - now);
        return wait;
      },
    };
  },
};
