// 입력 확인: 숫자 올리기, 고개 각도 표시, 상하 반전

import { head, flipPitch, HEAD_TEXT } from '../head.js';
import { el } from './dom.js';

export default {
  id: 'check',
  title: '입력 확인',
  className: 'stack',
  mount(root, ctx) {
    let count = 0;

    const countEl = el('div', { id: 'count', className: 'huge', role: 'status' });
    const minusBtn = el('button', { id: 'minus', type: 'button', text: '−1', on: { click: () => count-- } });
    const plusBtn = el('button', { id: 'plus', type: 'button', text: '+1', on: { click: () => count++ } });
    const flipBtn = el('button', { id: 'flip', type: 'button', text: '상하 반전', on: { click: flipPitch } });
    const infoEl = el('p', { id: 'info' });

    root.append(
      el('h1', { text: '입력 확인' }),
      countEl,
      el('div', { className: 'buttons' }, minusBtn, plusBtn, flipBtn),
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
            ? `좌우 ${head.yaw.toFixed(0)}° · 상하 ${head.pitch.toFixed(0)}°`
            : HEAD_TEXT[head.state]);
      },
    };
  },
};
