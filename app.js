// 화면 라우터. 주소의 # 뒤가 화면 이름, 뒤로 가기는 브라우저 기록 사용

import { createRing } from './pages/ring.js?v=12-26-1651';
import { setDraw } from './loop.js?v=12-26-1651';
import { log } from './log.js?v=12-26-1651';
import { el } from './pages/dom.js?v=12-26-1651';
import { useHead } from './head.js?v=12-26-1651';
import { HOME, GROUPS, PAGES } from './pages/index.js?v=12-26-1651';

const SLOW_MS = 200; // 이보다 빨리 불러오면 안내 없이 바로 바꿈
const STUCK_MS = 10000; // 응답이 이만큼 멈추면 다시 시도 화면
// 실행 중인 버전은 app.js 주소의 ?v=, 배포된 버전은 version.txt
const RUNNING = new URL(import.meta.url).searchParams.get('v');
const app = document.getElementById('app');
app.textContent = ''; // 앱을 못 불러왔을 때만 보이는 index.html의 안내
const views = {};
let current = null; // 보이는 화면
let lifetime = null; // 현재 화면의 이벤트와 비동기 작업을 한 번에 정리
let wanted = null;  // 주소가 가리키는 화면. 불러오는 동안에는 current와 다름
let navigation = null; // 새 주소로 바뀌면 이전 불러오기 안내와 재시도 요청 취소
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
const pages = new Map([...menus, ...PAGES].map((page) => [page.id, page]));

function mount(id, page) {
  const root = document.createElement('main');
  root.id = `page-${id}`; // 주소의 #과 같은 id면 브라우저가 그 요소를 찾아가며 초점을 풂
  if (page.className) root.className = page.className;
  root.hidden = true;
  const ctrl = page.mount(root, ctx);
  app.append(root);
  views[id] = { root, head: page.head, ctrl };
}

const pageUrl = (id) => `./pages/${id}.js${RUNNING ? `?v=${RUNNING}` : ''}`;

// 화면 파일은 처음 열 때 불러옴. 메뉴는 이미 있으므로 바로 만듦
async function load(id, signal) {
  const { default: page } = await import(pageUrl(id));
  if (signal.aborted) return; // import 자체는 취소할 수 없어 화면 생성 전에 확인
  // GitHub Pages는 ?v=를 무시하고 최신 파일을 줌. 실행 중에 새 버전이 배포됐으면 옛 파일과 섞어 쓰지 않음
  if (globalThis.rayhudBuilds.size > 1) throw new Error('mixed');
  if (!views[id]) mount(id, page);
}

async function show() {
  const raw = location.hash.slice(1);
  const name = pages.has(raw) ? raw : 'ring';
  if (name === wanted) return;
  wanted = name;
  if (reloading && !canApply()) holdUpdate(); // 새 버전으로 옮겨 가기 전에 화면을 열었으면 그 화면을 유지
  navigation?.abort();
  navigation = new AbortController();
  const { signal } = navigation;
  if (!views[name] && pages.get(name).mount) mount(name, pages.get(name));
  if (!views[name]) {
    const slow = setTimeout(() => showLoading('불러오는 중…'), SLOW_MS);
    // import는 취소할 수 없어 기다리는 동안 다시 시도를 보여 줌. 늦게라도 받으면 그 화면을 엶
    const stuck = setTimeout(() => {
      log('화면', `${name} 불러오기 응답 없음`);
      showLoading('응답이 없음', true);
    }, STUCK_MS);
    const cancel = () => {
      clearTimeout(slow);
      clearTimeout(stuck);
    };
    signal.addEventListener('abort', cancel, { once: true });
    let error = null;
    try { await load(name, signal); } catch (err) { error = err; }
    cancel();
    signal.removeEventListener('abort', cancel);
    if (signal.aborted) return;
    if (error) return failLoading(name, error);
  }
  enter(name);
}

// 손목 모듈은 필요한 화면이 불러옴. 시작·중지는 한곳에서 짝을 맞춤
function leave(reason = 'route') {
  if (!lifetime) return;
  lifetime.abort(reason);
  lifetime = null;
  const ctrl = views[current]?.ctrl;
  ctrl?.useWrist?.(false);
  ctrl?.leave?.();
}

function enter(name) {
  if (name === current) return;
  leave();
  current = name;
  for (const id in views) views[id].root.hidden = id !== name;
  lifetime = new AbortController();
  useHead(Boolean(views[name].head)); // enter보다 먼저 켜야 화면이 센서를 다시 요청하지 않음
  views[name].ctrl?.useWrist?.(true);
  try {
    views[name].ctrl?.enter?.(lifetime.signal);
  } finally {
    setDraw(views[name].ctrl?.frame, pages.get(name)?.title); // enter에서 난 오류는 log.js가 기록하고, 그림은 새 화면으로
  }
}

// 불러오기가 늦거나 실패했을 때만 보이는 화면
const loadTitle = el('h1');
const loadText = el('p', { role: 'status' });
const loadRetry = el('button', { type: 'button', text: '다시 시도', on: { click: retryLoading } });
mount('load', { className: 'stack', mount: (root) => void root.append(loadTitle, loadText, loadRetry) });

function showLoading(text, retry = false) {
  loadTitle.textContent = pages.get(wanted).title;
  loadText.textContent = text;
  loadRetry.hidden = !retry;
  enter('load');
  if (retry) loadRetry.focus();
}

function failLoading(name, err) {
  const mixed = err.message === 'mixed';
  log('화면', `${name} 불러오기 실패 · ${mixed ? '버전 섞임' : err.name}`);
  showLoading(mixed ? '새 버전과 파일이 섞임' : '화면을 불러오지 못함', true);
  checkUpdate(); // 새 버전이 있으면 주소를 유지한 채 바로 옮겨 감
}

