// 입력 확인: 숫자 올리기, 고개 각도·원본 값 표시. 축·부호 설정은 고개 맞추기 화면

import { head, startHead, HEAD_TEXT } from '../head.js?v=12-23-1741';
import { IDLE } from '../loop.js?v=12-23-1741';
import { el, setText } from './dom.js?v=12-23-1741';

export default {
  id: 'check',
  title: '입력 확인',
  head: true,
  className: 'stack',
  mount(root, ctx) {
    let count = 0;

    function add(n) {
      count += n;
      if (head.state === 'off') startHead(); // 버튼을 처음 누를 때 센서 켜기
    }

    const countEl = el('div', { id: 'count', className: 'huge', role: 'status' });
    const minusBtn = el('button', { id: 'minus', type: 'button', text: '−1', on: { click: () => add(-1) } });
    const plusBtn = el('button', { id: 'plus', type: 'button', text: '+1', on: { click: () => add(1) } });
    const infoEl = el('p', { id: 'info' });

    root.append(
      el('h1', { text: '입력 확인' }),
      countEl,
      el('div', { className: 'buttons' }, minusBtn, plusBtn),
      infoEl,
    );

    return {
      enter() {
        plusBtn.focus();
      },
      frame() {
        setText(countEl, count);
        setText(infoEl, `입력 ${ctx.getLastKey()} · ${innerWidth}×${innerHeight}\n`
          + (head.state === 'on'
            ? `좌우 ${head.yaw.toFixed(0)}° · 상하 ${head.pitch.toFixed(0)}°\n${head.source} · ${head.axis}\n원본 ${head.rawText}`
            : head.state === 'off' ? '버튼을 누르면 고개 센서 켜기' : HEAD_TEXT[head.state]));
        return IDLE;
      },
    };
  },
};
