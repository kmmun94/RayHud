// 화면 라우터 및 공용 프레임 루프. 주소의 # 뒤가 화면 이름, 뒤로 가기는 브라우저 기록 사용

import { createRing } from './pages/ring.js?v=12-23-1741';
import { useHead } from './head.js?v=12-23-1741';
import { HOME, GROUPS, PAGES } from './pages/index.js?v=12-23-1741';

const app = document.getElementById('app');
const views = {};
let current = null;
let lastKey = '없음';

function open(id) {
  location.hash = id;
}

const ctx = {
  open,
  checkUpdate,
  getLastKey: () => lastKey,
};

const menus = [
  createRing({ id: 'ring', title: '홈', items: HOME }),
  ...GROUPS.map((g) => createRing({ ...g, items: g.pages, name: g.title })),
];

for (const page of [...menus, ...PAGES]) {
  const root = document.createElement('main');
  root.id = page.id;
  if (page.className) root.className = page.className;
  root.hidden = true;
  app.append(root);
  views[page.id] = {
    root,
    head: page.head,
    ctrl: page.mount(root, ctx),
  };
}

function show() {
  const raw = location.hash.slice(1);
  const name = Object.hasOwn(views, raw) ? raw : 'ring';
  if (name === current) return;
  views[current]?.ctrl?.leave?.();
  current = name;
  for (const id in views) views[id].root.hidden = id !== name;
  useHead(Boolean(views[name].head)); // enter보다 먼저 켜야 화면이 센서를 다시 요청하지 않음
  views[name].ctrl?.enter?.();
}

addEventListener('hashchange', show);
addEventListener('pagehide', () => views[current]?.ctrl?.leave?.());
addEventListener('keydown', (e) => {
  lastKey = e.key;
  if (views[current]?.ctrl?.key?.(e.key, e)) e.preventDefault();
});

// 새 버전 확인. 실행 중인 버전은 app.js 주소의 ?v=, 배포된 버전은 version.txt
const RUNNING = new URL(import.meta.url).searchParams.get('v');
const isMenu = () => current === 'ring' || current?.startsWith('g-');

let checking = false;
let reloading = false;

// 버전에 연도가 없어 반년 이내의 순방향 변화만 새 배포로 봄 (12월 → 1월 포함)
function versionTime(value) {
  const match = /^(\d{2})-(\d{2})-([01]\d|2[0-3])([0-5]\d)$/.exec(value);
  if (!match) return NaN;
  const [, month, day, hour, minute] = match.map(Number);
  const date = new Date(Date.UTC(2000, month - 1, day, hour, minute));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return NaN;
  return date.getTime();
}

async function checkUpdate() {
  const page = views.update.ctrl;
  if (checking || reloading) return;
  if (!RUNNING) return page.render('개발 버전입니다');
  checking = true;
  page.render('확인 중…', '…', true);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch('version.txt?t=' + Date.now(), {
      cache: 'no-store', signal: controller.signal,
    });
    if (!res.ok) return page.render('서버 오류 · 다시 시도하세요');
    const next = (await res.text()).trim();
    const delta = versionTime(next) - versionTime(RUNNING);
    if (!Number.isFinite(delta)) return page.render('잘못된 버전 응답');
    if (next === RUNNING) return page.render('최신 버전입니다', next);
    const year = 366 * 86400000;
    if ((delta + year) % year >= year / 2) return page.render('이전 배포 버전입니다', next);
    const requested = new URLSearchParams(location.search).get('v');
    const advance = (versionTime(next) - versionTime(requested) + year) % year;
    if (advance === 0 || advance >= year / 2) {
      return page.render('적용 대기 중 · 잠시 후 다시 확인하세요', next);
    }
    page.render('새 버전 적용 중…', next, true);
    reloading = true;
    // 수동 확인 때는 두 버전을 읽을 시간을 줌. 그 사이 뒤로 가면 현재 화면을 유지
    setTimeout(() => {
      location.replace(location.pathname + '?v=' + next + location.hash);
    }, current === 'update' ? 1200 : 0);
  } catch {
    page.render('네트워크 오류 · 다시 시도하세요');
  } finally {
    clearTimeout(timer);
    checking = false;
  }
}

checkUpdate();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
setInterval(() => { if (isMenu()) checkUpdate(); }, 60000); // 조작 중인 화면은 건드리지 않음
addEventListener('hashchange', () => { if (isMenu()) checkUpdate(); }); // 메뉴로 돌아올 때도 확인

function loop(now) {
  views[current]?.ctrl?.frame?.(now);
  requestAnimationFrame(loop);
}

show();
requestAnimationFrame(loop);
