// 웹앱 모음: 추천 MRBD 웹앱을 분류별로 골라 원본 HTTPS 주소로 바로 실행

import { el } from './dom.js?v=12-24-1146';
import { traceApps } from './apps-trace.js?v=12-24-1146';

const STORAGE_KEY = 'rayhud.apps.v1';
const PER_PAGE = 4;

const CATEGORIES = [
  { id: 'all', label: '전체' },
  { id: 'util', label: '유틸' },
  { id: 'game', label: '게임' },
  { id: 'sensor', label: '센서' },
];

const CAT_LABEL = {
  util: '유틸',
  game: '게임',
  sensor: '센서',
};

// 허용된 HTTPS 원본 실행 URL만 등록 (선택 전 외부 요청·프록시·iframe 미사용)
const APPS = [
  { id: 'start-here', name: 'Start Here', cat: 'util', desc: '안경 기본 조작 2분 입문 안내', url: 'https://herald.ascents.gg/a/start-here/' },
  { id: 'tilt', name: 'Tilt', cat: 'game', desc: '고개 기울이기로 구슬 굴리는 미로', url: 'https://herald.ascents.gg/a/tilt/' },
  { id: 'theremin', name: 'Theremin', cat: 'sensor', desc: '손목 비틀기·팔 높이로 연주', url: 'https://herald.ascents.gg/a/theremin/' },
  { id: 'anchors', name: 'Anchors', cat: 'sensor', desc: '방위각에 공간 라벨 고정', url: 'https://herald.ascents.gg/a/anchors/' },
  { id: 'stargaze', name: 'Stargaze', cat: 'sensor', desc: '고개 추적 별자리·행성 보기', url: 'https://herald.ascents.gg/a/stargaze/' },
  { id: 'watchlight', name: 'Watchlight', cat: 'util', desc: '안경 화면용 YouTube 시청', url: 'https://herald.ascents.gg/a/watchlight/' },
  { id: 'browse', name: 'Browse', cat: 'util', desc: '한 화면씩 읽는 안경 웹 브라우저', url: 'https://herald.ascents.gg/a/browse/' },
  { id: 'cast', name: 'Cast', cat: 'util', desc: '폰·PC 공유 화면을 렌즈로 보기', url: 'https://herald.ascents.gg/a/cast/' },
  { id: 'overhead', name: 'Overhead', cat: 'sensor', desc: '하늘을 올려다봐 비행기 편명 확인', url: 'https://herald.ascents.gg/a/overhead/' },
  { id: 'maps', name: 'Wayline (Maps)', cat: 'util', desc: '시야 앞에 띄우는 지도·길 안내', url: 'https://herald.ascents.gg/a/maps/' },
  { id: 'cueline', name: 'Cueline', cat: 'util', desc: '핸즈프리 발표용 텔레프롬프터', url: 'https://herald.ascents.gg/a/teleprompter/' },
  { id: 'tools', name: 'Tools', cat: 'util', desc: '계산기·단위·타이머 일상 도구', url: 'https://herald.ascents.gg/a/tools/' },
  { id: 'sensor-debug', name: 'Sensor Debug', cat: 'sensor', desc: '고개 센서·나침반·위치 진단', url: 'https://mrbd-test.vercel.app/' },
  { id: 'beats', name: 'BEATS', cat: 'game', desc: '12패드 드럼·악기 루퍼', url: 'https://beats.familybusiness.studio/' },
  { id: 'my-sketch', name: 'My Sketch', cat: 'sensor', desc: '공중 집기로 네온 스케치 그리기', url: 'https://mysketch.app/' },
  { id: 'pinout-hud', name: 'Pinout HUD', cat: 'util', desc: 'ESP32 핀배열·납땜 참고 HUD', url: 'https://rbm-demos.lnr.io/pinout-hud/' },
  { id: 'cooking-hud', name: 'Cooking HUD', cat: 'util', desc: '단계별 요리·재료 준비 HUD', url: 'https://rbm-demos.lnr.io/cooking-hud/' },
  { id: 'glimmer', name: 'GLIMMER', cat: 'sensor', desc: '주변시 컴패니언 체험', url: 'https://rbm-demos.lnr.io/lr-glimmer/' },
  { id: 'fogfall', name: 'FOGFALL', cat: 'game', desc: '손목 조작 SF 로그라이크', url: 'https://ehartye.github.io/rogue-vision/' },
  { id: 'lvsr', name: 'LVSR', cat: 'game', desc: '실시간 2인 퐁 스타일 게임', url: 'https://lvsr.netlify.app/' },
  { id: 'solitaire', name: 'Solitaire', cat: 'game', desc: '클론다이크 솔리테어 카드 게임', url: 'https://meta.github.io/meta_glasses_webmcp/examples/solitaire/' },
  { id: 'agentic-todo', name: 'Agentic Todo', cat: 'util', desc: '할 일 목록·메모 확인 데모', url: 'https://meta.github.io/meta_glasses_webmcp/examples/todo/' },
  { id: 'bionicrace', name: 'BionicRace', cat: 'game', desc: '손목 조향 네온 레이싱 게임', url: 'https://www.hmz.swiss/bionicrace/' },
  { id: 'paper-vault', name: 'Paper Vault', cat: 'game', desc: '뉴럴 밴드 조작 종이 퍼즐 박스', url: 'https://pavlo-stijn.dev/paper-vault/' },
];

