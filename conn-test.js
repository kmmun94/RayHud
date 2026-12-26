// 연결 시험: 안경과 휴대폰이 공개 시험 브로커를 거쳐 숫자 1~3을 주고받음. RayHud 본체와 분리.
// 공개 브로커는 누구나 볼 수 있으므로 정한 숫자와 임의 번호만 보냄. 저장 없음, 자동 재접속 없음

const URL_WSS = 'wss://broker.emqx.io:8084/mqtt'; // 바꾸면 conn-test.html의 connect-src도 함께 변경
const TOPIC = 'rayhud-conn-test/v1';
const STEP_MS = 10000;   // 단계마다 기다리는 시간
const PING_MS = 20000;   // 연결 유지 신호 간격. 다음 신호까지 답이 없으면 끊김
const REPLY_MS = 5000;   // 상대 응답을 기다리는 시간
const GAP_MS = 100;      // 이보다 잦게 들어온 값은 버림
const MAX_PACKET = 512;  // 이보다 큰 패킷이 오면 끊음
const MESSAGE = /^([VA]) ([0-3]) ([0-9a-f]{8})$/; // V 값, A 응답. 0은 입장 인사

const $ = (id) => document.getElementById(id);
const enc = new TextEncoder();
const dec = new TextDecoder();
const hex = (bytes) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
const newCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');

let role = '';
let code = '';
let link = null; // 현재 연결 하나

function show(id) {
  for (const name of ['start', 'join', 'run']) $(name).hidden = name !== id;
}

function row(name, text, tone = '') {
  const node = $(`r-${name}`);
  node.textContent = text;
  node.className = tone;
}

// MQTT 3.1.1에서 이 시험에 필요한 패킷만 만듦 (QoS 0, retain 없음)
const str = (text) => { const b = enc.encode(text); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, body = []) {
  const size = [];
  let n = body.length;
  do { size.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n);
  return new Uint8Array([type, ...size, ...body]);
}

function connect() {
  stop();
  row('ws', '연결 중…', 'wait');
  for (const name of ['mqtt', 'peer', 'sent', 'got', 'rtt']) row(name, '-');
  setReady(false);

  const me = { ws: null, step: 'ws', buf: new Uint8Array(0), timer: 0, ping: 0, waiting: new Map(), lastGot: 0, pong: true };
  link = me;
  const began = performance.now();
  try {
    me.ws = new WebSocket(URL_WSS, ['mqtt']);
  } catch (err) {
    return fail(me, err.name);
  }
  me.ws.binaryType = 'arraybuffer';
  arm(me);
  me.ws.onopen = () => {
    if (link !== me) return;
    row('ws', `연결됨 · ${((performance.now() - began) / 1000).toFixed(1)}초`, 'ok');
    row('mqtt', '접속 중…', 'wait');
    me.step = 'mqtt';
    arm(me);
    me.ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str(`rht${hex(8)}`)]));
  };
  me.ws.onmessage = (e) => { if (link === me) receive(me, e.data); };
  me.ws.onclose = (e) => { if (link === me) fail(me, `코드 ${e.code}`); };
}

function arm(me) {
  clearTimeout(me.timer);
  me.timer = setTimeout(() => fail(me, '시간 초과'), STEP_MS);
}

function fail(me, why) {
  if (link !== me) return;
  if (me.step === 'ws') row('ws', `실패 · ${why}`, 'bad');
  else if (me.step === 'mqtt') row('mqtt', `실패 · ${why}`, 'bad');
  else {
    row('ws', `끊김 · ${why}`, 'bad');
    row('mqtt', '끊김', 'bad');
  }
  stop();
}

// 연결을 끊고 타이머를 모두 정리. 다시 연결은 버튼으로만
function stop() {
  const me = link;
  if (!me) return;
  link = null;
  row('peer', '-');
  clearTimeout(me.timer);
  clearInterval(me.ping);
  for (const item of me.waiting.values()) clearTimeout(item.timer);
  if (me.ws) {
    try { if (me.ws.readyState === WebSocket.OPEN) me.ws.send(packet(0xe0)); } catch { /* 이미 끊김 */ }
    me.ws.close();
  }
  setReady(false);
}

function setReady(on) {
  for (const btn of document.querySelectorAll('[data-send]')) btn.disabled = !on;
  if (on) document.querySelector('[data-send]').focus();
  else if (!$('run').hidden) $('again').focus();
}

function receive(me, data) {
  if (!(data instanceof ArrayBuffer)) return fail(me, '형식 오류');
  const joined = new Uint8Array(me.buf.length + data.byteLength);
  joined.set(me.buf);
  joined.set(new Uint8Array(data), me.buf.length);
  me.buf = joined;
  while (link === me && me.buf.length >= 2) {
    let size = 0;
    let at = 1;
    let more = true;
    while (more) {
      if (at > 4) return fail(me, '형식 오류');
      if (at >= me.buf.length) return; // 나머지를 기다림
      size += (me.buf[at] & 127) * 128 ** (at - 1);
      more = me.buf[at] > 127;
      at += 1;
    }
    if (size > MAX_PACKET) return fail(me, '너무 큰 값');
    if (me.buf.length < at + size) return;
    const head = me.buf[0];
    const body = me.buf.slice(at, at + size);
    me.buf = me.buf.slice(at + size);
    handle(me, head, body);
  }
}

