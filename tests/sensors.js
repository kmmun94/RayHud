// 시험용 가짜 안경. 앱보다 먼저 실행돼 머리·손목 센서, 화면 숨김, 위치, 날씨 서버를 대신함. 앱은 불러오지 않음
(() => {
  const real = { now: Date.now, fetch: window.fetch };
  const fake = window.fake = {
    head: { yaw: 0, pitch: 0 },            // 도. 오른쪽과 위가 +
    wrist: { roll: 0, pitch: 0, yaw: 0 },  // 도
    active: new Set(),  // 켜져 있는 센서
    globals: 0,         // window·document에 남아 있는 이벤트 수
    requests: 0,        // 답을 기다리는 날씨 요청 수
    geo: [],            // 위치 요청의 [성공, 실패]
    skew: 0,            // 시계를 앞당긴 시간(ms)
    hidden: false,
  };
  Date.now = () => real.now() + fake.skew;

  const RAD = Math.PI / 180;
  const turn = (axis, deg) => {
    const q = [0, 0, 0, Math.cos((deg * RAD) / 2)];
    q[axis] = Math.sin((deg * RAD) / 2);
    return q;
  };
  const mul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];

  class RelativeOrientationSensor extends EventTarget {
    static __imuQuatWrapped = true;
    static __imuQuatOrder = 'wxyz';
    constructor({ sensorId } = {}) {
      super();
      this.kind = sensorId === 'emg-wrist' ? 'wrist' : 'head';
    }
    start() {
      fake.active.add(this);
      this.timer = setInterval(() => {
        if (fake.hidden) return;
        const { head, wrist } = fake;
        if (this.kind === 'head') this.quaternion = mul(turn(2, head.yaw), turn(0, 90 + head.pitch));
        else {
          const [x, y, z, w] = mul(mul(turn(2, wrist.yaw), turn(0, wrist.pitch)), turn(1, wrist.roll));
          this.quaternion = [w, x, y, z];
        }
        this.timestamp = performance.now();
        this.dispatchEvent(new Event('reading'));
      }, 16);
    }
    stop() {
      fake.active.delete(this);
      clearInterval(this.timer);
    }
  }
  window.RelativeOrientationSensor = RelativeOrientationSensor;

  fake.count = (kind) => [...fake.active].filter((s) => s.kind === kind).length;
  fake.breakSensor = (kind) => {
    const e = new Event('error');
    e.error = { name: 'NotReadableError' };
    [...fake.active].find((s) => s.kind === kind).dispatchEvent(e);
  };

  Object.defineProperty(Document.prototype, 'hidden', { get: () => fake.hidden });
  fake.hide = (on) => {
    fake.hidden = on;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  const { addEventListener: add, removeEventListener: remove } = EventTarget.prototype;
  const global = (target) => target === document || target === window || target === undefined;
  EventTarget.prototype.addEventListener = function (type, fn, options) {
    if (global(this)) {
      fake.globals++;
      if (options?.signal) add.call(options.signal, 'abort', () => { fake.globals--; });
    }
    return add.call(this ?? window, type, fn, options);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, options) {
    if (global(this)) fake.globals--;
    return remove.call(this ?? window, type, fn, options);
  };

  window.fetch = (url, options) => {
    if (!String(url).includes('open-meteo.com')) return real.fetch.call(window, url, options);
    fake.requests++;
    return new Promise((_, reject) => add.call(options.signal, 'abort', () => {
      fake.requests--;
      reject(new DOMException('중단', 'AbortError'));
    }));
  };
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (ok, fail) => fake.geo.push([ok, fail]) } });

  // 보이는 화면과 그 이름
  fake.screen = () => document.querySelector('main:not([hidden])');
  fake.shown = () => fake.screen()?.id.replace(/^page-/, '');

  // 앱이 이미 불러온 모듈. 주소의 ?v=까지 같아야 같은 모듈
  fake.module = (name) => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((u) => new URL(u).pathname.endsWith(`/${name}.js`));
    return import(url);
  };
})();
