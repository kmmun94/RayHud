// 고개 답장: 잠깐 뜨는 예시 질문에 끄덕임(예)·가로젓기(아니오)로 답하기

import { head, startHead, recenter, HEAD_TEXT } from '../head.js?v=12-26-1651';
import { IDLE } from '../loop.js?v=12-26-1651';
import { el, setText } from './dom.js?v=12-26-1651';
import { log } from '../log.js?v=12-26-1651';

const SHOW_MS = 6000;   // 질문 표시 시간 (이후 저절로 사라지며 "답 없음")
const GRACE_MS = 350;   // 뜬 직후 판정 무시 시간
const WINDOW_MS = 900;  // 최근 0.9초 구간으로 움직임 판정
const MIN_SPAN = 10;    // 도. 최소 움직임 폭
const TURN_STEP = 5;    // 도. 방향 전환으로 인정할 최소 변화폭
const MIN_TURNS = 2;    // 최소 방향 전환 횟수 (한 번 돌려 보기 배제)
const DOMINANCE = 1.6;  // 주 축 폭이 다른 축의 이 배수 이상일 때만 인정

const QUESTIONS = [
  '불을 끌까요?',
  '타이머를 멈출까요?',
  '일정 알림을 닫을까요?',
  '음악을 켤까요?',
];

// 상하 반전 설정과 무관하게 동작하도록 부호가 아닌 폭(span)과 방향 전환 횟수(turns)만 계산
function axisMotion(samples, key) {
  if (samples.length < 3) return { span: 0, turns: 0 };
  let min = Infinity;
  let max = -Infinity;
  let dir = 0;
  let extreme = samples[0][key];
  let turns = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i][key];
    if (v < min) min = v;
    if (v > max) max = v;
    if (dir === 0) {
      if (v - extreme >= TURN_STEP) { dir = 1; extreme = v; }
      else if (extreme - v >= TURN_STEP) { dir = -1; extreme = v; }
    } else if (dir === 1) {
      if (v > extreme) extreme = v;
      else if (extreme - v >= TURN_STEP) { dir = -1; extreme = v; turns++; }
    } else {
      if (v < extreme) extreme = v;
      else if (v - extreme >= TURN_STEP) { dir = 1; extreme = v; turns++; }
    }
  }
  return { span: max - min, turns };
}

function detectReply(samples) {
  const pitch = axisMotion(samples, 'pitch');
  const yaw = axisMotion(samples, 'yaw');
  if (pitch.span >= MIN_SPAN && pitch.turns >= MIN_TURNS && pitch.span >= yaw.span * DOMINANCE) {
    return 'yes';
  }
  if (yaw.span >= MIN_SPAN && yaw.turns >= MIN_TURNS && yaw.span >= pitch.span * DOMINANCE) {
    return 'no';
  }
  return null;
}

