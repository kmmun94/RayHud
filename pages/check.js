// 입력 확인: 숫자 올리기, 고개 각도·원본 값 표시. 축·부호 설정은 고개 맞추기 화면

import { head, HEAD_TEXT } from '../head.js?v=12-23-1722';
import { el } from './dom.js?v=12-23-1722';

export default {
  id: 'check',
  title: '입력 확인',
  className: 'stack',
  mount(root, ctx) {
    let count = 0;

    const countEl = el('div', { id: 'count', className: 'huge', role: 'status' });
    const minusBtn = el('button', { id: 'minus', type: 'button', text: '−1', on: { click: () => count-- } });
    const plusBtn = el('button', { id: 'plus', type: 'button', text: '+1', on: { click: () => count++ } });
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
        countEl.textContent = count;
        infoEl.textContent = `입력 ${ctx.getLastKey()} · ${innerWidth}×${innerHeight}\n`
          + (head.state === 'on'
            ? `좌우 ${head.yaw.toFixed(0)}° · 상하 ${head.pitch.toFixed(0)}°\n${head.source} · ${head.axis}\n원본 ${head.rawText}`
            : HEAD_TEXT[head.state]);
      },
    };
  },
};
