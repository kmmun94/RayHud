// 웹앱 모음 링크 진단: 누름이 어디까지 들어왔는지 기록 화면에 남김.
// 듣기만 하고 입력·초점·이동은 바꾸지 않음. 외부 전송 없음, 주소 대신 앱 id만 기록

import { log, logItems } from '../log.js?v=12-24-1146';

const KIND = '링크';
export const VERDICT = '링크판정';
const NO_CLICK_MS = 500;  // Enter 뒤 클릭이 생기는지 기다리는 시간
const STAY_MS = 5000;     // 클릭 뒤 화면이 그대로인지 확인하는 시간
const FOCUS_MS = 500;     // 들어온 뒤 초점이 자리 잡는 시간

const version = new URL(import.meta.url).searchParams.get('v') || '개발';
const sec = (from) => `${((Date.now() - from) / 1000).toFixed(1)}초`;
const blocked = (e) => (e.defaultPrevented ? '앱이 막음' : '막지 않음');

export function traceApps(root) {
  const open = new Set(); // 결과를 기다리는 클릭
  let lastClick = null;
  let clicks = 0;
  let started = false;
  let returning = false;
  const timers = new Set();

  const visible = () => !root.hidden;

  function later(fn, ms) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  }

  function cancel(signal) {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    returning = signal.reason === 'pagehide';
    if (returning) onHide();
    else if (open.size) verdict('보류: 판정 전에 다른 화면으로 이동');
    open.clear();
    lastClick = null;
  }

  function focusInfo() {
    const node = document.activeElement;
    const link = node?.closest?.('[data-app]')?.dataset.app || null;
    const selected = root.querySelector('.is-selected')?.dataset.app || '없음';
    let name = link;
    if (!name) name = !node || node === document.body ? 'body' : `${node.tagName.toLowerCase()}(${node.textContent.trim().slice(0, 8)})`;
    return { link, lost: name === 'body', text: `초점 ${name} · 테두리 ${selected} · ${link === selected ? '일치' : '불일치'}` };
  }

  const verdict = (text) => log(VERDICT, `${text} · v${version}`);

  function onKey(e) {
    if (e.key !== 'Enter' || e.repeat || !visible()) return;
    const info = focusInfo();
    const before = clicks;
    log(KIND, `Enter 받음 · ${blocked(e)} · ${info.text}`);
    if (!info.link && !info.lost) return; // 분류·페이지 버튼
    later(() => {
      if (clicks !== before) return;
      if (info.lost) verdict(`B: 초점 없음 / 클릭 안 생김 · ${info.text}`);
      else verdict(`C: 초점은 링크 / 클릭 안 생김 · ${info.link} · Enter ${blocked(e)}`);
    }, NO_CLICK_MS);
  }

  function onClick(e) {
    if (!visible()) return;
    clicks += 1;
    const id = e.target.closest?.('a[data-app]')?.dataset.app;
    if (!id) return;
    log(KIND, `클릭 받음 · ${blocked(e)} · ${id}${e.defaultPrevented ? '' : ' · 이동 시도'}`);
    if (e.defaultPrevented) return verdict(`D: 클릭 들어옴 / 앱이 막음 · ${id}`);
    for (const item of open) {
      if (item.id === id) { item.count += 1; return; } // 연달아 눌러도 확인 시각은 미루지 않음
    }
    const item = { id, at: Date.now(), count: 1, hidden: document.hidden };
    open.add(item);
    lastClick = item;
    later(() => {
      if (!open.delete(item)) return;
      if (item.hidden) verdict(`보류: 클릭 들어옴 / 화면이 가려짐 · ${id}`);
      else verdict(`A: 클릭 들어옴 / 이동 안 됨 · ${id} · ${sec(item.at)} 뒤 그대로 · 누름 ${item.count}번`);
    }, STAY_MS);
  }

  const watching = () => visible() || open.size > 0;
  const since = () => (lastClick ? ` · 클릭 ${sec(lastClick.at)} 뒤` : '');

  function onHide() {
    if (!watching()) return;
    log(KIND, `pagehide 떠남${since()}`);
    if (open.size) verdict(`이동: 클릭 들어옴 / 화면 떠남 · ${lastClick.id} · ${sec(lastClick.at)} 뒤`);
  }

  function onVisibility() {
    if (!watching()) return;
    if (document.hidden) for (const item of open) item.hidden = true;
    log(KIND, `${document.hidden ? '화면 숨김' : '화면 다시 보임'}${since()}`);
  }

  function start(signal) {
    // 화면의 다른 처리기보다 나중에 등록해야 막았는지(defaultPrevented)를 끝난 뒤 읽음
    addEventListener('keydown', onKey, { signal });
    addEventListener('click', onClick, { signal });
    addEventListener('beforeunload', () => { if (watching()) log(KIND, `beforeunload 이동 시작${since()}`); }, { signal });
    document.addEventListener('visibilitychange', onVisibility, { signal });
    signal.addEventListener('abort', () => cancel(signal), { once: true });
  }

  return {
    enter(signal) {
      try { trace(signal); } catch { /* 진단이 실패해도 화면은 그대로 동작 */ }
    },
  };

  function trace(signal) {
    start(signal);
    const first = !started;
    let how = returning ? 'pageshow 돌아옴(화면 유지)' : '홈에서';
    returning = false;
    if (first) {
      started = true;
      // 이 문서가 #apps 주소로 열렸으면 홈을 거치지 않은 것
      const nav = performance.getEntriesByType('navigation')[0];
      if (nav && new URL(nav.name).hash === '#apps') {
        how = { reload: '새로고침', back_forward: '뒤로 와서 다시 로드' }[nav.type]
          || (location.search ? '직접 로드(버전 갱신 주소)' : '직접 로드');
      }
      // 판정 없이 끝난 클릭이 있으면 결과를 남기기 전에 앱이 닫힌 것
      const past = logItems().filter((x) => x.k === VERDICT || (x.k === KIND && /^(클릭 받음|지난 클릭)/.test(x.m))).pop();
      if (past?.m.startsWith('클릭 받음')) log(KIND, '지난 클릭은 결과를 남기기 전에 닫힘');
    }
    log(KIND, `들어옴 · ${how} · v${version}`);
    const check = () => later(() => { if (visible()) log(KIND, `들어온 뒤 ${focusInfo().text}`); }, FOCUS_MS);
    if (document.readyState === 'complete') check();
    else addEventListener('load', check, { once: true, signal });
  }
}