export default {
  head: true,
  className: 'alert-page',
  mount(root) {
    let qIdx = 0;
    let prompt = null; // { text, shownAt }
    let samples = [];
    let sampleFrame = 0; // samples를 모은 head.frameId. 다르면 기준이 바뀐 것

    const badgeEl = el('span', { id: 'alert-state', className: 'dof-badge', text: HEAD_TEXT[head.state] });

    const qTextEl = el('p', { id: 'alert-question', className: 'alert-question' });
    const barFillEl = el('div', { id: 'alert-bar-fill', className: 'alert-bar-fill' });
    const promptTipEl = el('p', { className: 'alert-guide', text: '끄덕임 예 · 가로젓기 아니오' });
    const promptCard = el('section', { id: 'alert-card', className: 'alert-card', hidden: true },
      qTextEl,
      el('div', { className: 'alert-bar' }, barFillEl),
      promptTipEl,
    );

    const resQEl = el('p', { id: 'alert-last-q', className: 'alert-last-q', text: '질문 대기 중' });
    const resValEl = el('div', { id: 'alert-result', className: 'alert-result', role: 'status', text: '대기' });
    const resSubEl = el('p', { id: 'alert-result-sub', className: 'alert-sub', text: '예시 질문을 띄워 고개나 버튼으로 답하기' });
    const resultCard = el('section', { id: 'alert-idle', className: 'alert-idle' },
      resQEl,
      resValEl,
      resSubEl,
    );

    function finish(answer, via) {
      if (!prompt) return;
      const asked = prompt.text;
      prompt = null;
      samples = [];
      promptCard.hidden = true;
      resultCard.hidden = false;
      yesBtn.hidden = true;
      noBtn.hidden = true;
      nextBtn.hidden = false;
      resQEl.textContent = asked;
      if (answer === 'yes') {
        resValEl.textContent = '예';
        resValEl.className = 'alert-result is-yes';
        resSubEl.textContent = via === 'head' ? '끄덕임으로 답함' : '버튼으로 답함';
      } else if (answer === 'no') {
        resValEl.textContent = '아니오';
        resValEl.className = 'alert-result is-no';
        resSubEl.textContent = via === 'head' ? '가로젓기로 답함' : '버튼으로 답함';
      } else {
        resValEl.textContent = '답 없음';
        resValEl.className = 'alert-result is-none';
        resSubEl.textContent = '시간이 지나 질문이 사라짐';
      }
      nextBtn.focus();
    }

    function showPrompt(now = performance.now()) {
      const text = QUESTIONS[qIdx % QUESTIONS.length];
      qIdx++;
      prompt = { text, shownAt: now };
      samples = [];
      qTextEl.textContent = text;
      barFillEl.style.transform = 'scaleX(1)';
      promptCard.hidden = false;
      resultCard.hidden = true;
      yesBtn.hidden = false;
      noBtn.hidden = false;
      nextBtn.hidden = true;
      yesBtn.focus();
    }

    const yesBtn = el('button', {
      id: 'alert-yes',
      type: 'button',
      text: '예',
      hidden: true,
      on: { click: () => finish('yes', 'button') },
    });
    const noBtn = el('button', {
      id: 'alert-no',
      type: 'button',
      text: '아니오',
      hidden: true,
      on: { click: () => finish('no', 'button') },
    });
    const nextBtn = el('button', {
      id: 'alert-next',
      type: 'button',
      text: '예시 질문 띄우기',
      on: { click: () => showPrompt() },
    });
    const headBtn = el('button', {
      id: 'alert-head',
      type: 'button',
      text: '고개 켜기',
      on: { click: startHead },
    });

    root.append(
      el('header', { className: 'dof-head' }, el('h1', { text: '고개 답장' }), badgeEl),
      promptCard,
      resultCard,
      el('div', { className: 'buttons alert-actions' }, yesBtn, noBtn, nextBtn, headBtn),
    );

    return {
      enter() {
        if (head.state === 'on') {
          recenter();
        } else if (head.state === 'off' && 'DeviceOrientationEvent' in window && !DeviceOrientationEvent.requestPermission) {
          startHead();
        }
        showPrompt(performance.now());
      },
      leave() {
        prompt = null;
        samples = [];
      },
      frame(now) {
        setText(badgeEl, HEAD_TEXT[head.state]);
        const on = head.state === 'on';
        const focused = document.activeElement === headBtn;
        headBtn.hidden = on;
        if (on && focused) (prompt ? yesBtn : nextBtn).focus(); // 숨기면 초점이 사라짐
        if (!prompt) return IDLE;

        // 고개로 답할 수 있게 된 뒤부터 6초를 셈. 센서를 못 쓰면 버튼으로 답하므로 바로 셈
        const waiting = head.state === 'off' || head.state === 'wait';
        setText(promptTipEl, waiting ? '고개 센서가 켜지면 시작 · 버튼으로도 답하기' : '끄덕임 예 · 가로젓기 아니오');
        if (waiting) {
          prompt.shownAt = now;
          samples = [];
          barFillEl.style.transform = 'scaleX(1)';
          return IDLE;
        }

        const elapsed = now - prompt.shownAt;
        const left = Math.max(0, 1 - elapsed / SHOW_MS);
        barFillEl.style.transform = `scaleX(${left.toFixed(3)})`;
        if (elapsed >= SHOW_MS) {
          finish(null, 'timeout');
          return IDLE;
        }
        if (elapsed < GRACE_MS || !on) return 0;

        // 정면을 다시 맞추거나 센서가 바뀐 앞뒤 값을 섞으면 움직임으로 잘못 봄
        if (sampleFrame !== head.frameId) {
          samples = [];
          sampleFrame = head.frameId;
        }
        samples.push({ t: now, yaw: head.yaw, pitch: head.pitch });
        const cutoff = now - WINDOW_MS;
        while (samples.length && samples[0].t < cutoff) samples.shift();

        const verdict = detectReply(samples);
        if (verdict) {
          const p = axisMotion(samples, 'pitch');
          const y = axisMotion(samples, 'yaw');
          log('답장', `${verdict === 'yes' ? '끄덕임' : '가로젓기'} · 상하 폭 ${p.span.toFixed(0)}° 전환 ${p.turns} · 좌우 폭 ${y.span.toFixed(0)}° 전환 ${y.turns}`);
          finish(verdict, 'head');
        }
        return 0;
      },
    };
  },
};