function handle(me, head, body) {
  const type = head >> 4;
  if (type === 2 && me.step === 'mqtt') { // CONNACK
    if (body[1] !== 0) return fail(me, `거부 ${body[1]}`);
    arm(me);
    me.ws.send(packet(0x82, [0, 1, ...str(topic(role === 'glasses' ? 'phone' : 'glasses')), 0]));
  } else if (type === 9 && me.step === 'mqtt') { // SUBACK
    if (body[2] !== 0) return fail(me, `구독 거부 ${body[2]}`);
    clearTimeout(me.timer);
    me.step = 'ready';
    row('mqtt', '접속됨', 'ok');
    row('peer', '기다리는 중…', 'wait');
    setReady(true);
    me.ping = setInterval(() => {
      if (!me.pong) return fail(me, '서버 응답 없음');
      me.pong = false;
      me.ws.send(packet(0xc0));
    }, PING_MS);
    send(me, 0);
  } else if (type === 13) {
    me.pong = true;
  } else if (head === 0x30 && me.step === 'ready') { // QoS 0, retain 아닌 값만
    const n = (body[0] << 8) | body[1];
    if (dec.decode(body.slice(2, 2 + n)) !== topic(role === 'glasses' ? 'phone' : 'glasses')) return;
    onText(me, dec.decode(body.slice(2 + n)));
  }
}

const topic = (from) => `${TOPIC}/${code}/${from}`;
const publish = (me, text) => me.ws.send(packet(0x30, [...str(topic(role)), ...enc.encode(text)]));

function send(me, value) {
  const id = hex(4);
  const item = { at: performance.now(), value };
  item.timer = setTimeout(() => {
    me.waiting.delete(id);
    if (value) {
      row('sent', `${value} · 응답 없음`, 'bad');
      row('peer', '응답 없음 · 코드 확인', 'bad');
      row('rtt', '-');
      if (role === 'phone') $('rejoin').hidden = false; // 코드를 잘못 넣었을 수 있음
    }
  }, REPLY_MS);
  me.waiting.set(id, item);
  if (value) row('sent', `${value} · 응답 기다림`, 'wait');
  publish(me, `V ${value} ${id}`);
}

// 정한 형식만 받아들이고 나머지는 버림. 받은 값은 표시만 하고 실행하지 않음
function onText(me, text) {
  const m = MESSAGE.exec(text);
  if (!m) return;
  const [, kind, digit, id] = m;
  const value = Number(digit);
  if (kind === 'A') {
    const item = me.waiting.get(id);
    if (!item || item.value !== value) return;
    clearTimeout(item.timer);
    me.waiting.delete(id);
    row('peer', '연결됨', 'ok');
    if (!value) return;
    row('sent', `${value} · 상대가 받음`, 'ok');
    row('rtt', `${Math.round(performance.now() - item.at)}ms`, 'ok');
    return;
  }
  const now = performance.now();
  if (now - me.lastGot < GAP_MS) return;
  me.lastGot = now;
  row('peer', '연결됨', 'ok');
  if (value) row('got', String(value), 'ok');
  publish(me, `A ${value} ${id}`);
}

function run(as, room) {
  role = as;
  code = room;
  $('role').textContent = as === 'glasses' ? '안경 · 휴대폰에 입력할 코드' : '휴대폰 · 코드';
  $('code').textContent = room;
  $('rejoin').hidden = true;
  show('run');
  connect();
}

function join() {
  const value = $('code-in').value.trim();
  if (!/^\d{6}$/.test(value)) {
    $('join-msg').textContent = '숫자 6자리를 입력하세요';
    return;
  }
  run('phone', value);
}

$('as-glasses').addEventListener('click', () => run('glasses', newCode()));
$('as-phone').addEventListener('click', () => { show('join'); $('code-in').focus(); });
$('join-go').addEventListener('click', join);
$('code-in').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); join(); } });
$('again').addEventListener('click', connect);
$('rejoin').addEventListener('click', () => {
  stop();
  show('join');
  $('join-msg').textContent = '';
  $('code-in').value = code;
  $('code-in').select();
  $('code-in').focus();
});
for (const btn of document.querySelectorAll('[data-send]')) {
  btn.addEventListener('click', () => { if (link?.step === 'ready') send(link, Number(btn.dataset.send)); });
}

// 떠나거나 화면이 숨겨지면 끊음. 돌아와도 저절로 다시 연결하지 않음
function leave() {
  if (!link) return;
  stop();
  row('ws', '끊음 · 화면이 숨겨짐', 'wait');
  row('mqtt', '끊음', 'wait');
}
addEventListener('pagehide', leave);
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

$('as-glasses').focus();
