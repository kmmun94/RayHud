// 화면 라우터 및 공용 프레임 루프. 주소의 # 뒤가 화면 이름, 뒤로 가기는 브라우저 기록 사용

import { createRing } from './pages/ring.js?v=12-23-1714';
import { HOME, GROUPS, PAGES } from './pages/index.js?v=12-23-1714';

const app = document.getElementById('app');
const views = {};
let current = null;
let lastKey = '없음';

function open(id) {
  location.hash = id;
}

const ctx = {
  open,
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

async function checkUpdate() {
  if (!RUNNING) return;
  try {
    const res = await fetch('version.txt', { cache: 'no-store' });
    if (!res.ok) return;
    const next = (await res.text()).trim();
    if (!/^[\w.-]{1,40}$/.test(next) || next === RUNNING) return;
    // 같은 버전으로 이미 다시 불러왔는데도 옛 파일이면 반복하지 않음
    if (new URLSearchParams(location.search).get('v') === next) return;
    location.replace(`${location.pathname}?v=${encodeURIComponent(next)}${location.hash}`);
  } catch { /* 오프라인이면 다음에 다시 */ }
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
