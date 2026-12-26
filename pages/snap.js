// 순간 포착: 손목을 돌려 시간을 앞뒤로 감고, 박자가 끝나 카메라가 찍는 순간에 절정을 맞추는 게임
// 찍는 때는 박자가 정함. 뒤로 갈수록 박자가 줄고, 손목을 멈춰도 시간이 흐름

import { wrist, useWrist, recenterWrist, WRIST_TEXT } from '../wrist.js?v=12-24-1146';
import { log } from '../log.js?v=12-24-1146';
import { IDLE } from '../loop.js?v=12-24-1146';
import { el, setText } from './dom.js?v=12-24-1146';
import { clamp } from './dial.js?v=12-24-1146';
import { MOMENTS } from './moments.js?v=12-24-1146';

// 장마다 주어지는 박과, 손목을 멈춰도 흐르는 시간(손목 각도로 환산, 도/초)
const SHOTS = [[6, 0], [6, 0], [5, 0], [5, 0], [5, 6], [4, 8], [4, 10], [4, 12], [3, 12], [3, 14]];
const HOLD_BEATS = 2;     // 찍은 사진을 보여 주는 박
const SPAN = 70;          // 피사체의 처음부터 끝까지에 해당하는 손목 각도(도)
const PERFECT = 3;        // 판정 오차(도). 밴드가 없으면 한 번 미는 각도에 맞춤
const GOOD = 7;
const REACH = 35;         // 절정을 두는 범위. 시작 자세에서 좌우(도)
const MOVE = [15, 45];    // 지금 손목에서 절정까지 돌릴 각도(도)
const TURN_MAX = 80;
const KEY_STEP = 8;       // 밴드가 없을 때 한 번 밀어 돌리는 각도(도). 작으면 후반의 흐르는 시간을 못 따라감
const BACK_MS = 80;       // 찍기 직전 이 시간 안에서 가장 잘 맞은 때를 사진으로 씀
const PINCH_GAP = 300;    // 집기가 반복 입력으로 들어와도 한 번으로 처리
const STALL_MS = 1500;    // 화면이 이만큼 멈추면 게임 중단
const SPEEDS = [
  { name: '느림', bpm: 80 },
  { name: '보통', bpm: 100 },
  { name: '빠름', bpm: 120 },
];
const STORE_KEY = 'rayhud.snap';

const CX = 300;
const CY = 268;
const FRAME = 200;        // 사진 틀의 반 폭(px)
const APPROACH = 0.32;    // 박자가 시작될 때 틀이 벌어진 정도
const GRADES = {
  perfect: { text: '완벽해요', color: '#ffc94d', point: 100 },
  good: { text: '좋아요', color: '#ffffff', point: 60 },
  early: { text: '너무 일렀어요', color: '#5ec8ff', point: 0 },
  late: { text: '늦었어요', color: '#ff7a6b', point: 0 },
};

function load() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(STORE_KEY)) ?? {}; } catch { /* 기본값 */ }
  return {
    speed: SPEEDS[s.speed] ? s.speed : 0,
    best: SPEEDS.map((_, i) => (Number.isFinite(s.best?.[i]) ? s.best[i] : 0)),
  };
}

