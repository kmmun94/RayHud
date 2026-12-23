import { head, startHead, recenter, flipPitch } from './head.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const HEAD_TEXT = {
  off: '고개 조작 꺼짐', wait: '센서 기다리는 중', on: '고개 조작 켜짐',
  denied: '센서 권한 없음', none: '센서 값 없음',
};

/* ---------- 링 메뉴: 고개를 돌린 쪽이 선택되고 집으면 열림 ---------- */
const RING_DEAD = 5;   // 가운데로 치는 각도
const RING_KEEP = 1.5; // 경계에서 선택이 떨리지 않게 두는 여유
let ringPick = 'hub';

function ringTarget() {
  const { yaw, pitch } = head;
  const far = Math.hypot(yaw, pitch);
  if (far < RING_DEAD + (ringPick === 'hub' ? RING_KEEP : -RING_KEEP)) return 'hub';
  const gap = Math.abs(yaw) - Math.abs(pitch);
  const wasSide = ringPick === 'left' || ringPick === 'right';
  const side = ringPick === 'hub' ? gap > 0 : gap > (wasSide ? -RING_KEEP : RING_KEEP);
  if (side) return yaw > 0 ? 'right' : 'left';
  return pitch > 0 ? 'up' : 'down';
}

const ring = {
  enter() { ringPick = 'hub'; $('hub').focus(); },
  frame() {
    $('hub').textContent = head.state === 'on' ? '정면 맞추기' : '고개로 고르기';
    $('ring-state').textContent = HEAD_TEXT[head.state];
    if (head.state !== 'on') return;
    const next = ringTarget();
    // 바뀔 때만 초점을 옮겨, 고개가 멈춰 있으면 밴드로 고른 것이 유지됨
    if (next !== ringPick) $((ringPick = next)).focus();
  },
};
$('hub').addEventListener('click', startHead);

/* ---------- 공간 카드: 고개를 돌려도 카드는 제자리 ---------- */
const PX_PER_DEG = 30; // 600px 화면이 약 20도
const cards = [...document.querySelectorAll('#space .card')].map((el) => ({
  el, yaw: Number(el.dataset.yaw), pitch: Number(el.dataset.pitch),
}));
let look = { yaw: 0, pitch: 0 }; // 방향키로 옮긴 시점

const space = {
  enter() { look = { yaw: 0, pitch: 0 }; recenter(); $('space-center').focus(); },
  key(key) {
    const step = { ArrowLeft: [-22, 0], ArrowRight: [22, 0], ArrowUp: [0, 20], ArrowDown: [0, -20] }[key];
    if (!step) return false;
    look = { yaw: clamp(look.yaw + step[0], -22, 22), pitch: clamp(look.pitch + step[1], 0, 20) };
    return true;
  },
  frame() {
    const now = new Date();
    $('clock').textContent = now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
    $('date').textContent = now.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
    $('weekday').textContent = now.toLocaleDateString('ko-KR', { weekday: 'long' });
    const eye = { yaw: head.yaw + look.yaw, pitch: head.pitch + look.pitch };
    const hidden = { left: false, right: false, up: false };
    for (const c of cards) {
      const x = (c.yaw - eye.yaw) * PX_PER_DEG;
      const y = -(c.pitch - eye.pitch) * PX_PER_DEG;
      c.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      if (x < -300) hidden.left = true;
      if (x > 300) hidden.right = true;
      if (y < -300) hidden.up = true;
    }
    for (const side in hidden) $(`more-${side}`).hidden = !hidden[side];
  },
};
$('space-center').addEventListener('click', () => { look = { yaw: 0, pitch: 0 }; recenter(); });

/* ---------- 고개 다이얼: 집어서 잡고 끄덕여 조절, 천천히 움직이면 정밀 ---------- */
const SLOW = 1.5; // 도/초. 이보다 느리면 흔들림으로 보고 무시
const FAST = 15;  // 도/초. 이보다 빠르면 전체 배율
const GAIN = 4;   // 전체 배율에서 1도당 값
let dial = { value: 50, goal: 73, held: false, pitch: 0, at: 0 };

