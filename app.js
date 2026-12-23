// 화면 라우터 및 공용 프레임 루프. 주소의 # 뒤가 화면 이름, 뒤로 가기는 브라우저 기록 사용

import { createRing } from './pages/ring.js';
import { HOME, GROUPS, PAGES } from './pages/index.js';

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

function loop(now) {
  views[current]?.ctrl?.frame?.(now);
  requestAnimationFrame(loop);
}

show();
requestAnimationFrame(loop);