// 지금 각도에서 MOVE만큼 떨어지고 REACH를 넘지 않는 절정 각도. 왼쪽과 오른쪽 가능한 범위에서만 뽑고, 없으면 가까운 쪽 끝
export function pickPeak(from) {
  const ranges = [
    [Math.max(-REACH, from - MOVE[1]), Math.min(REACH, from - MOVE[0])],
    [Math.max(-REACH, from + MOVE[0]), Math.min(REACH, from + MOVE[1])],
  ].filter(([lo, hi]) => hi > lo);
  let at = Math.random() * ranges.reduce((sum, [lo, hi]) => sum + hi - lo, 0);
  for (const [lo, hi] of ranges) {
    if (at <= hi - lo) return lo + at;
    at -= hi - lo;
  }
  return from < 0 ? -REACH : REACH;
}

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export default {
  className: 'snap-page',
  mount(root) {
    const set = load();
    let mode = 'ready';   // ready → aim(맞추기) → hold(찍힌 사진) → … → done
    let subjects = [];
    let photos = [];      // { moment, p, grade }
    let index = 0;
    let goal = 0;         // 찍는 순간 절정이 되는 손목 각도(도)
    let keyTurn = 0;      // 밴드가 없을 때의 손목 각도
    let byWrist = false;
    let startAt = 0;      // 이번 장의 첫 박
    let shootAt = 0;      // 찍는 시각
    let beatMs = 750;
    let nextBeat = 0;     // 소리를 예약할 다음 박
    let samples = [];
    let frameAt = 0;
    let pinchAt = -Infinity;
    let note = '';
    let audio = null;
    let drawn = '';       // 게임 중이 아닐 때 같은 그림을 다시 그리지 않음

    const canvas = el('canvas', { id: 'snap-canvas', width: 600, height: 600, 'aria-hidden': 'true' });
    const g = canvas.getContext('2d');
    g.lineCap = 'round';
    const countEl = el('p', { id: 'snap-count' });
    const nameEl = el('h1', { id: 'snap-name' });
    const msgEl = el('p', { id: 'snap-msg', role: 'status' });
    const tipEl = el('p', { id: 'snap-tip' });
    const mainBtn = el('button', { id: 'snap-main', className: 'pinch-all', type: 'button', 'aria-label': '집기', on: { click: pinch } });
    root.append(canvas, countEl, nameEl, msgEl, tipEl, mainBtn);

    const live = () => wrist.state === 'on';
    const playing = () => mode === 'aim' || mode === 'hold';
    const turn = () => (live() ? clamp(wrist.roll, -TURN_MAX, TURN_MAX) : keyTurn);
    // 절정에서 벗어난 손목 각도(도). 음수면 너무 이름
    const missAt = (now) => turn() - goal + SHOTS[index][1] * ((now - shootAt) / 1000);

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

    function tone(freq, at, length, volume, type = 'sine') {
      if (audio?.state !== 'running') return;
      const t = Math.max(audio.currentTime, audio.currentTime + (at - performance.now()) / 1000);
      const osc = audio.createOscillator();
      const amp = audio.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      amp.gain.setValueAtTime(volume, t);
      amp.gain.exponentialRampToValueAtTime(0.001, t + length);
      osc.connect(amp).connect(audio.destination);
      osc.start(t);
      osc.stop(t + length);
    }

    // 찰칵: 짧은 잡음 두 번
    function shutter() {
      if (audio?.state !== 'running') return;
      const rate = audio.sampleRate;
      const buffer = audio.createBuffer(1, Math.round(rate * 0.14), rate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / rate;
        data[i] = (Math.random() * 2 - 1) * 0.5 * (Math.exp(-t * 160) + (t > 0.08 ? Math.exp(-(t - 0.08) * 110) : 0));
      }
      const src = audio.createBufferSource();
      src.buffer = buffer;
      src.connect(audio.destination);
      src.start();
    }

    function playBeats(now) {
      const beats = SHOTS[index][0];
      while (nextBeat < beats && startAt + nextBeat * beatMs < now + 300) {
        const at = startAt + nextBeat * beatMs;
        const left = beats - nextBeat;
        if (at > now - 50) tone(left <= 3 ? 880 : 440, at, 0.07, left <= 3 ? 0.3 : 0.18, 'triangle');
        nextBeat++;
      }
    }

    function aim(at) {
      startAt = at;
      shootAt = at + SHOTS[index][0] * beatMs;
      nextBeat = 0;
      samples = [];
      goal = pickPeak(turn());
      mode = 'aim';
    }

    function start(now) {
      recenterWrist();
      openAudio();
      byWrist = live();
      keyTurn = 0;
      index = 0;
      photos = [];
      note = '';
      subjects = shuffle(MOMENTS);
      // 남는 장은 마지막에 나온 것과 겹치지 않게 앞에서 다시 씀
      while (subjects.length < SHOTS.length) subjects.push(subjects[subjects.length - MOMENTS.length]);
      beatMs = 60000 / SPEEDS[set.speed].bpm;
      frameAt = now;
      aim(now + 400);
    }

    function stop(why = '') {
      if (playing()) mode = 'ready';
      note = why;
      closeAudio();
    }

    function shoot() {
      const miss = samples.reduce((best, s) => (Math.abs(s.miss) < Math.abs(best) ? s.miss : best), samples.at(-1).miss);
      const off = Math.abs(miss);
      // 밀기는 KEY_STEP 단위라 절정과 최대 그 반만큼 어긋날 수 있음
      const [perfect, good] = byWrist ? [PERFECT, GOOD] : [KEY_STEP / 2, KEY_STEP];
      const grade = off <= perfect ? 'perfect' : off <= good ? 'good' : miss < 0 ? 'early' : 'late';
      photos.push({ moment: subjects[index], p: 0.5 + miss / SPAN, grade, off });
      shutter();
      if (grade === 'perfect') [784, 1047].forEach((f, i) => tone(f, performance.now() + 120 + i * 90, 0.3, 0.2));
      mode = 'hold';
    }

    function finish() {
      mode = 'done';
      const score = Math.round(photos.reduce((sum, s) => sum + GRADES[s.grade].point, 0) / photos.length);
      const fresh = score > set.best[set.speed];
      if (fresh) set.best[set.speed] = score;
      save();
      const n = (grade) => photos.filter((s) => s.grade === grade).length;
      note = `${score}점${fresh ? ' 최고 기록' : ` · 최고 ${set.best[set.speed]}점`}\n완벽 ${n('perfect')} · 좋음 ${n('good')} · 놓침 ${n('early') + n('late')}`;
      const mean = photos.reduce((sum, s) => sum + s.off, 0) / photos.length;
      log('포착', `${byWrist ? '손목' : '방향키'} · ${SPEEDS[set.speed].name} · ${score}점 · 이름 ${n('early')} · 늦음 ${n('late')} · 평균 오차 ${mean.toFixed(1)}도`);
      closeAudio();
    }

    function pinch() {
      const now = performance.now();
      const repeated = now - pinchAt < PINCH_GAP;
      pinchAt = now;
      if (!repeated && !playing() && wrist.state !== 'wait') start(now);
    }

    function step(now) {
      if (mode === 'aim') {
        playBeats(now);
        samples.push({ t: now, miss: missAt(now) });
        while (samples.length > 1 && samples[0].t < now - BACK_MS) samples.shift();
        if (now >= shootAt) shoot();
      } else if (now >= shootAt + HOLD_BEATS * beatMs) {
        if (index === SHOTS.length - 1) return finish();
        index++;
        aim(shootAt + HOLD_BEATS * beatMs);
      }
    }

    // 피사체 하나를 (x, y)에 그림. size는 그림 영역의 반 폭(px)
    function picture(moment, p, x, y, size) {
      g.save();
      g.beginPath();
      g.rect(x - size, y - size, size * 2, size * 2);
      g.clip();
      g.translate(x, y);
      g.scale(size / FRAME, size / FRAME);
      moment.draw(g, clamp(p, 0, 1));
      g.restore();
    }

    // 박자가 끝날 때 사진 크기로 모이는 네 모서리
    function corners(half, color) {
      const arm = 44;
      g.lineWidth = 6;
      g.strokeStyle = color;
      g.beginPath();
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const [x, y] = [CX + sx * half, CY + sy * half];
          g.moveTo(x - sx * arm, y);
          g.lineTo(x, y);
          g.lineTo(x, y - sy * arm);
        }
      }
      g.stroke();
    }

    function draw(now) {
      const key = playing() ? '' : `${mode} ${mode === 'ready' ? turn().toFixed(1) : shootAt}`;
      if (key && key === drawn) return;
      drawn = key;
      g.clearRect(0, 0, 600, 600);
      if (mode === 'aim') {
        picture(subjects[index], 0.5 + missAt(now) / SPAN, CX, CY, FRAME);
        const left = clamp((shootAt - now) / (shootAt - startAt), 0, 1);
        corners(FRAME * (1 + APPROACH * left), (shootAt - now) / beatMs <= 1 ? '#ffc94d' : '#9bb');
      } else if (mode === 'hold') {
        const s = photos.at(-1);
        picture(s.moment, s.p, CX, CY, FRAME);
        g.lineWidth = now - shootAt < 120 ? 16 : 6; // 찍는 순간 테두리만 번쩍임
        g.strokeStyle = now - shootAt < 120 ? '#fff' : GRADES[s.grade].color;
        g.strokeRect(CX - FRAME, CY - FRAME, FRAME * 2, FRAME * 2);
      } else if (mode === 'done') {
        photos.forEach((s, i) => {
          const [x, y] = [68 + (i % 5) * 116, 190 + Math.floor(i / 5) * 116];
          picture(s.moment, s.p, x, y, 52);
          g.lineWidth = 3;
          g.strokeStyle = s.grade === 'early' || s.grade === 'late' ? '#666' : GRADES[s.grade].color;
          g.strokeRect(x - 52, y - 52, 104, 104);
        });
      } else {
        picture(MOMENTS[0], 0.25 + turn() / SPAN, CX, 215, 140); // 시작 전에도 손목을 돌려 볼 수 있음
      }
    }

    function texts() {
      const shown = playing() ? subjects[index].name : mode === 'done' ? '내가 찍은 순간' : '순간 포착';
      setText(nameEl, shown);
      setText(countEl, playing() ? `${index + 1} / ${SHOTS.length}` : '');
      const grade = mode === 'hold' ? GRADES[photos.at(-1).grade] : null;
      msgEl.style.color = grade?.color ?? '#fff';
      if (playing()) {
        const flows = SHOTS[index][1] && !SHOTS[index - 1]?.[1];
        setText(msgEl, grade ? grade.text : flows ? '이제 시간이 저절로 흘러요' : index ? '' : `${byWrist ? '손목을 돌려' : '좌우로 밀어'} 절정에 맞추기`);
        setText(tipEl, '');
        return;
      }
      const speed = SPEEDS[set.speed].name;
      if (wrist.state === 'wait') setText(msgEl, '밴드를 찾는 중');
      else if (mode === 'done') setText(msgEl, `${note}\n집으면 다시`);
      else setText(msgEl, `${note || `${live() ? '손목을 돌려' : '좌우로 밀어'} 시간을 앞뒤로 감고`}\n네 모서리가 모이는 순간 절정에 맞추기\n편하게 두고 집어서 시작`);
      setText(tipEl, `◀ 빠르기 ${speed} ▶ · ${WRIST_TEXT[wrist.state]}`);
    }

    return {
      useWrist,
      enter(signal) {
        document.addEventListener('visibilitychange', () => {
          if (document.hidden && playing()) stop('화면이 꺼져 멈췄어요');
        }, { signal });
        mode = 'ready';
        note = '';
        keyTurn = 0;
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
        if (playing()) {
          if (!byWrist) keyTurn = clamp(keyTurn + dx * KEY_STEP, -TURN_MAX, TURN_MAX);
        } else if (dx) {
          set.speed = clamp(set.speed + dx, 0, SPEEDS.length - 1);
          if (mode === 'done') mode = 'ready';
          note = '';
          save();
        }
        return true;
      },
      frame(now) {
        if (playing()) {
          if (now - frameAt > STALL_MS) stop('화면이 멈춰 중단했어요');
          else if (byWrist !== live()) stop('밴드 연결이 바뀌어 멈췄어요');
          else step(now);
        }
        frameAt = now;
        draw(now);
        texts();
        return playing() ? 0 : IDLE;
      },
    };
  },
};