function dialGain(speed) {
  return speed < SLOW ? 0 : GAIN * clamp(speed / FAST, 0.1, 1);
}
function newGoal() {
  let goal;
  do goal = 5 + Math.floor(Math.random() * 91); while (Math.abs(goal - dial.value) < 20);
  dial.goal = goal;
}
const nod = {
  enter() { dial.held = false; recenter(); $('grab').focus(); },
  key(key) {
    if (key !== 'ArrowUp' && key !== 'ArrowDown') return false;
    if (dial.held) dial.value = clamp(dial.value + (key === 'ArrowUp' ? 1 : -1), 0, 100);
    return true;
  },
  frame(now) {
    const dt = (now - dial.at) / 1000;
    const move = head.pitch - dial.pitch;
    if (dial.held && dt > 0 && dt < 0.2) {
      dial.value = clamp(dial.value + move * dialGain(Math.abs(move) / dt), 0, 100);
    }
    dial.pitch = head.pitch;
    dial.at = now;
    const shown = Math.round(dial.value);
    $('dial-value').textContent = shown;
    $('dial-fill').style.transform = `scaleX(${dial.value / 100})`;
    $('dial-goal').style.left = `${dial.goal}%`;
    $('dial-goal-text').textContent = `목표 ${dial.goal}`;
    $('grab').textContent = dial.held ? '놓기' : '잡기';
    $('nod').classList.toggle('held', dial.held);
  },
};
$('grab').addEventListener('click', () => {
  dial.held = !dial.held;
  if (dial.held) return void ($('nod-tip').textContent = '고개를 끄덕여 조절. 천천히 움직이면 정밀');
  const miss = Math.abs(Math.round(dial.value) - dial.goal);
  $('nod-tip').textContent = miss <= 1 ? '맞춤! 새 목표 시작' : `${miss} 차이. 다시 잡아 조절`;
  if (miss <= 1) newGoal();
});

/* ---------- 곁눈 신호: 색·모양·글자 중 무엇을 가장 빨리 알아채는지 측정 ---------- */
const KINDS = { color: '색', shape: '모양', text: '글자' };
const SIGNAL_MS = 2000;
let run = null; // { trials, index, log, shownAt, timer }

function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
function nextSignal() {
  $('signal').className = '';
  $('signal').textContent = '';
  run.shownAt = 0;
  if (run.index >= run.trials.length) return finishRun();
  run.timer = setTimeout(() => {
    const t = run.trials[run.index];
    $('signal').className = `${t.kind} ${t.go ? 'go' : 'no'}`;
    $('signal').textContent = t.kind === 'text' ? (t.go ? '확인' : '대기') : '';
    run.shownAt = performance.now();
    run.timer = setTimeout(() => answer(null), SIGNAL_MS);
  }, 1500 + Math.random() * 2000);
}
function answer(ms) {
  clearTimeout(run.timer);
  run.log.push({ ...run.trials[run.index], ms });
  run.index++;
  nextSignal();
}
function finishRun() {
  const lines = Object.entries(KINDS).map(([kind, name]) => {
    const mine = run.log.filter((t) => t.kind === kind);
    const hits = mine.filter((t) => t.go && t.ms !== null);
    const wrong = mine.filter((t) => t.go === (t.ms === null)).length;
    const mean = hits.length ? `${(hits.reduce((s, t) => s + t.ms, 0) / hits.length / 1000).toFixed(2)}초` : '-';
    return `${name}  ${mean}  실수 ${wrong}`;
  });
  stopRun();
  $('glance-tip').textContent = lines.join('\n');
}
function stopRun() {
  if (run) clearTimeout(run.timer);
  run = null;
  $('signal').className = '';
  $('signal').textContent = '';
  $('glance-start').hidden = false;
  $('glance-tip').hidden = false;
}
const glance = {
  enter() { $('glance-start').focus(); },
  leave: stopRun,
  key(key) {
    if (!run) return false;
    if (key === 'Enter' && run.shownAt) answer(performance.now() - run.shownAt);
    return true;
  },
};
$('glance-start').addEventListener('click', () => {
  const trials = Object.keys(KINDS).flatMap((kind) => [true, true, true, false].map((go) => ({ kind, go })));
  run = { trials: shuffled(trials), index: 0, log: [], shownAt: 0, timer: 0 };
  $('glance-start').hidden = true;
  $('glance-tip').hidden = true;
  nextSignal();
});

/* ---------- 입력 확인 ---------- */
let count = 0;
let lastKey = '없음';
const check = {
  enter() { $('plus').focus(); },
  frame() {
    $('count').textContent = count;
    $('info').textContent = `입력 ${lastKey} · ${innerWidth}×${innerHeight}\n`
      + (head.state === 'on' ? `좌우 ${head.yaw.toFixed(0)}° · 상하 ${head.pitch.toFixed(0)}°` : HEAD_TEXT[head.state]);
  },
};
$('minus').addEventListener('click', () => count--);
$('plus').addEventListener('click', () => count++);
$('flip').addEventListener('click', flipPitch);

/* ---------- 화면 전환: 주소의 # 뒤가 화면 이름, 뒤로 가기는 브라우저 기록 사용 ---------- */
const views = { ring, space, nod, glance, check };
let current = null;

function show() {
  const name = Object.hasOwn(views, location.hash.slice(1)) ? location.hash.slice(1) : 'ring';
  if (name === current) return;
  views[current]?.leave?.();
  current = name;
  for (const id in views) $(id).hidden = id !== name;
  views[name].enter();
}
for (const el of document.querySelectorAll('[data-open]')) {
  el.addEventListener('click', () => { location.hash = el.dataset.open; });
}
addEventListener('hashchange', show);
addEventListener('keydown', (e) => {
  lastKey = e.key;
  if (views[current].key?.(e.key)) e.preventDefault();
});

function loop(now) {
  views[current].frame?.(now);
  requestAnimationFrame(loop);
}
show();
requestAnimationFrame(loop);
