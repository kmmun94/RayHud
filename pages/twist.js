// 손목 다이얼: 집어서 잡고 손목을 비틀어 조절, 놓기 직전(0.15초 전) 값으로 확정

import { wrist, useWrist, recenterWrist, WRIST_TEXT } from '../wrist.js?v=12-26-1651';
import { IDLE } from '../loop.js?v=12-26-1651';
import { el, setText } from './dom.js?v=12-26-1651';
import { log } from '../log.js?v=12-26-1651';
import { clamp, wrapDeg, prismGain, pickGoal, valueBefore } from './dial.js?v=12-26-1651';

const TWIST_PRISM = {
  slow: 2.5, // 도/초. 이보다 느리면 흔들림으로 보고 무시
  fast: 45,  // 도/초. 이보다 빠르면 전체 배율
  gain: 1.4, // 전체 배율에서 1도당 값
};
const COMMIT_BACK_MS = 150; // 놓으려고 집는 순간의 손목 튐 회피 (약 0.15초 전 값 확정)
const HISTORY_KEEP_MS = 400;
const TIP = '집어서 잡고, 손목을 비틀어 목표에 맞춘 뒤 다시 집기';

export default {
  className: 'stack twist-page',
  mount(root) {
    const dial = {
      value: 50,
      goal: 73,
      held: false,
      roll: 0,
      frame: 0, // roll을 잰 때의 wrist.frameId. 다르면 0점이 바뀐 것
      at: 0,
      history: [],
    };

    const goalText = el('h1', { id: 'twist-goal-text' });
    const stateEl = el('p', { id: 'twist-state', className: 'twist-state', role: 'status' });
    const valueEl = el('div', { id: 'twist-value', className: 'huge' });
    const fillEl = el('div', { id: 'twist-fill', className: 'dial-fill' });
    const goalBar = el('div', { id: 'twist-goal', className: 'dial-goal' });
    const barEl = el('div', { id: 'twist-dial', className: 'dial-track' }, fillEl, goalBar);
    const tipEl = el('p', { id: 'twist-tip', text: TIP });

    const grabBtn = el('button', {
      id: 'twist-grab',
      type: 'button',
      text: '잡기',
      on: {
        click: () => {
          const now = performance.now();
          if (!dial.held) {
            dial.held = true;
            recenterWrist();
            dial.roll = wrist.roll;
            dial.frame = wrist.frameId;
            dial.at = now;
            dial.history = [{ t: now, value: dial.value }];
            log('다이얼', `잡기 · 값 ${Math.round(dial.value)} · ${WRIST_TEXT[wrist.state]}`);
            tipEl.textContent = wrist.state === 'on'
              ? '손목을 비틀어 조절. 천천히 돌리면 정밀'
              : '센서 없음: 위아래 방향키로 조절 후 다시 집기';
            return;
          }
          dial.held = false;
          if (wrist.state === 'on') {
            dial.value = valueBefore(dial.history, now, COMMIT_BACK_MS, dial.value);
          }
          dial.history = [];
          const miss = Math.abs(Math.round(dial.value) - dial.goal);
          log('다이얼', `놓기 · 값 ${Math.round(dial.value)} · 목표 ${dial.goal}`);
          tipEl.textContent = miss <= 1 ? '맞춤! 새 목표 시작' : `${miss} 차이. 다시 잡아 조절`;
          if (miss <= 1) dial.goal = pickGoal(dial.value);
        },
      },
    });

    root.append(
      el('div', { className: 'twist-top' }, goalText, stateEl),
      valueEl,
      barEl,
      tipEl,
      grabBtn,
    );

    // 집기가 버튼이 아닌 곳에 들어와도 잡기·놓기로 처리
    root.addEventListener('click', (e) => {
      if (!e.target.closest('button')) grabBtn.click();
    });

    return {
      useWrist,
      enter() {
        dial.held = false;
        dial.history = [];
        tipEl.textContent = TIP;
        grabBtn.focus();
      },
      leave() {
        dial.held = false;
        dial.history = [];
      },
      key(key) {
        // 초점이 버튼에서 빠졌을 때도 Enter로 잡기·놓기
        if (key === 'Enter' && document.activeElement !== grabBtn) {
          grabBtn.click();
          grabBtn.focus();
          return true;
        }
        if (key !== 'ArrowUp' && key !== 'ArrowDown') return false;
        if (dial.held) {
          dial.value = clamp(dial.value + (key === 'ArrowUp' ? 1 : -1), 0, 100);
          dial.history = [{ t: performance.now(), value: dial.value }];
        }
        return true;
      },
      frame(now) {
        const dt = (now - dial.at) / 1000;
        const move = wrapDeg(wrist.roll - dial.roll);
        // 센서를 다시 열어 0점이 바뀐 순간의 차이는 손목 움직임이 아님
        if (dial.held && wrist.state === 'on' && dial.frame === wrist.frameId && dt > 0 && dt < 0.2) {
          dial.value = clamp(dial.value + move * prismGain(Math.abs(move) / dt, TWIST_PRISM), 0, 100);
          dial.history.push({ t: now, value: dial.value });
          const cutoff = now - HISTORY_KEEP_MS;
          while (dial.history.length > 1 && dial.history[0].t < cutoff) dial.history.shift();
        }
        dial.roll = wrist.roll;
        dial.frame = wrist.frameId;
        dial.at = now;

        setText(valueEl, Math.round(dial.value));
        fillEl.style.transform = `scaleX(${dial.value / 100})`;
        goalBar.style.left = `${dial.goal}%`;
        setText(goalText, `목표 ${dial.goal}`);
        setText(stateEl, wrist.state === 'on'
          ? `${WRIST_TEXT.on} · ${Math.round(wrist.roll)}°`
          : WRIST_TEXT[wrist.state]);
        setText(grabBtn, dial.held ? '놓기' : '잡기');
        root.classList.toggle('held', dial.held);
        return dial.held ? 0 : IDLE;
      },
    };
  },
};
