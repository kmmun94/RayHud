// 설치된 Chrome·Edge를 화면 없이 띄워 조작. 외부 라이브러리 없이 DevTools 프로토콜 사용

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain' };
const KEYS = { Enter: 13, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };

function findBrowser() {
  const { CHROME_PATH, PROGRAMFILES, LOCALAPPDATA } = process.env;
  const old = process.env['PROGRAMFILES(X86)'];
  const found = [
    CHROME_PATH,
    ...[PROGRAMFILES, old, LOCALAPPDATA].filter(Boolean).flatMap((dir) => [
      path.join(dir, 'Google/Chrome/Application/chrome.exe'), path.join(dir, 'Microsoft/Edge/Application/msedge.exe')]),
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].find((file) => file && existsSync(file));
  if (!found) throw new Error('Chrome이나 Edge가 없음. CHROME_PATH에 실행 파일 지정');
  return found;
}

// 앱 파일을 내려주는 서버. 늦추기·실패가 섞이지 않게 시험마다 따로 염
async function serve(root) {
  const now = readFileSync(path.join(root, 'version.txt'), 'utf8').trim();
  // slow는 파일 이름 → 늦출 시간(ms), broken은 500으로 답할 파일. next를 넣으면 그 버전이 배포된 것처럼 답함(only가 있으면 그 파일만)
  const site = { slow: {}, broken: new Set(), now, next: null, only: null };
  const server = createServer(async (req, res) => {
    const name = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(root, name === '/' ? 'index.html' : name);
    const base = path.basename(file);
    if (site.slow[base]) await sleep(site.slow[base]);
    if (!file.startsWith(root) || !existsSync(file)) return res.writeHead(404).end();
    res.writeHead(site.broken.has(base) ? 500 : 200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    const body = readFileSync(file);
    const fresh = site.next && TYPES[path.extname(file)] && (!site.only || site.only === base);
    res.end(fresh ? body.toString().replaceAll(now, site.next) : body);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  site.url = `http://127.0.0.1:${server.address().port}/`;
  site.close = () => { server.closeAllConnections(); server.close(); };
  return site;
}

export async function openBrowser(root) {
  const dir = mkdtempSync(path.join(tmpdir(), 'rayhud-test-'));
  const child = spawn(findBrowser(), [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--disable-gpu',
    '--enable-spatial-navigation', // 안경처럼 방향키로 초점 이동
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise((done, fail) => {
    let text = '';
    const timer = setTimeout(() => fail(new Error('브라우저가 열리지 않음')), 20000);
    child.stderr.on('data', (part) => {
      text += part;
      const found = /DevTools listening on (ws:\S+)/.exec(text);
      if (found) { clearTimeout(timer); done(found[1]); }
    });
    child.on('error', fail);
  });
  const socket = new WebSocket(address);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });

  let lastId = 0;
  const waiting = new Map();
  const listeners = new Map(); // 탭 → 이벤트 처리
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      waiting.get(m.id)?.(m);
      waiting.delete(m.id);
    } else listeners.get(m.sessionId)?.(m);
  };
  const send = (method, params = {}, sessionId = undefined, ms = 10000) => new Promise((done, fail) => {
    const id = ++lastId;
    const timer = setTimeout(() => {
      waiting.delete(id);
      fail(new Error(`${ms / 1000}초 동안 응답 없음(화면이 멈춤): ${method}`));
    }, ms);
    waiting.set(id, (m) => {
      clearTimeout(timer);
      if (m.error) fail(new Error(m.error.message));
      else done(m.result);
    });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });

  // 시험마다 저장소가 분리된 새 창
  async function openPage() {
    const site = await serve(root);
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const errors = [];
    listeners.set(sessionId, ({ method, params }) => {
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === 'Log.entryAdded' && params.entry.level === 'error') errors.push(`${params.entry.text} ${params.entry.url ?? ''}`);
    });
    const cdp = (method, params, ms) => send(method, params, sessionId, ms);
    await Promise.all([cdp('Runtime.enable'), cdp('Log.enable'), cdp('Page.enable')]);
    await cdp('Emulation.setDeviceMetricsOverride', { width: 600, height: 600, deviceScaleFactor: 1, mobile: false });
    await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync(new URL('./sensors.js', import.meta.url), 'utf8') });

    const page = {
      site,
      errors, // 처리되지 않은 오류와 실패한 요청
      // 앱 안에서 함수를 실행하고 결과를 받음. 인자는 JSON으로 전달
      async run(fn, ...args) {
        const r = await cdp('Runtime.evaluate', {
          expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true,
        });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result.value;
      },
      async until(fn, ...args) {
        for (const end = Date.now() + 8000; ;) {
          // 다시 불러오는 사이에는 실행할 문서가 없음
          const value = await page.run(fn, ...args).catch((err) => { if (Date.now() > end) throw err; });
          if (value) return value;
          if (Date.now() > end) throw new Error(`기다린 상태가 되지 않음: ${fn} ${JSON.stringify(args)}`);
          await sleep(30);
        }
      },
      async load(address = '') {
        await cdp('Page.navigate', { url: 'about:blank' });
        await cdp('Page.navigate', { url: site.url + address });
        await page.until(() => document.readyState === 'complete' && Boolean(document.querySelector('main:not([hidden])')));
      },
      shown: () => page.run(() => fake.shown()),
      async go(id) {
        await page.run((to) => { location.hash = to; }, id);
        await page.until((to) => fake.shown() === to, id);
        await sleep(120); // 센서 값 몇 개와 첫 그리기
      },
      async key(name) {
        const key = { key: name, code: name, windowsVirtualKeyCode: KEYS[name] };
        await cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...key, ...(name === 'Enter' ? { text: '\r' } : {}) });
        await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
      },
      // 권한을 준 상태로 만들어, 고개를 쓰는 화면에 들어가면 센서가 저절로 켜지게 함
      allowHead: () => page.run(async () => {
        const { startHead } = await fake.module('head');
        await startHead();
      }),
      text: (selector) => page.run((s) => document.querySelector(s).textContent, selector),
      // transform의 [x, y](px)
      place: (selector) => page.run((s) => {
        const m = new DOMMatrix(getComputedStyle(document.querySelector(s)).transform);
        return [Math.round(m.e), Math.round(m.f)];
      }, selector),
      screenshot: async () => Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
      async close() {
        site.close();
        await send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
      },
    };
    return page;
  }

  async function close() {
    const gone = new Promise((done) => child.once('exit', done));
    send('Browser.close').catch(() => {});
    await Promise.race([gone, sleep(3000)]);
    child.kill();
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* 임시 폴더라 남아도 무방 */ }
  }
  return { openPage, close };
}
