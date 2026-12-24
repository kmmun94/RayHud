// 시험 목록. 각 시험은 저장소가 분리된 새 창(page)을 받고, 실패하면 오류를 던짐

import assert from 'node:assert/strict';
import { sleep } from './browser.mjs';

const near = (actual, expected, within, what) => assert.ok(
  Math.abs(actual - expected) <= within, `${what}: ${actual} (기대 ${expected} ±${within})`,
);
const noErrors = (page) => assert.deepEqual(page.errors, []);
const seconds = (text) => {
  const [m, s] = text.split(':').map(Number);
  return m * 60 + s;
};
const errorLogs = (page) => page.run(() => JSON.parse(localStorage.getItem('rayhud.log.v1') ?? '[]').filter((x) => x.k === '오류').map((x) => x.m));

async function hideAndShow(page) {
  await page.run(() => fake.hide(true));
  await sleep(100);
  await page.run(() => fake.hide(false));
  await sleep(600);
}

// 메뉴 버튼이 겹치거나 화면·다른 글자를 벗어나지 않는지. 문제를 글로 돌려줌
const ringProblems = (id) => {
  const root = document.getElementById(id);
  const out = [];
  const box = (node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect();
  };
  const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const slots = [...root.querySelectorAll('.slot')].map((node) => ({ node, name: node.textContent, r: node.getBoundingClientRect(), t: box(node) }));
  const notes = [...root.querySelectorAll('p')].filter((p) => p.textContent).map((p) => ({ name: p.textContent, r: box(p) }));
  slots.forEach((a, i) => {
    for (const b of slots.slice(i + 1)) if (hit(a.r, b.r)) out.push(`${a.name}와 ${b.name} 겹침`);
    for (const p of notes) if (hit(a.r, p.r)) out.push(`${a.name}와 글자 '${p.name}' 겹침`);
    if (a.r.left < 0 || a.r.top < 0 || a.r.right > 600 || a.r.bottom > 600) out.push(`${a.name} 화면 밖`);
    if (a.t.left < a.r.left || a.t.right > a.r.right || a.t.top < a.r.top || a.t.bottom > a.r.bottom) out.push(`${a.name} 글자 넘침`);
    if (parseFloat(getComputedStyle(a.node).fontSize) < 24) out.push(`${a.name} 글자 작음`);
  });
  return out;
};

// 첫 항목에서 방향키만으로 모든 항목에 닿는지. 닿지 못한 항목 이름을 돌려줌
async function unreachable(page, id) {
  const focus = (i) => page.run((root, n) => document.querySelectorAll(`#${root} .slot`)[n].focus(), id, i);
  const focused = () => page.run((root) => [...document.querySelectorAll(`#${root} .slot`)].indexOf(document.activeElement), id);
  const names = await page.run((root) => [...document.querySelectorAll(`#${root} .slot`)].map((b) => b.textContent), id);
  const seen = new Set([0]);
  for (const from of seen) {
    for (const key of ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']) {
      await focus(from);
      await page.key(key);
      const to = await focused();
      if (to >= 0) seen.add(to);
    }
  }
  return names.filter((_, i) => !seen.has(i));
}