function safeHttpsUrl(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (parsed && typeof parsed === 'object') return parsed;
  } catch { /* 저장소를 못 쓰면 기본값 */ }
  return {};
}

function saveState(st) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
  } catch { /* 무시 */ }
}

export default {
  className: 'apps-page',
  mount(root) {
    const saved = loadState();
    let cat = CATEGORIES.some((c) => c.id === saved.cat) ? saved.cat : 'all';
    let selectedId = APPS.some((a) => a.id === saved.id) ? saved.id : APPS[0].id;
    let page = Number.isInteger(saved.page) && saved.page >= 0 ? saved.page : 0;

    const badgeEl = el('span', { id: 'apps-badge', className: 'dof-badge' });
    const catsWrap = el('div', { className: 'apps-cats', role: 'group', 'aria-label': '분류' });
    const listWrap = el('div', { id: 'apps-list', className: 'apps-list' });
    const metaEl = el('p', { id: 'apps-meta', className: 'apps-meta' });
    const pageInfoEl = el('span', { id: 'apps-page-info', className: 'apps-page-info' });

    const catButtons = new Map();
    for (const c of CATEGORIES) {
      const btn = el('button', {
        className: 'apps-cat',
        type: 'button',
        dataset: { cat: c.id },
        text: c.label,
        on: {
          click: () => {
            if (cat === c.id) return;
            cat = c.id;
            page = 0;
            const list = filtered();
            if (list.length) selectedId = list[0].id;
            persist();
            render(true);
          },
        },
      });
      catButtons.set(c.id, btn);
      catsWrap.append(btn);
    }

    // 쪽 버튼은 초점을 그대로 둠. 넘길 쪽이 없으면 disabled 대신 aria-disabled(초점이 사라지지 않게)
    const pageClick = (delta) => (e) => {
      if (e.currentTarget.getAttribute('aria-disabled') === 'true') return;
      movePage(delta, false);
    };
    const prevBtn = el('button', {
      id: 'apps-prev',
      type: 'button',
      text: '◀ 이전',
      on: { click: pageClick(-1) },
    });
    const nextBtn = el('button', {
      id: 'apps-next',
      type: 'button',
      text: '다음 ▶',
      on: { click: pageClick(1) },
    });

    root.append(
      el('header', { className: 'dof-head' }, el('h1', { text: '웹앱 모음' }), badgeEl),
      catsWrap,
      listWrap,
      metaEl,
      el('div', { className: 'apps-pager' }, prevBtn, pageInfoEl, nextBtn),
    );

    function filtered() {
      return cat === 'all' ? APPS : APPS.filter((a) => a.cat === cat);
    }

    function persist() {
      saveState({ cat, id: selectedId, page });
    }

    function updateMeta(app) {
      if (!app) {
        metaEl.textContent = '표시할 앱이 없음';
        return;
      }
      metaEl.textContent = `${app.url}\n안 열리면 Meta AI 앱에서 이 주소를 바로가기로 추가`;
    }

    function movePage(delta, focusSelected = true) {
      const list = filtered();
      const totalPages = Math.max(1, Math.ceil(list.length / PER_PAGE));
      page = (page + delta + totalPages) % totalPages;
      const slice = list.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
      if (slice.length) selectedId = slice[0].id;
      persist();
      render(focusSelected);
    }

    function selectItem(app, linkEl) {
      selectedId = app.id;
      persist();
      for (const node of listWrap.children) {
        const active = node === linkEl;
        node.classList.toggle('is-selected', active);
        if (active) node.setAttribute('aria-current', 'true');
        else node.removeAttribute('aria-current');
      }
      updateMeta(app);
    }

    function render(focusSelected = false) {
      const list = filtered();
      const totalPages = Math.max(1, Math.ceil(list.length / PER_PAGE));

      // 저장된 선택 항목이 현재 목록에 있으면 해당 페이지로 맞춤
      const selIdx = list.findIndex((a) => a.id === selectedId);
      if (selIdx >= 0) {
        page = Math.floor(selIdx / PER_PAGE);
      } else if (page >= totalPages) {
        page = 0;
        if (list.length) selectedId = list[0].id;
      }

      for (const [id, btn] of catButtons) {
        const on = id === cat;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      }

      listWrap.textContent = '';
      const start = page * PER_PAGE;
      const slice = list.slice(start, start + PER_PAGE);
      let focusNode = null;

      for (const app of slice) {
        const href = safeHttpsUrl(app.url);
        if (!href) continue;
        const isSel = app.id === selectedId;
        const link = el('a', {
          className: isSel ? 'app-item is-selected' : 'app-item',
          href,
          rel: 'noopener noreferrer',
          dataset: { app: app.id },
          'aria-current': isSel ? 'true' : null,
          on: {
            focus: () => selectItem(app, link),
            pointerenter: () => selectItem(app, link),
            click: (e) => {
              if (!safeHttpsUrl(link.href)) {
                e.preventDefault();
                return;
              }
              selectItem(app, link);
            },
          },
        },
          el('span', { className: 'app-top' },
            el('span', { className: 'app-name', text: app.name }),
            el('span', { className: 'app-tag', text: CAT_LABEL[app.cat] }),
          ),
          el('span', { className: 'app-desc', text: app.desc }),
        );
        if (isSel) focusNode = link;
        listWrap.append(link);
      }

      const activeApp = slice.find((a) => a.id === selectedId) || slice[0] || null;
      if (activeApp) selectedId = activeApp.id;
      updateMeta(activeApp);

      badgeEl.textContent = `${list.length}개`;
      pageInfoEl.textContent = `${page + 1} / ${totalPages}`;
      prevBtn.setAttribute('aria-disabled', String(totalPages <= 1));
      nextBtn.setAttribute('aria-disabled', String(totalPages <= 1));

      if (focusSelected) {
        (focusNode || listWrap.firstElementChild || catButtons.get(cat))?.focus();
      }
    }

    render(false);
    const trace = traceApps(root);

    return {
      enter(signal) {
        render(true);
        trace.enter(signal);
      },
      key(key) {
        if (key === 'PageDown' || key === ']') {
          movePage(1);
          return true;
        }
        if (key === 'PageUp' || key === '[') {
          movePage(-1);
          return true;
        }
        return false;
      },
    };
  },
};
