// 곁눈 신호: 색·모양·글자 중 무엇을 가장 빨리 알아채는지 측정

import { el } from './dom.js?v=12-24-1113';

const KINDS = { color: '색', shape: '모양', text: '글자' };
const SIGNAL_MS = 2000;
const REST_MS = 600; // 끝난 직후의 늦은 집기가 다시 시작하지 않게 무시하는 시간

function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export default {
  className: 'stack',
  mount(root) {
    let run = null; // { trials, index, log, shownAt, timer }
    let endedAt = -Infinity;

    const tipEl = el('p', {
      id: 'glance-tip',
      text: '앞을 보다가 아래가 보이면 집기\n파란색 · 동그라미 · "확인"\n\n주황색 · 네모 · "대기"는 무시. 약 1분',
    });
    const signalEl = el('div', { id: 'signal' });

    function stopRun() {
      if (!run) return;
      clearTimeout(run.timer);
      run = null;
      endedAt = performance.now();
      signalEl.className = '';
      signalEl.textContent = '';
      startBtn.hidden = false;
      tipEl.hidden = false;
      startBtn.focus(); // 시작할 때 숨기며 사라진 초점
    }

    function finishRun() {
      const lines = Object.entries(KINDS).map(([kind, name]) => {
        const mine = run.log.filter((t) => t.kind === kind);
        const hits = mine.filter((t) => t.go && t.ms !== null);
        const wrong = mine.filter((t) => t.go === (t.ms === null)).length;
        const mean = hits.length
          ? `${(hits.reduce((s, t) => s + t.ms, 0) / hits.length / 1000).toFixed(2)}초`
          : '-';
        return `${name}  ${mean}  실수 ${wrong}`;
      });
      stopRun();
      tipEl.textContent = lines.join('\n');
    }

    function answer(ms) {
      clearTimeout(run.timer);
      run.log.push({ ...run.trials[run.index], ms });
      run.index++;
      nextSignal();
    }

    function nextSignal() {
      signalEl.className = '';
      signalEl.textContent = '';
      run.shownAt = 0;
      if (run.index >= run.trials.length) return finishRun();
      run.timer = setTimeout(() => {
        const t = run.trials[run.index];
        signalEl.className = `${t.kind} ${t.go ? 'go' : 'no'}`;
        signalEl.textContent = t.kind === 'text' ? (t.go ? '확인' : '대기') : '';
        run.shownAt = performance.now();
        run.timer = setTimeout(() => answer(null), SIGNAL_MS);
      }, 1500 + Math.random() * 2000);
    }

    const startBtn = el('button', {
      id: 'glance-start',
      type: 'button',
      text: '시작',
      on: {
        click: () => {
          if (performance.now() - endedAt < REST_MS) return;
          const trials = Object.keys(KINDS).flatMap((kind) => [true, true, true, false].map((go) => ({ kind, go })));
          run = { trials: shuffled(trials), index: 0, log: [], shownAt: 0, timer: 0 };
          startBtn.hidden = true;
          tipEl.hidden = true;
          nextSignal();
        },
      },
    });

    root.append(tipEl, signalEl, startBtn);
    // 끌기를 켠 안경에서 집기가 Enter 대신 포인터로 들어오는 경우 대비
    root.addEventListener('pointerdown', () => { if (run?.shownAt) answer(performance.now() - run.shownAt); });

    return {
      enter(signal) {
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) stopRun();
        }, { signal });
        endedAt = -Infinity;
        startBtn.focus();
      },
      leave: stopRun,
      key(key) {
        if (!run) return false;
        if (key === 'Enter' && run.shownAt) answer(performance.now() - run.shownAt);
        return true;
      },
    };
  },
};
