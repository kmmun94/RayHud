// 고개 다이얼: 집어서 잡고 끄덕여 조절, 천천히 움직이면 정밀

import { head, recenter } from '../head.js';
import { el } from './dom.js';

const SLOW = 1.5; // 도/초. 이보다 느리면 흔들림으로 보고 무시
const FAST = 15;  // 도/초. 이보다 빠르면 전체 배율
const GAIN = 4;   // 전체 배율에서 1도당 값
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function dialGain(speed) {
  return speed < SLOW ? 0 : GAIN * clamp(speed / FAST, 0.1, 1);
}

export default {
  id: 'nod',
  title: '고개 다이얼',
  className: 'stack',
  mount(root) {
    const dial = { value: 50, goal: 73, held: false, pitch: 0, at: 0 };

    const goalText = el('h1', { id: 'dial-goal-text' });
    const valueEl = el('div', { id: 'dial-value', className: 'huge' });
    const fillEl = el('div', { id: 'dial-fill' });
    const goalBar = el('div', { id: 'dial-goal' });
    const barEl = el('div', { id: 'dial' }, fillEl, goalBar);
    const tipEl = el('p', { id: 'nod-tip', text: '집어서 잡고, 끄덕여 목표에 맞춘 뒤 다시 집기' });

    function newGoal() {
      let goal;
      do goal = 5 + Math.floor(Math.random() * 91); while (Math.abs(goal - dial.value) < 20);
      dial.goal = goal;
    }

    const grabBtn = el('button', {
      id: 'grab',
      type: 'button',
      text: '잡기',
      on: {
        click: () => {
          dial.held = !dial.held;
          if (dial.held) {
            tipEl.textContent = '고개를 끄덕여 조절. 천천히 움직이면 정밀';
            return;
          }
          const miss = Math.abs(Math.round(dial.value) - dial.goal);
          tipEl.textContent = miss <= 1 ? '맞춤! 새 목표 시작' : `${miss} 차이. 다시 잡아 조절`;
          if (miss <= 1) newGoal();
        },
      },
    });

    root.append(goalText, valueEl, barEl, tipEl, grabBtn);

    return {
      enter() {
        dial.held = false;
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
        if (dial.held && dt > 0 && dt < 0.2) {
          dial.value = clamp(dial.value + move * dialGain(Math.abs(move) / dt), 0, 100);
        }
        dial.pitch = head.pitch;
        dial.at = now;
        valueEl.textContent = Math.round(dial.value);
        fillEl.style.transform = `scaleX(${dial.value / 100})`;
        goalBar.style.left = `${dial.goal}%`;
        goalText.textContent = `목표 ${dial.goal}`;
        grabBtn.textContent = dial.held ? '놓기' : '잡기';
        root.classList.toggle('held', dial.held);
      },
    };
  },
};
