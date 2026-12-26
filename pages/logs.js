// 기록: 안경에 저장된 최근 기록을 새것부터 보여 줌. 오류 이름을 그대로 읽어 전달하는 용도

import { logItems, clearLog } from '../log.js?v=12-24-1146';
import { el } from './dom.js?v=12-24-1146';
import { IDLE } from '../loop.js?v=12-24-1146';
import { VERDICT } from './apps-trace.js?v=12-24-1146';

const PER_PAGE = 6; // 한 쪽의 최대 수. 긴 기록이 있으면 화면에 들어가는 만큼만

function fmt(t) {
  return new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

export default {
  className: 'logs-page',
  mount(root) {
    let page = 0;
    let starts = [0]; // 쪽마다 첫 기록의 위치(새것부터). 그린 쪽까지와 그다음 쪽만 앎
    let shown = null; // 마지막으로 그린 기록

    const infoEl = el('span', { className: 'dof-badge' });
    const listEl = el('ol', { className: 'logs-list' });
    const prevBtn = el('button', { type: 'button', text: '◀ 최근', on: { click: () => { page = Math.max(0, page - 1); render(); } } });
    const nextBtn = el('button', { type: 'button', text: '이전 ▶', on: { click: () => { if (page + 1 < starts.length) page += 1; render(); } } });
    const clearBtn = el('button', { type: 'button', text: '지우기', on: { click: () => { clearLog(); page = 0; starts = [0]; render(); } } });

    root.append(
      el('header', { className: 'dof-head' }, el('h1', { text: '기록' }), infoEl),
      listEl,
      el('div', { className: 'buttons logs-actions' }, prevBtn, nextBtn, clearBtn),
    );

    function render() {
      const all = logItems().slice().reverse();
      page = Math.min(page, starts.length - 1);
      while (page > 0 && starts[page] >= all.length) page--;
      const start = starts[page];
      listEl.textContent = '';
      for (const it of all.slice(start, start + PER_PAGE)) {
        listEl.append(el('li', { className: it.k === VERDICT ? 'is-verdict' : null },
          el('span', { className: 'logs-meta', text: `${fmt(it.t)} ${it.k}` }),
          el('span', { className: 'logs-msg', text: it.m }),
        ));
      }
      // 넘치면 뒤의 기록을 다음 쪽으로. 하나만 남으면 그대로
      while (listEl.children.length > 1 && listEl.scrollHeight > listEl.clientHeight) listEl.lastChild.remove();
      const end = start + (all.length ? listEl.children.length : 0);
      starts = [...starts.slice(0, page + 1), ...(end < all.length ? [end] : [])];
      if (!all.length) listEl.append(el('li', {}, el('span', { className: 'logs-msg', text: '기록 없음' })));
      infoEl.textContent = `${all.length}개 · ${page + 1}쪽${end < all.length ? '' : ' · 끝'}`;
      shown = all[0];
    }

    return {
      enter() {
        page = 0;
        starts = [0];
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
