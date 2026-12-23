// 입력 확인: 숫자 올리기, 고개 각도 표시, 상하 반전

import { head, flipPitch, swapAxis, swapSource, HEAD_TEXT } from '../head.js?v=12-23d';
import { el } from './dom.js?v=12-23d';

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
    const swapBtn = el('button', { id: 'swap-axis', type: 'button', text: '앞뒤 축', on: { click: swapAxis } });
    const sourceBtn = el('button', { id: 'swap-source', type: 'button', text: '센서 바꾸기', on: { click: swapSource } });
    const infoEl = el('p', { id: 'info' });

    root.append(
      el('h1', { text: '입력 확인' }),
      countEl,
      el('div', { className: 'buttons' }, minusBtn, plusBtn),
      el('div', { className: 'buttons' }, flipBtn, swapBtn, sourceBtn),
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