// 실패한 모듈은 다시 import해도 그대로일 수 있어 앱을 새로 엶.
// 먼저 파일을 캐시 없이 받아, 연결이 없을 때 앱이 닫히거나 섞인 파일을 다시 쓰지 않게 함
async function retryLoading() {
  const id = wanted;
  if (!id || loadRetry.hidden) return;
  const { signal } = navigation;
  showLoading('다시 받는 중…');
  const files = performance.getEntriesByType('resource').map((e) => e.name).filter((url) => /\.js(\?|$)/.test(url));
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timer = setTimeout(cancel, 10000);
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const all = await Promise.all([...new Set([...files, new URL(pageUrl(id), import.meta.url).href])]
      .map((url) => fetch(url, { cache: 'reload', signal: controller.signal })));
    if (!all.every((res) => res.ok)) throw new Error('status');
    if (!signal.aborted && current === 'load') location.reload(); // 멈췄던 화면 파일이 그사이 왔으면 그 화면을 씀
  } catch {
    cancel();
    if (!signal.aborted && current === 'load') showLoading('연결을 확인하고 다시 시도하세요', true);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

addEventListener('hashchange', show);
addEventListener('pagehide', () => {
  navigation?.abort();
  leave('pagehide');
  current = wanted = null;
  setDraw(null);
});
// 이전 페이지 복원 때도 현재 주소의 화면만 새 신호로 다시 시작
addEventListener('pageshow', (e) => { if (e.persisted) show(); });
addEventListener('keydown', (e) => {
  lastKey = e.key;
  if (views[current]?.ctrl?.key?.(e.key, e)) e.preventDefault();
});

// 새 버전 확인. 쓰던 화면을 처음으로 돌려놓지 않게 메뉴나 버전 확인 화면에서만 적용.
// 그 밖에서는 결과를 버리고, 메뉴로 돌아올 때 다시 확인해 적용
const isMenu = () => wanted === 'ring' || wanted?.startsWith('g-'); // 화면을 불러오는 중이면 메뉴로 보지 않음
// 화면을 불러오지 못했을 때는 쓰던 화면이 없고, 파일이 섞였으면 새 버전으로 옮겨야 열림
const canApply = () => isMenu() || wanted === 'update' || (current === 'load' && !loadRetry.hidden);

const CACHE_MS = 11 * 60000; // GitHub Pages 캐시 10분이 지난 뒤
let checking = false;
let reloading = false;
let applyTimer = 0;
let updateStatus = [];

// 버전 확인 화면은 아직 안 불러왔을 수 있어 마지막 상태를 보관
function report(...status) {
  updateStatus = status;
  views.update?.ctrl.render(...status);
}

// 버전에 연도가 없어 반년 이내의 순방향 변화만 새 배포로 봄 (12월 → 1월 포함)
function versionTime(value) {
  const match = /^(\d{2})-(\d{2})-([01]\d|2[0-3])([0-5]\d)$/.exec(value);
  if (!match) return NaN;
  const [, month, day, hour, minute] = match.map(Number);
  const date = new Date(Date.UTC(2000, month - 1, day, hour, minute));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return NaN;
  return date.getTime();
}

function holdUpdate() {
  clearTimeout(applyTimer);
  window.stop(); // 이미 시작한 이동 취소
  reloading = false;
  report('새 버전 있음 · 메뉴로 돌아가면 적용', updateStatus[1]); // 적용 중에 받은 배포 버전
}

function applyUpdate(next, again) {
  reloading = true;
  // 수동 확인 때는 두 버전을 읽을 시간을 줌
  applyTimer = setTimeout(() => {
    applyTimer = setTimeout(() => { reloading = false; }, 20000); // 이동하지 못했으면 다음 확인 때 다시
    if (again) location.reload(); // 주소가 같으면 replace로는 다시 받지 않음
    else location.replace(location.pathname + '?v=' + next + location.hash);
  }, current === 'update' ? 1200 : 0);
}

async function checkUpdate() {
  if (checking || reloading) return report(...updateStatus);
  if (!RUNNING) return report('개발 버전입니다');
  checking = true;
  report('확인 중…', '…', true);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch('version.txt?t=' + Date.now(), {
      cache: 'no-store', signal: controller.signal,
    });
    if (!res.ok) return report('서버 오류 · 다시 시도하세요');
    const next = (await res.text()).trim();
    const delta = versionTime(next) - versionTime(RUNNING);
    if (!Number.isFinite(delta)) return report('잘못된 버전 응답');
    if (next === RUNNING) return report('최신 버전입니다', next);
    const year = 366 * 86400000;
    if ((delta + year) % year >= year / 2) return report('이전 배포 버전입니다', next);
    const requested = new URLSearchParams(location.search).get('v');
    const advance = (versionTime(next) - versionTime(requested) + year) % year;
    const again = advance === 0 || advance >= year / 2;
    if (again && performance.now() < CACHE_MS) {
      return report('적용 대기 중 · 잠시 후 다시 확인하세요', next);
    }
    if (!canApply()) return report('새 버전 있음 · 메뉴로 돌아가면 적용', next);
    report('새 버전 적용 중…', next, true);
    applyUpdate(next, again);
  } catch {
    report('네트워크 오류 · 다시 시도하세요');
  } finally {
    clearTimeout(timer);
    checking = false;
  }
}

checkUpdate();
document.addEventListener('visibilitychange', () => { if (!document.hidden && canApply()) checkUpdate(); });
setInterval(() => { if (isMenu()) checkUpdate(); }, 60000); // 조작 중인 화면은 건드리지 않음
addEventListener('hashchange', () => { if (isMenu()) checkUpdate(); }); // 메뉴로 돌아올 때도 확인

show();