export const cases = {
  async '모든 화면 드나들기: 오류 없음, 센서·이벤트·요청 정리'(page) {
    await page.load();
    await page.allowHead();
    const ids = await page.run(async () => (await fake.module('index')).PAGES.map((p) => p.id));
    assert.ok(ids.length >= 21);
    for (const id of ids) await page.go(id); // 한 번씩 열어 처음 불러올 때 붙는 이벤트를 먼저 끝냄
    await page.go('ring');
    const before = await page.run(() => fake.globals);
    for (const id of ids) {
      await page.go(id);
      const on = await page.run(() => [fake.count('head'), fake.count('wrist')]);
      assert.ok(on.every((n) => n <= 1), `${id}: 센서 중복 ${on}`);
      await page.go('ring');
      const left = await page.run(() => ({ wrist: fake.count('wrist'), requests: fake.requests, globals: fake.globals }));
      assert.deepEqual(left, { wrist: 0, requests: 0, globals: before }, `${id}: 나간 뒤 남은 것`);
    }
    noErrors(page);
  },

  async '센서: 숨기면 바로 끄고, 고개는 나간 뒤 20초에 끔'(page) {
    await page.load();
    await page.allowHead();
    await page.go('dof');
    const count = () => page.run(() => [fake.count('head'), fake.count('wrist')]);
    assert.deepEqual(await count(), [1, 1]);
    await page.run(() => fake.hide(true));
    assert.deepEqual(await count(), [0, 0]);
    await page.run(() => fake.hide(false));
    await sleep(200);
    assert.deepEqual(await count(), [1, 1]);
    await page.go('ring');
    await sleep(17000);
    assert.deepEqual(await count(), [1, 0], '유예 중');
    await sleep(4000);
    assert.deepEqual(await count(), [0, 0], '유예 뒤');
    noErrors(page);
  },

  async '화면 불러오기: 늦은 화면이 덮지 않고, 실패하면 다시 시도'(page) {
    page.site.slow['weather.js'] = 900;
    page.site.broken.add('twist.js');
    await page.load();
    await page.run(() => { location.hash = 'weather'; });
    await page.until(() => document.querySelector('main:not([hidden])').id === 'load');
    await page.go('space');
    await sleep(1000);
    assert.equal(await page.shown(), 'space');
    assert.equal(await page.run(() => fake.requests), 0);
    page.site.slow = {};
    await page.run(() => { location.hash = 'twist'; });
    await page.until(() => document.querySelector('#load p').textContent === '화면을 불러오지 못함');
    await page.key('Enter');
    await page.until(() => document.querySelector('#load p').textContent.startsWith('연결을 확인'));
    page.site.broken.clear();
    await page.key('Enter');
    await page.until(() => document.querySelector('main:not([hidden])')?.id === 'twist');
  },

  async '이전 페이지 복원: 센서를 끄고 다시 시작'(page) {
    await page.load('#rhythm');
    await page.until(() => fake.count('wrist') === 1);
    await page.run(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
    assert.equal(await page.run(() => fake.count('wrist')), 0);
    await page.run(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await page.until(() => fake.count('wrist') === 1);
    noErrors(page);
  },

  async '위치: 좌표를 저장하지 않고 예전 기록에서도 제거'(page) {
    await page.load();
    await page.run(() => localStorage.setItem('rayhud.log.v1', JSON.stringify([
      { t: 1, k: '권한', m: '위치 성공 · 11.1111, 22.2222 · ±5m (10:00:00)' },
      { t: 2, k: '권한', m: '마이크 성공 · 기본 마이크' },
    ])));
    await page.load('#perm');
    await page.until(() => document.getElementById('perm-geo'));
    const answer = () => fake.geo.at(-1)[0]({ coords: { latitude: 11.1111, longitude: 22.2222, accuracy: 5 }, timestamp: Date.now() });
    await page.run(() => document.getElementById('perm-geo').click());
    await page.run(answer);
    assert.match(await page.text('#perm-geo-state'), /11\.1111/);
    await page.run(() => document.getElementById('perm-geo').click());
    await page.go('ring');
    await page.run(answer);
    assert.doesNotMatch(await page.text('#perm-geo-state'), /11\.1111/);
    const saved = await page.run(() => JSON.stringify({ ...localStorage }));
    assert.doesNotMatch(saved, /11\.11/);
    assert.match(saved, /마이크 성공 · 기본 마이크/);
    noErrors(page);
  },

  async '공간 정렬: 다른 화면에서 정면을 맞춰도 배치 유지'(page) {
    await page.load();
    await page.allowHead();
    await page.go('space');
    await page.run(() => { fake.head.yaw = 5; });
    await page.go('presets');
    await page.run(() => document.getElementById('presets-center').click());
    await page.run(() => { fake.head.yaw = 8; });
    await page.go('nod'); // 들어갈 때 공용 정면을 다시 맞춤
    await page.go('space');
    near((await page.place('[data-card=guide]'))[0], -344, 3, '공간 카드(8도)');
    await page.go('presets');
    near((await page.place('#presets [data-slot=front]'))[0], -129, 3, '월드 프리셋(3도)');
    noErrors(page);
  },

  async '순간 포착: 손목을 한계까지 비튼 채 다음 장으로 넘어가도 계속됨'(page) {
    await page.load('#snap');
    await page.until(() => document.getElementById('snap-tip')?.textContent.includes('켜짐'));
    await page.run(() => document.getElementById('snap-main').click());
    await page.until(() => document.getElementById('snap-count').textContent === '1 / 10');
    await page.run(() => { fake.wrist.roll = 85; });
    await sleep(6600); // 첫 장 6박과 사진 2박(분당 80박)
    assert.equal(await page.text('#snap-count'), '2 / 10');
    await page.run(() => { fake.wrist.roll = -85; });
    await sleep(6000);
    assert.equal(await page.text('#snap-count'), '3 / 10');
    noErrors(page);
  },

  async '순간 포착: 어떤 각도에서도 절정을 범위 안에 둠'(page) {
    await page.load('#snap');
    const bad = await page.run(async () => {
      const { pickPeak } = await fake.module('snap');
      const out = [];
      for (let from = -180; from <= 180; from += 0.5) {
        for (let i = 0; i < 50; i++) {
          const at = pickPeak(from);
          const far = Math.abs(at - from);
          const possible = Math.abs(from) < 80;
          if (!(Math.abs(at) <= 35) || (possible && (far < 14.999 || far > 45.001))) out.push([from, at]);
        }
      }
      const spread = Array.from({ length: 400 }, () => pickPeak(0));
      if (!spread.some((v) => v < -30) || !spread.some((v) => v > 30)) out.push('한쪽으로 쏠림');
      return out;
    });
    assert.deepEqual(bad, []);
  },

  async '센서 재연결: 고개 고르기의 가운데를 다시 잡음'(page) {
    await page.load();
    await page.allowHead();
    await page.go('nod');
    await page.run(() => { fake.head.yaw = -25; });
    await sleep(600);
    await page.go('headpick');
    near((await page.place('#headpick-dot'))[0], 0, 5, '들어온 직후');
    await hideAndShow(page);
    assert.equal(await page.run(() => document.getElementById('headpick-dot').hidden), false);
    near((await page.place('#headpick-dot'))[0], 0, 5, '숨겼다 돌아온 뒤');
    noErrors(page);
  },

  async '센서 재연결: 손목 포인터의 가운데를 다시 잡음'(page) {
    await page.load('#pointer');
    await page.until(() => document.getElementById('pointer-state')?.textContent.startsWith('좌우'));
    await page.run(() => document.getElementById('pointer-main').click());
    await page.run(() => { fake.wrist.yaw = -50; }); // 화면 끝을 넘겨 가운데를 끌고 감
    await sleep(700);
    near((await page.place('#pointer-dot'))[0], -270, 1, '화면 끝');
    await hideAndShow(page);
    assert.equal(await page.run(() => document.getElementById('pointer-dot').hidden), false);
    near((await page.place('#pointer-dot'))[0], 0, 5, '숨겼다 돌아온 뒤');
    noErrors(page);
  },

  async '센서 재연결: 고개 다이얼 값이 튀지 않음'(page) {
    await page.load();
    await page.allowHead();
    await page.go('nod');
    await page.run(() => document.getElementById('grab').click());
    for (let i = 1; i <= 12; i++) {
      await page.run((deg) => { fake.head.pitch = deg; }, i);
      await sleep(50);
    }
    await sleep(800);
    const before = Number(await page.text('#dial-value'));
    assert.ok(before > 55, `고개로 값이 바뀌지 않음 ${before}`);
    await page.run(() => fake.breakSensor('head'));
    await sleep(300);
    near(Number(await page.text('#dial-value')), before, 1, '센서가 바뀐 뒤 값');
    noErrors(page);
  },

  async '월드 프리셋: 나가거나 숨겨도 타이머와 스톱워치가 실제 시간과 맞음'(page) {
    await page.load();
    // 시간 값이 없는 예전 저장 형식
    await page.run(() => localStorage.setItem('rayhud.presets', JSON.stringify({
      world: 'desk', places: { desk: { left: [-30, 5] } }, widgets: { desk: { right: 'stopwatch' } }, checks: { desk: [true] }, memoIdx: 2,
    })));
    await page.load('#presets');
    const slot = (name) => `#presets [data-slot=${name}]`;
    const value = (name) => page.text(`${slot(name)} .preset-main`);
    const press = (name) => page.run((s) => document.querySelector(s).click(), slot(name));
    await page.until(() => document.querySelector('#presets [data-slot=left]'));
    await page.until((s) => document.querySelector(s).textContent === '25:00', `${slot('left')} .preset-main`);
    near((await page.place(slot('left')))[0], -1410, 40, '예전 형식의 위치');
    await press('left');
    await press('right');
    const began = Date.now();
    const check = async (what) => {
      await sleep(150);
      const passed = (Date.now() - began) / 1000;
      near(1500 - seconds(await value('left')), passed, 1.2, `${what} 타이머`);
      near(seconds(await value('right')), passed, 1.2, `${what} 스톱워치`);
    };
    await page.go('ring');
    await sleep(4000);
    await page.go('presets');
    await check('다른 화면 뒤');
    await page.run(() => fake.hide(true));
    await sleep(4000);
    await page.run(() => fake.hide(false));
    await check('숨긴 뒤');

    // 멈춘 동안은 흐르지 않고, 이어서 다시 흐름
    await press('left');
    await sleep(100);
    const paused = await value('left');
    await page.run(() => { fake.skew += 60000; });
    await sleep(1100);
    assert.equal(await value('left'), paused);
    await press('left');
    await sleep(100);
    near(seconds(await value('left')), seconds(paused), 1, '다시 시작');

    // 나가 있는 동안 끝남
    await page.go('ring');
    await page.run(() => { fake.skew += 26 * 60000; });
    await page.go('presets');
    assert.equal(await value('left'), '완료!');
    await press('left');
    await sleep(100);
    near(seconds(await value('left')), 1500, 1, '끝난 뒤 다시 시작');
    noErrors(page);
  },

  async '오류 기록: 이름과 파일·줄만, 같은 오류는 한 번'(page) {
    await page.load('#space');
    await page.until(() => document.getElementById('space-center'));
    const secret = '37.1234 비밀 https://example.com/a.js:3';
    // 앱 파일에서 난 것처럼 보이는 주소를 가진 오류
    await page.run((text) => {
      const at = `${location.origin}/pages/space.js?v=12-24-0951`;
      const make = (Type, line) => {
        const err = new Type(text);
        err.stack = `${err.name}: ${text}\n    at x (${at}:${line}:5)`;
        return err;
      };
      for (let i = 0; i < 300; i++) dispatchEvent(new ErrorEvent('error', { message: text, error: make(TypeError, 12), filename: at, lineno: 12 }));
      for (let i = 0; i < 300; i++) Promise.reject(make(RangeError, 34));
      Promise.reject(text);
      Promise.reject(null);
      const odd = make(Error, 56);
      odd.name = text;
      Promise.reject(odd);
    }, secret);
    await sleep(300);
    assert.deepEqual((await errorLogs(page)).sort(), [
      'RangeError · pages/space.js:34', 'TypeError · pages/space.js:12', '이름 없는 오류 · pages/space.js:56', '이름 없는 오류 · 위치 모름',
    ].sort());
    assert.doesNotMatch(await page.run(() => JSON.stringify({ ...localStorage })), /37\.12|비밀|example/);

    // 종류가 많아도 넘치지 않고, 기록하다 난 오류가 다시 기록을 부르지 않음
    const calls = await page.run(async () => {
      let n = 0;
      Storage.prototype.setItem = () => { n++; throw new Error('저장 실패'); };
      const raf = window.requestAnimationFrame;
      window.requestAnimationFrame = () => { throw new Error('그리기 실패'); };
      const at = `${location.origin}/pages/space.js`;
      for (let i = 0; i < 300; i++) dispatchEvent(new ErrorEvent('error', { error: new TypeError('x'), filename: at, lineno: 100 + i }));
      window.requestAnimationFrame = raf;
      return n;
    });
    assert.ok(calls <= 20, `저장 ${calls}번`);
    assert.ok((await page.run(async () => (await fake.module('log')).logItems().length)) <= 40);
  },

  async '오류 기록: 화면에서 실제로 난 오류의 파일과 줄'(page) {
    await page.load('#space');
    await page.until(() => document.getElementById('space-center'));
    await page.run(() => {
      Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', { get: () => { throw new TypeError('원문'); } }); // 그리는 중 오류
      dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }));
    });
    await sleep(300);
    const logs = await errorLogs(page);
    assert.equal(logs.length, 1);
    assert.match(logs[0], /^TypeError · pages\/space\.js:\d+$/);
    await page.go('logs');
    assert.match(await page.text('#logs'), /TypeError/);
  },

  async '메뉴: 모든 묶음과 1~12칸에서 겹치지 않고 방향키로 모두 닿음'(page) {
    await page.load();
    const menus = await page.run(async () => ['ring', ...(await fake.module('index')).GROUPS.map((g) => g.id)]);
    for (const id of menus) {
      await page.go(id);
      if (page.shots) await page.shots(id);
      assert.deepEqual(await page.run(ringProblems, id), [], id);
      assert.deepEqual(await unreachable(page, id), [], `${id}: 방향키로 닿지 않음`);
    }
    // 가장 긴 이름을 넣은 가상 메뉴
    for (let n = 1; n <= 12; n++) {
      await page.run(async (count) => {
        const { createRing } = await fake.module('ring');
        document.getElementById('try')?.remove();
        for (const node of document.querySelectorAll('main')) node.hidden = true;
        const names = ['월드 프리셋', '광고 가리기', '3DoF 시험', '센서 맞추기', '손목 포인터', '고개 고르기'];
        const items = Array.from({ length: count }, (_, i) => ({ id: `t${i}`, title: names[i % names.length] }));
        const root = document.createElement('main');
        root.id = 'try';
        root.className = 'ring';
        const ctrl = createRing({ id: 'try', title: '시험', items, name: '데모' }).mount(root, { open() {} });
        document.getElementById('app').append(root);
        ctrl.enter();
      }, n);
      assert.deepEqual(await page.run(ringProblems, 'try'), [], `${n}칸`);
      assert.deepEqual(await unreachable(page, 'try'), [], `${n}칸: 방향키로 닿지 않음`);
      if (page.shots) await page.shots(`menu-${n}`);
    }
    noErrors(page);
  },

  async '연결 시험 페이지: 오류 없이 열림'(page) {
    await page.load('conn-test.html');
    assert.equal(await page.shown(), 'start');
    noErrors(page);
  },
};
