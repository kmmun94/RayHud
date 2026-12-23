// 기록: 안경에 저장된 최근 기록을 새것부터 보여 줌. 오류 이름을 그대로 읽어 전달하는 용도

import { logItems, clearLog } from '../log.js?v=12-23-1741';
import { el } from './dom.js?v=12-23-1741';
import { IDLE } from '../loop.js?v=12-23-1741';
import { VERDICT } from './apps-trace.js?v=12-23-1741';

const PER_PAGE = 6;

function fmt(t) {
  return new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

export default {
  id: 'logs',
  title: '기록',
  className: 'logs-page',
  mount(root) {
    let page = 0;
    let shown = null; // 마지막으로 그린 기록

    const infoEl = el('span', { className: 'dof-badge' });
    const listEl = el('ol', { className: 'logs-list' });
    const prevBtn = el('button', { type: 'button', text: '◀ 최근', on: { click: () => { page = Math.max(0, page - 1); render(); } } });
    const nextBtn = el('button', { type: 'button', text: '이전 ▶', on: { click: () => { page += 1; render(); } } });
    const clearBtn = el('button', { type: 'button', text: '지우기', on: { click: () => { clearLog(); page = 0; render(); } } });

    root.append(
      el('header', { className: 'dof-head' }, el('h1', { text: '기록' }), infoEl),
      listEl,
      el('div', { className: 'buttons logs-actions' }, prevBtn, nextBtn, clearBtn),
    );

    function render() {
      const all = logItems().slice().reverse();
      const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
      page = Math.min(page, pages - 1);
      listEl.textContent = '';
      for (const it of all.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE)) {
        listEl.append(el('li', { className: it.k === VERDICT ? 'is-verdict' : null },
          el('span', { className: 'logs-meta', text: `${fmt(it.t)} ${it.k}` }),
          el('span', { className: 'logs-msg', text: it.m }),
        ));
      }
      if (!all.length) listEl.append(el('li', {}, el('span', { className: 'logs-msg', text: '기록 없음' })));
      infoEl.textContent = `${all.length}개 · ${page + 1}/${pages}`;
      shown = all[0];
    }

    return {
      enter() {
        page = 0;
        render();
        prevBtn.focus();
      },
      frame() {
        if (logItems().at(-1) !== shown) render();
        return IDLE;
      },
    };
  },
};
