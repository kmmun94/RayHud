// 연결 시험 안내: 본체와 분리된 conn-test.html로 이동. 외부 접속은 그 페이지에서만 함

import { el } from './dom.js?v=12-23-1741';

const VERSION = new URL(import.meta.url).searchParams.get('v') || '';

export default {
  id: 'conn',
  title: '연결 시험',
  className: 'stack',
  mount(root) {
    const page = new URL('../conn-test.html', import.meta.url);
    const openBtn = el('button', {
      type: 'button',
      text: '시험 페이지 열기',
      on: { click: () => { location.href = `${page.href}?v=${VERSION}`; } },
    });
    root.append(
      el('h1', { text: '연결 시험' }),
      el('p', { text: '안경과 휴대폰이 공개 시험 서버로\n숫자를 주고받는지 확인' }),
      openBtn,
      el('p', { className: 'conn-url', text: `안 열리면 Meta AI 앱에 이 주소를 추가\n${page.host}${page.pathname}` }),
    );
    return { enter() { openBtn.focus(); } };
  },
};
