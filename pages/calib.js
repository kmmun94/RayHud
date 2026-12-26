// 센서 맞추기: 정면 → 오른쪽 → 위를 차례로 보고 집으면 머리 축과 부호를 저절로 맞춤. 아래에 직접 바꾸는 설정
// 안경의 센서 축 기준이 문서에 없어, 실제로 돌려 본 방향으로 정함

import { head, startHead, recenter, swapAxis, swapSource, flipYaw, flipPitch, HEAD_TEXT } from '../head.js?v=12-26-1651';
import { flipWristYaw } from '../wrist.js?v=12-26-1651';
import { log } from '../log.js?v=12-26-1651';
import { IDLE } from '../loop.js?v=12-26-1651';
import { el, setText } from './dom.js?v=12-26-1651';

const MIN_DEG = 8; // 이보다 덜 돌리면 다시 요청
const DONE_MS = 1500; // 맞춘 뒤 공간 카드로 넘어가기 전에 결과를 보여 주는 시간

const STEPS = [
  '정면을 보고 집기',
  '고개를 오른쪽으로 30도쯤 돌린 채 집기',
  '정면으로 돌아와 위를 본 채 집기',
  '정면을 보고 집어서 마무리',
];

export default {
  head: true,
  className: 'stack',
  mount(root, ctx) {
    let step = 0;
    let note = '';
    let leaving = 0; // 공간 카드로 넘어가는 타이머

    const stepEl = el('div', { className: 'big' });
    const askEl = el('p', { role: 'status' });
    const valEl = el('p', { className: 'calib-val' });
    const goBtn = el('button', { type: 'button', text: '집기', on: { click: next } });

    // 직접 바꾸는 설정. 모두 안경에만 저장
    const setBtn = (text, fn) => el('button', { type: 'button', text, on: { click: () => { fn(); note = `${text} 적용`; } } });
    const headRow = el('div', { className: 'buttons calib-set' },
      setBtn('머리 좌우 반전', flipYaw), setBtn('머리 상하 반전', flipPitch), setBtn('앞뒤 축', swapAxis));
    const otherRow = el('div', { className: 'buttons calib-set' },
      setBtn('머리 센서 바꾸기', swapSource), setBtn('손목 좌우 반전', flipWristYaw));

    root.append(el('h1', { text: '센서 맞추기' }), stepEl, askEl, valEl, goBtn, headRow, otherRow);

    async function next() {
      if (leaving) return;
      if (head.state !== 'on') {
        await startHead();
        note = '센서를 켰어요. 정면을 보고 다시 집기';
        step = 0;
        return;
      }
      const { yaw, pitch } = head;
      if (step === 0) {
        recenter();
        note = '';
        step = 1;
      } else if (step === 1) {
        if (Math.max(Math.abs(yaw), Math.abs(pitch)) < MIN_DEG) {
          note = '조금 더 크게 돌려 주세요';
          return;
        }
        if (Math.abs(pitch) > Math.abs(yaw)) {
          // 좌우로 돌렸는데 상하가 더 크게 움직임: 정면 축이 옆 축
          log('맞추기', `오른쪽에서 좌우 ${yaw.toFixed(0)} 상하 ${pitch.toFixed(0)} · 앞뒤 축 바꿈`);
          swapAxis();
          note = '축을 바꿨어요. 처음부터 다시';
          step = 0;
          return;
        }
        if (yaw < 0) flipYaw();
        log('맞추기', `오른쪽 좌우 ${yaw.toFixed(0)} · ${yaw < 0 ? '좌우 반전' : '그대로'}`);
        note = '';
        step = 2;
      } else if (step === 2) {
        if (Math.abs(pitch) < MIN_DEG) {
          note = '조금 더 위를 봐 주세요';
          return;
        }
        if (pitch < 0) flipPitch();
        log('맞추기', `위 상하 ${pitch.toFixed(0)} · ${pitch < 0 ? '상하 반전' : '그대로'}`);
        note = '';
        step = 3;
      } else if (step === 3) {
        recenter();
        log('맞추기', `끝 · ${head.axis}`);
        note = '맞췄어요. 공간 카드는 처음 배치로 한 번 되돌리면 좋아요';
        leaving = setTimeout(() => {
          leaving = 0;
          ctx.open('space');
        }, DONE_MS);
      }
    }

    return {
      enter(signal) {
        step = 0;
        note = '';
        signal.addEventListener('abort', () => {
          clearTimeout(leaving);
          leaving = 0;
        }, { once: true });
        goBtn.focus();
      },
      frame() {
        setText(stepEl, `${step + 1} / ${STEPS.length}`);
        setText(askEl, leaving ? note : note ? `${STEPS[step]}\n${note}` : STEPS[step]);
        setText(valEl, head.state === 'on'
          ? `좌우 ${head.yaw.toFixed(0)}° · 상하 ${head.pitch.toFixed(0)}°`
          : HEAD_TEXT[head.state]);
        return IDLE;
      },
    };
  },
};
