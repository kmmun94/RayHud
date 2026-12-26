// 손목 리듬: 내려오는 음표에 맞춰 손목을 비틀어 줄을 고르고, 주황 음표는 박자에 집기
// 손목 비틀기는 중력 기준이라 오래 해도 밀리지 않음. 소리는 앱에서 만들고 파일을 쓰지 않음

import { wrist, useWrist, recenterWrist, WRIST_TEXT } from '../wrist.js?v=12-26-1651';
import { log } from '../log.js?v=12-26-1651';
import { IDLE } from '../loop.js?v=12-26-1651';
import { el, setText } from './dom.js?v=12-26-1651';
import { clamp } from './dial.js?v=12-26-1651';

// 한 글자가 한 박. l·c·r은 왼쪽·가운데·오른쪽 줄, 대문자는 집는 음표, 점은 쉼
const CHART = [
  '....', 'c...', 'r.c.', 'l.c.', 'r.c.', 'l.c.', 'C.C.', 'r.R.',
  'c.l.', 'L.c.', 'crc.', 'clc.', 'crC.', 'clC.', 'crcl', 'c.C.',
].join('');
const LANES = ['l', 'c', 'r'];
const LANE_PX = 180;    // 줄 사이 거리(px)
const TOP_Y = 90;       // 음표가 나타나는 높이(px)
const LINE_Y = 430;     // 박자에 맞는 높이(px)
const LEAD_BEATS = 2;   // 음표가 보이기 시작해서 줄에 닿기까지의 박
const TURN_MS = 160;    // 비틀기 음표 앞뒤로 줄이 맞으면 성공으로 보는 시간
const PINCH_WIN = 220;  // 집는 음표의 성공 시간
const PERFECT_MS = 90;
const DRAW_MS = 200;    // 판정 뒤 음표를 남겨 두는 시간
const LATE_MAX = 150;   // 집기 늦음 보정 한계(ms)
const PINCH_GAP = 150;  // 집기가 반복 입력으로 들어와도 한 번으로 처리
const MIN_TURN = 12;    // 맞출 때 이보다 덜 비틀면 다시 요청(도)
const STALL_MS = 1500;  // 화면이 이만큼 멈추면 게임 중단
const SPEEDS = [
  { name: '느림', bpm: 80 },
  { name: '보통', bpm: 100 },
  { name: '빠름', bpm: 120 },
];
const STORE_KEY = 'rayhud.rhythm';

// 최고 기록은 빠르기별. 예전에 숫자 하나로 저장한 기록은 그때 고른 빠르기의 기록으로 옮김
function load() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(STORE_KEY)) ?? {}; } catch { /* 기본값 */ }
  const speed = SPEEDS[s.speed] ? s.speed : 0;
  const best = SPEEDS.map((_, i) => (Number.isFinite(s.best?.[i]) ? s.best[i] : 0));
  if (Number.isFinite(s.best)) best[speed] = s.best;
  return {
    turn: Number.isFinite(s.turn) && Math.abs(s.turn) >= MIN_TURN ? s.turn : 0,
    late: Number.isFinite(s.late) ? clamp(s.late, -LATE_MAX, LATE_MAX) : 0,
    speed,
    best,
  };
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

