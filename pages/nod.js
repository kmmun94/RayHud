// 고개 다이얼: 집어서 잡고 끄덕여 조절, 천천히 움직이면 정밀

import { head, startHead, recenter, HEAD_TEXT } from '../head.js?v=12-26-1651';
import { IDLE } from '../loop.js?v=12-26-1651';
import { el, setText } from './dom.js?v=12-26-1651';
import { clamp, prismGain, pickGoal } from './dial.js?v=12-26-1651';

const NOD_PRISM = {
  slow: 1.5, // 도/초. 이보다 느리면 흔들림으로 보고 무시
  fast: 15,  // 도/초. 이보다 빠르면 전체 배율
  gain: 4,   // 전체 배율에서 1도당 값
};
const TIP = '집어서 잡고, 끄덕여 목표에 맞춘 뒤 다시 집기';

export default {
  head: true,
  className: 'stack',
  mount(root) {
    const dial = { value: 50, goal: 73, held: false, pitch: 0, frame: 0, at: 0 };
    let tip = TIP;

    const goalText = el('h1', { id: 'dial-goal-text' });
    const valueEl = el('div', { id: 'dial-value', className: 'huge' });
    const fillEl = el('div', { id: 'dial-fill', className: 'dial-fill' });
    const goalBar = el('div', { id: 'dial-goal', className: 'dial-goal' });
    const barEl = el('div', { id: 'dial', className: 'dial-track' }, fillEl, goalBar);
    const tipEl = el('p', { id: 'nod-tip' });

    const grabBtn = el('button', {
      id: 'grab',
      type: 'button',
      text: '잡기',
      on: {
        click: () => {
          // 처음 잡을 때 센서 켜기. 거부됐거나 값이 없었으면 잡을 때마다 다시 요청
          if (head.state !== 'on' && head.state !== 'wait') startHead();
          dial.held = !dial.held;
          if (dial.held) {
            tip = '고개를 끄덕여 조절. 천천히 움직이면 정밀';
            return;
          }
          const miss = Math.abs(Math.round(dial.value) - dial.goal);
          tip = miss <= 1 ? '맞춤! 새 목표 시작' : `${miss} 차이. 다시 잡아 조절`;
          if (miss <= 1) dial.goal = pickGoal(dial.value);
        },
      },
    });

    root.append(goalText, valueEl, barEl, tipEl, grabBtn);

    return {
      enter() {
        dial.held = false;
        tip = TIP;
        recenter();
        grabBtn.focus();
      },
      key(key) {
        if (key !== 'ArrowUp' && key !== 'ArrowDown') return false;
        if (dial.held) dial.value = clamp(dial.value + (key === 'ArrowUp' ? 1 : -1), 0, 100);
        return true;
      },
      frame(now) {
        const dt = (now - dial.at) / 1000;
        const move = head.pitch - dial.pitch;
        // 센서 기준이 바뀐 순간의 차이는 고개 움직임이 아님
        if (dial.held && dial.frame === head.frameId && dt > 0 && dt < 0.2) {
          dial.value = clamp(dial.value + move * prismGain(Math.abs(move) / dt, NOD_PRISM), 0, 100);
        }
        dial.pitch = head.pitch;
        dial.frame = head.frameId;
        dial.at = now;
        setText(valueEl, Math.round(dial.value));
        fillEl.style.transform = `scaleX(${dial.value / 100})`;
        goalBar.style.left = `${dial.goal}%`;
        setText(goalText, `목표 ${dial.goal}`);
        // 센서를 못 쓰면 이유와 밀어서 조절하는 방법
        const noHead = head.state === 'denied' || head.state === 'none';
        setText(tipEl, noHead ? `${HEAD_TEXT[head.state]} · 잡은 채 위아래로 밀어 조절` : tip);
        setText(grabBtn, dial.held ? '놓기' : '잡기');
        root.classList.toggle('held', dial.held);
        return dial.held ? 0 : IDLE;
      },
    };
  },
};
