// 머리 3DoF + 손목 뉴럴 밴드 3DoF 실시간 시험 화면

import { head, startHead, recenter, HEAD_TEXT } from '../head.js?v=12-23-1741';
import { wrist, startWrist, stopWrist, recenterWrist, WRIST_TEXT } from '../wrist.js?v=12-23-1741';
import { IDLE } from '../loop.js?v=12-23-1741';
import { el, setText } from './dom.js?v=12-23-1741';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function fmtDeg(v) {
  const n = Math.round(v);
  if (n === 0) return '0°';
  return `${n > 0 ? '+' : '−'}${Math.abs(n)}°`;
}

export default {
  id: 'dof',
  title: '3DoF 시험',
  head: true,
  className: 'dof-page',
  mount(root) {
    const sim = {
      mode: 'off', // 'off' | 'wave' | 'manual'
      t0: 0,
      hy: 0,
      hp: 0,
      wr: 0,
      wp: 0,
      wy: 0,
    };

    const badgeEl = el('span', { id: 'dof-badge', className: 'dof-badge', text: '센서 대기' });
    const headDot = el('div', { id: 'dof-head-dot', className: 'dof-head-dot' });
    const wristWing = el('div', { id: 'dof-wrist-wing', className: 'dof-wrist-wing' },
      el('span', { className: 'dof-wrist-core' }),
    );
    const rollNeedle = el('div', { id: 'dof-roll-needle', className: 'dof-roll-needle' });

    const arena = el('div', { className: 'dof-arena', 'aria-hidden': 'true' },
      el('div', { className: 'dof-axis-h' }),
      el('div', { className: 'dof-axis-v' }),
      el('div', { className: 'dof-center-ring' }),
      el('span', { className: 'dof-legend dof-legend-head', text: '● 머리' }),
      el('span', { className: 'dof-legend dof-legend-wrist', text: '◆ 손목' }),
      headDot,
      wristWing,
      el('div', { className: 'dof-roll-bar' },
        el('span', { className: 'dof-roll-mid' }),
        rollNeedle,
      ),
    );

    const headStateEl = el('span', { id: 'dof-head-state', className: 'dof-status' });
    const headValEl = el('div', { id: 'dof-head-val', className: 'dof-vals' });
    const wristStateEl = el('span', { id: 'dof-wrist-state', className: 'dof-status' });
    const wristValEl = el('div', { id: 'dof-wrist-val', className: 'dof-vals' });

    const cards = el('div', { className: 'dof-cards' },
      el('section', { className: 'dof-card dof-card-head' },
        el('div', { className: 'dof-card-top' }, el('h2', { text: '머리' }), headStateEl),
        headValEl,
      ),
      el('section', { className: 'dof-card dof-card-wrist' },
        el('div', { className: 'dof-card-top' }, el('h2', { text: '손목' }), wristStateEl),
        wristValEl,
      ),
    );

    let wristOff = false; // 손목 끄기로 멈춘 상태. 손목 움직임이 머리 값에 섞이는지 비교용

    function resetAll() {
      recenter();
      recenterWrist();
      if (head.state === 'off' || head.state === 'none') startHead();
      if (!wristOff && wrist.state !== 'on' && wrist.state !== 'wait') startWrist();
      sim.hy = 0;
      sim.hp = 0;
      sim.wr = 0;
      sim.wp = 0;
      sim.wy = 0;
      sim.t0 = performance.now();
    }

    function toggleSim() {
      if (sim.mode === 'off') {
        sim.mode = 'wave';
        sim.t0 = performance.now();
      } else {
        sim.mode = 'off';
      }
    }

    const zeroBtn = el('button', { id: 'dof-zero', type: 'button', text: '0점 맞추기', on: { click: resetAll } });
    const simBtn = el('button', { id: 'dof-sim', type: 'button', text: '모의 입력', on: { click: toggleSim } });
    const wristBtn = el('button', {
      id: 'dof-wrist-toggle', type: 'button', text: '손목 끄기',
      on: {
        click: () => {
          wristOff = !wristOff;
          if (wristOff) stopWrist();
          else startWrist();
        },
      },
    });
    const hintEl = el('p', { id: 'dof-hint', className: 'dof-hint', text: 'WASD 머리 · IJKL/UO 손목 · R 리셋' });

    root.append(
      el('header', { className: 'dof-head' }, el('h1', { text: '3DoF 시험' }), badgeEl),
      arena,
      cards,
      el('div', { className: 'buttons dof-actions' }, zeroBtn, wristBtn, simBtn),
      hintEl,
    );

    function currentPose(now) {
      let hy = head.yaw;
      let hp = head.pitch;
      let wr = wrist.roll;
      let wp = wrist.pitch;
      let wy = wrist.yaw;

      if (sim.mode === 'wave') {
        const t = (now - sim.t0) / 1000;
        if (head.state !== 'on') {
          hy = Math.sin(t * 1.1) * 28;
          hp = Math.sin(t * 0.7) * 16;
        }
        if (wrist.state !== 'on') {
          wy = Math.sin(t * 1.4 + 0.8) * 34;
          wp = Math.cos(t * 1.0) * 20;
          wr = Math.sin(t * 1.8) * 55;
        }
      } else if (sim.mode === 'manual') {
        if (head.state !== 'on') {
          hy = sim.hy;
          hp = sim.hp;
        }
        if (wrist.state !== 'on') {
          wr = sim.wr;
          wp = sim.wp;
          wy = sim.wy;
        }
      }
      return { hy, hp, wr, wp, wy };
    }

    return {
      enter() {
        sim.mode = 'off';
        if (!wristOff) startWrist();
        if (head.state === 'on') {
          recenter();
        } else if (head.state === 'off' && 'DeviceOrientationEvent' in window && !DeviceOrientationEvent.requestPermission) {
          startHead();
        }
        zeroBtn.focus();
      },
      leave() {
        stopWrist();
        sim.mode = 'off';
      },
      key(rawKey) {
        const k = rawKey.toLowerCase();
        if (k === 'r') {
          resetAll();
          return true;
        }
        const actions = {
          a: () => { sim.hy = clamp(sim.hy - 5, -90, 90); },
          d: () => { sim.hy = clamp(sim.hy + 5, -90, 90); },
          w: () => { sim.hp = clamp(sim.hp + 5, -60, 60); },
          s: () => { sim.hp = clamp(sim.hp - 5, -60, 60); },
          j: () => { sim.wy = clamp(sim.wy - 5, -90, 90); },
          l: () => { sim.wy = clamp(sim.wy + 5, -90, 90); },
          i: () => { sim.wp = clamp(sim.wp + 5, -60, 60); },
          k: () => { sim.wp = clamp(sim.wp - 5, -60, 60); },
          u: () => { sim.wr = clamp(sim.wr - 10, -180, 180); },
          o: () => { sim.wr = clamp(sim.wr + 10, -180, 180); },
        };
        if (!actions[k]) return false;
        sim.mode = 'manual';
        actions[k]();
        return true;
      },
      frame(now) {
        const { hy, hp, wr, wp, wy } = currentPose(now);
        const headSim = sim.mode !== 'off' && head.state !== 'on';
        const wristSim = sim.mode !== 'off' && wrist.state !== 'on';

        // 2D 아레나 좌표 매핑 (±45° 좌우, ±35° 상하)
        const hxPx = clamp(hy / 45, -1, 1) * 220;
        const hyPx = clamp(-hp / 35, -1, 1) * 86;
        const wxPx = clamp(wy / 45, -1, 1) * 220;
        const wyPx = clamp(-wp / 35, -1, 1) * 86;
        const rollPx = clamp(wr / 90, -1, 1) * 180;

        headDot.style.transform = `translate(${hxPx.toFixed(1)}px, ${hyPx.toFixed(1)}px)`;
        wristWing.style.transform = `translate(${wxPx.toFixed(1)}px, ${wyPx.toFixed(1)}px) rotate(${wr.toFixed(1)}deg)`;
        rollNeedle.style.transform = `translateX(${rollPx.toFixed(1)}px)`;

        setText(headStateEl, headSim ? '모의 입력' : head.state === 'on' ? `${head.hz}회/초 · 누적 ${head.events}` : HEAD_TEXT[head.state]);
        setText(wristBtn, wristOff ? '손목 켜기' : '손목 끄기');
        setText(headValEl, `좌우 ${fmtDeg(hy)}\n상하 ${fmtDeg(hp)}`);

        const wristMeta = wrist.order !== '-' ? ` · ${wrist.order}` : '';
        setText(wristStateEl, wristSim ? '모의 입력' : `${WRIST_TEXT[wrist.state]}${wristMeta}`);
        setText(wristValEl, `비틀기 ${fmtDeg(wr)}\n좌우 ${fmtDeg(wy)} · 상하 ${fmtDeg(wp)}`);

        const liveCount = (head.state === 'on' ? 1 : 0) + (wrist.state === 'on' ? 1 : 0);
        if (liveCount === 2) setText(badgeEl, '실기 6DoF');
        else if (sim.mode !== 'off') setText(badgeEl, sim.mode === 'wave' ? '모의 파형' : '모의 키보드');
        else if (liveCount === 1) setText(badgeEl, head.state === 'on' ? '머리 실기' : '손목 실기');
        else setText(badgeEl, '센서 대기');

        setText(simBtn, sim.mode === 'off' ? '모의 입력' : '모의 끄기');
        setText(hintEl, liveCount > 0
          ? '0점 맞추기로 기준 재설정 · 중지 집기로 뒤로'
          : 'WASD 머리 · IJKL/UO 손목 · R 리셋');
        return sim.mode === 'wave' ? 0 : IDLE;
      },
    };
  },
};