export default {
  className: 'rhythm-page',
  mount(root) {
    const set = load();  // turn: 오른쪽으로 비튼 각도(부호 포함), late: 집기 늦음(ms)
    let mode = 'ready';  // ready → turn(처음 한 번) → ready → play → done
    let lane = 1;
    let trail = [];      // 최근 줄 기록 [{ t, lane }]
    let startAt = 0;     // 첫 박의 시각
    let beatMs = 750;
    let combo = 0;
    let bestCombo = 0;
    let hits = 0;
    let offs = [];       // 집기 오차(ms). 늦으면 +
    let pinchAt = -Infinity;
    let frameAt = 0;
    let byWrist = false; // 이번 판을 손목으로 시작했는지
    let note = '';
    let result = '';
    let audio = null;
    let nextBeat = 0;    // 소리를 예약할 다음 박

    const headEl = el('h1', { id: 'rhythm-score' });
    const stateEl = el('p', { id: 'rhythm-state', className: 'twist-state' });
    const laneEls = LANES.map((_, i) => {
      const node = el('div', { className: 'rhythm-lane' });
      node.style.transform = `translateX(${(i - 1) * LANE_PX}px)`;
      return node;
    });
    const catchEl = el('div', { id: 'rhythm-catch' });
    const notes = [...CHART].flatMap((ch, beat) => {
      if (ch === '.') return [];
      const pinch = ch !== ch.toLowerCase();
      const node = el('div', { className: `rhythm-note${pinch ? ' is-pinch' : ''}`, hidden: true, text: pinch ? '집기' : '' });
      return [{ beat, lane: LANES.indexOf(ch.toLowerCase()), pinch, node, judged: '', judgedAt: 0 }];
    });
    const field = el('div', { className: 'rhythm-field' }, ...laneEls, el('div', { className: 'rhythm-line' }), ...notes.map((n) => n.node), catchEl);
    const msgEl = el('p', { id: 'rhythm-msg', role: 'status' });
    const tipEl = el('p', { id: 'rhythm-tip' });
    const mainBtn = el('button', { id: 'rhythm-main', className: 'pinch-all', type: 'button', 'aria-label': '집기', on: { click: pinch } });
    root.append(field, headEl, stateEl, msgEl, tipEl, mainBtn);

    const live = () => wrist.state === 'on';
    const timeOf = (n) => startAt + n.beat * beatMs;

    function save() {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(set)); } catch { /* 이번 실행에만 적용 */ }
    }

    // 소리. 못 쓰면 화면만으로 진행
    function openAudio() {
      if (audio) return;
      try {
        audio = new AudioContext();
        audio.resume().catch(() => {});
      } catch {
        audio = null;
      }
    }

    function closeAudio() {
      audio?.close().catch(() => {});
      audio = null;
    }

    function beep(freq, at, length, volume, type = 'sine', endFreq = freq) {
      if (audio?.state !== 'running') return;
      const t = Math.max(audio.currentTime, audio.currentTime + (at - performance.now()) / 1000);
      const osc = audio.createOscillator();
      const amp = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(endFreq, t + length);
      amp.gain.setValueAtTime(volume, t);
      amp.gain.exponentialRampToValueAtTime(0.001, t + length);
      osc.connect(amp).connect(audio.destination);
      osc.start(t);
      osc.stop(t + length);
    }

    function playBeats(now) {
      while (nextBeat < CHART.length && startAt + nextBeat * beatMs < now + 300) {
        const at = startAt + nextBeat * beatMs;
        if (at > now - 50) {
          beep(150, at, 0.12, 0.5, 'sine', 50);
          beep(6000, at + beatMs / 2, 0.03, 0.05, 'square');
        }
        nextBeat++;
      }
    }

    function start(now) {
      recenterWrist();
      openAudio();
      beatMs = 60000 / SPEEDS[set.speed].bpm;
      startAt = now + 600;
      nextBeat = 0;
      frameAt = now;
      byWrist = live();
      [combo, bestCombo, hits, offs, trail, note, result] = [0, 0, 0, [], [], '', ''];
      if (!live()) lane = 1;
      for (const n of notes) n.judged = '';
      mode = 'play';
    }

    function finish() {
      mode = 'done';
      const rate = Math.round((hits / notes.length) * 100);
      const fresh = rate > set.best[set.speed];
      if (fresh) set.best[set.speed] = rate;
      // 집는 음표를 3개 이상 맞힌 판에서 집기 늦음을 배움. 이미 보정한 만큼에 더함
      const late = offs.length >= 3 ? Math.round(median(offs)) : 0;
      set.late = clamp(set.late + late, -LATE_MAX, LATE_MAX);
      save();
      result = `${rate}%${fresh ? ' 최고 기록' : ` · 최고 ${set.best[set.speed]}%`}\n연속 ${bestCombo} · ${SPEEDS[set.speed].name}`;
      log('리듬', `${byWrist ? '손목' : '방향키'} · ${SPEEDS[set.speed].name} · ${hits}/${notes.length} · 연속 ${bestCombo} · 집기 오차 ${late}ms · 보정 ${set.late}ms`);
      closeAudio();
    }

    function stop(why = '') {
      mode = 'ready';
      note = why;
      closeAudio();
    }

    function judge(n, ok, text, now) {
      n.judged = ok ? 'hit' : 'miss';
      n.judgedAt = now;
      note = text;
      if (!ok) {
        combo = 0;
        return;
      }
      hits++;
      combo++;
      bestCombo = Math.max(bestCombo, combo);
      beep([523, 659, 784][n.lane] * (n.pinch ? 2 : 1), now, 0.15, 0.25, 'triangle');
    }

    // 그 시각 앞뒤로 그 줄에 있었는지. 줄은 바뀐 순간만 기록
    function wasIn(want, from, to) {
      return trail.some((p, i) => p.lane === want && p.t <= to && (trail[i + 1]?.t ?? Infinity) >= from);
    }

    function pinch() {
      const now = performance.now();
      const repeated = now - pinchAt < PINCH_GAP;
      pinchAt = now;
      if (repeated || wrist.state === 'wait') return;
      if (mode === 'play') {
        const at = now - set.late;
        const n = notes.find((k) => k.pinch && !k.judged && Math.abs(at - timeOf(k)) <= PINCH_WIN);
        if (!n) return; // 음표가 없을 때 집은 것은 벌점 없음
        if (!wasIn(n.lane, at - TURN_MS, at)) return void (note = '줄이 다름');
        const off = at - timeOf(n);
        offs.push(off);
        judge(n, true, Math.abs(off) <= PERFECT_MS ? '정확!' : off > 0 ? '조금 늦음' : '조금 빠름', now);
      } else if (mode === 'turn') {
        if (!live() || Math.abs(wrist.roll) < MIN_TURN) {
          note = '조금 더 비틀고 집기';
          return;
        }
        set.turn = clamp(wrist.roll, -60, 60);
        save();
        note = '맞췄어요';
        mode = 'ready';
      } else if (live() && !set.turn) {
        recenterWrist();
        note = '';
        mode = 'turn';
      } else {
        start(now);
      }
    }

    // 비튼 정도. 맞출 때 비튼 각도가 1
    const lean = () => (live() && set.turn ? clamp(wrist.roll / set.turn, -1.2, 1.2) : lane - 1);

    function updateLane(now) {
      if (live() && set.turn) {
        const v = lean();
        const edge = (side) => (lane === side ? 0.4 : 0.55); // 경계에서 떨리지 않게 나올 때는 여유
        lane = v > edge(2) ? 2 : v < -edge(0) ? 0 : 1;
      }
      if (trail.at(-1)?.lane !== lane) trail.push({ t: now, lane });
      while (trail.length > 1 && trail[1].t < now - 1000) trail.shift();
    }

    function step(now) {
      playBeats(now);
      for (const n of notes) {
        if (n.judged) continue;
        const past = now - timeOf(n);
        if (n.pinch) {
          if (past - set.late > PINCH_WIN) judge(n, false, '놓침', now);
        } else if (past >= 0 && wasIn(n.lane, timeOf(n) - TURN_MS, now)) {
          judge(n, true, '좋아요', now);
        } else if (past > TURN_MS) {
          judge(n, false, '놓침', now);
        }
      }
      if (now > startAt + CHART.length * beatMs) finish();
    }

    function draw(now) {
      for (const n of notes) {
        const left = timeOf(n) - now;
        const gone = n.judged && now - n.judgedAt > DRAW_MS;
        n.node.hidden = mode !== 'play' || left > LEAD_BEATS * beatMs || gone;
        if (n.node.hidden) continue;
        n.node.classList.toggle('is-hit', n.judged === 'hit');
        n.node.classList.toggle('is-miss', n.judged === 'miss');
        const y = n.judged === 'hit' ? LINE_Y : LINE_Y - (left / (LEAD_BEATS * beatMs)) * (LINE_Y - TOP_Y);
        n.node.style.transform = `translate(${(n.lane - 1) * LANE_PX}px, ${y.toFixed(1)}px)`;
      }
      laneEls.forEach((node, i) => node.classList.toggle('is-on', i === lane));
      catchEl.style.transform = `translateX(${(lean() * LANE_PX).toFixed(1)}px)`;
    }

    function texts() {
      field.classList.toggle('is-idle', mode !== 'play');
      if (mode === 'play') {
        setText(headEl, combo > 1 ? `연속 ${combo}` : '');
        setText(stateEl, '');
        setText(msgEl, note);
        setText(tipEl, '');
        return;
      }
      const speed = SPEEDS[set.speed].name;
      setText(headEl, '손목 리듬');
      setText(stateEl, WRIST_TEXT[wrist.state]);
      if (wrist.state === 'wait') {
        setText(msgEl, '밴드를 찾는 중');
        setText(tipEl, '');
      } else if (mode === 'turn') {
        setText(msgEl, `손목을 오른쪽으로\n편한 만큼 비튼 채 집기${note ? `\n${note}` : ''}`);
        setText(tipEl, '');
      } else if (live() && !set.turn) {
        setText(msgEl, `${note ? `${note}\n` : ''}먼저 손목 맞추기\n손목을 편하게 두고 집기`);
        setText(tipEl, '');
      } else {
        const how = live() ? '파란 음표: 그 줄로 손목 비틀기' : '파란 음표: 좌우로 밀어 줄 맞추기';
        setText(msgEl, mode === 'done' ? `${result}\n집으면 다시` : `${note ? `${note}\n` : ''}편하게 두고 집어서 시작\n${how}\n주황 음표: 줄 맞추고 박자에 집기`);
        setText(tipEl, `◀ 빠르기 ${speed} ▶${live() ? ' · 아래로 밀면 손목 다시 맞추기' : ''}`);
      }
    }

    return {
      useWrist,
      enter(signal) {
        document.addEventListener('visibilitychange', () => {
          if (document.hidden && mode === 'play') stop('화면이 꺼져 멈췄어요');
        }, { signal });
        mode = 'ready';
        note = '';
        lane = 1;
        mainBtn.focus({ preventScroll: true });
      },
      leave: () => stop(),
      key(key) {
        if (key === 'Enter' && document.activeElement !== mainBtn) {
          pinch();
          mainBtn.focus({ preventScroll: true });
          return true;
        }
        if (!key.startsWith('Arrow')) return false;
        const dx = { ArrowLeft: -1, ArrowRight: 1 }[key] ?? 0;
        if (mode === 'play') {
          if (!live()) lane = clamp(lane + dx, 0, 2);
        } else if (dx) {
          set.speed = clamp(set.speed + dx, 0, SPEEDS.length - 1);
          save();
        } else if (key === 'ArrowDown' && live()) {
          set.turn = 0;
          note = '';
          mode = 'ready';
        }
        return true;
      },
      frame(now) {
        if (mode === 'play' && now - frameAt > STALL_MS) stop('화면이 멈춰 중단했어요');
        else if (mode === 'play' && byWrist !== live()) stop('밴드 연결이 바뀌어 멈췄어요');
        frameAt = now;
        updateLane(now);
        if (mode === 'play') step(now);
        draw(now);
        texts();
        return mode === 'play' ? 0 : IDLE;
      },
    };
  },
};
