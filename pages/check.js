// 입력 확인: 숫자 올리기, 고개 각도·원본 값, 화면 속도 표시. 축·부호 설정은 센서 맞추기 화면

import { head, startHead, HEAD_TEXT } from '../head.js?v=12-26-1651';
import { stats, results } from '../loop.js?v=12-26-1651';
import { el, setText } from './dom.js?v=12-26-1651';

// 드랍은 50ms를 넘긴 프레임 수(loop.js)
const speed = (s) => `${Math.round((s.frames * 1000) / s.ms)}fps · 드랍 ${s.late} · 최대 ${Math.round(s.max)}ms`;

export default {
  head: true,
  className: 'stack',
  mount(root, ctx) {
    let count = 0;
    let shownAt = 0; // 속도를 마지막으로 표시한 시각

    function add(n) {
      count += n;
      if (head.state === 'off') startHead(); // 버튼을 처음 누를 때 센서 켜기
    }

    const countEl = el('div', { id: 'count', className: 'huge', role: 'status' });
    const minusBtn = el('button', { id: 'minus', type: 'button', text: '−1', on: { click: () => add(-1) } });
    const plusBtn = el('button', { id: 'plus', type: 'button', text: '+1', on: { click: () => add(1) } });
    const infoEl = el('p', { id: 'info' });
    const speedEl = el('p', { id: 'speed' });

    root.append(
      el('h1', { text: '입력 확인' }),
      countEl,
      el('div', { className: 'buttons' }, minusBtn, plusBtn),
      infoEl,
      speedEl,
    );

    return {
      enter() {
        shownAt = 0;
        speedEl.textContent = '속도 재는 중';
        plusBtn.focus();
      },
      frame(now) {
        setText(countEl, count);
        setText(infoEl, `입력 ${ctx.getLastKey()} · ${innerWidth}×${innerHeight}\n`
          + (head.state === 'on'
            ? `좌우 ${head.yaw.toFixed(0)}° · 상하 ${head.pitch.toFixed(0)}°\n${head.source} · ${head.axis}\n원본 ${head.rawText}`
            : head.state === 'off' ? '버튼을 누르면 고개 센서 켜기' : HEAD_TEXT[head.state]));
        shownAt ||= now;
        if (now - shownAt >= 1000) {
          shownAt = now;
          const before = [...results].filter(([title]) => title !== '입력 확인').slice(-3).reverse();
          setText(speedEl, [`시작 ${Math.round(stats.start)}ms · 지금 ${speed(stats)}`, ...before.map(([title, s]) => `${title} ${speed(s)}`)].join('\n'));
        }
        return 0; // 화면 속도를 재려고 계속 그림. 이 화면을 보는 동안만
      },
    };
  },
};
