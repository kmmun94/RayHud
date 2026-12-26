// 날씨: 서울의 지금 날씨와 몇 시간 뒤, 내일, 미세먼지. 이 화면을 열었을 때만 Open-Meteo에 접속
// 고정된 서울시청 좌표만 보냄. 위치 권한과 계정·키 미사용

import { log } from '../log.js?v=12-26-1651';
import { wake } from '../loop.js?v=12-26-1651';
import { el, setText } from './dom.js?v=12-26-1651';

const PLACE = 'latitude=37.5665&longitude=126.978&timezone=Asia%2FSeoul&timeformat=unixtime';
const FORECAST = `https://api.open-meteo.com/v1/forecast?${PLACE}&forecast_days=3`
  + '&current=temperature_2m,apparent_temperature,weather_code'
  + '&hourly=temperature_2m,precipitation_probability,weather_code'
  + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max';
const AIR = `https://air-quality-api.open-meteo.com/v1/air-quality?${PLACE}&current=pm10,pm2_5`;

const FRESH_MS = 10 * 60000;    // 이보다 오래되면 다시 받음
const RETRY_MS = 60000;         // 실패한 뒤 저절로 다시 받을 때까지
const KEEP_MS = 6 * 3600000;    // 이보다 오래된 저장값은 보여 주지 않음
const TIMEOUT_MS = 10000;
const STEP = 3;                 // 시간별 칸 간격(시간)
const COLS = 4;
const STORE_KEY = 'rayhud.weather';

const CLOCK = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Seoul' });
const HOUR = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', hour12: false, timeZone: 'Asia/Seoul' });
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }); // 2026-12-24 형식. 날짜 비교용

// WMO 날씨 코드. 각 줄의 숫자까지 해당
const SKY = [
  [0, '맑음'], [1, '대체로 맑음'], [2, '구름 조금'], [3, '흐림'], [48, '안개'],
  [55, '이슬비'], [57, '어는 비'], [61, '약한 비'], [63, '비'], [65, '강한 비'], [67, '어는 비'],
  [71, '약한 눈'], [73, '눈'], [75, '많은 눈'], [77, '싸락눈'],
  [81, '소나기'], [82, '강한 소나기'], [86, '소낙눈'], [99, '천둥번개'],
];
const WET = 51; // 이 코드부터 비나 눈
const sky = (code) => SKY.find(([max]) => code <= max)?.[1] ?? '알 수 없음';

// 환경부 예보 등급의 상한(μg/m³)
const GRADES = ['좋음', '보통', '나쁨', '매우 나쁨'];
const PM10 = [30, 80, 150];
const PM25 = [15, 35, 75];
function grade(value, limits) {
  const i = limits.findIndex((max) => Math.round(value) <= max);
  return i < 0 ? limits.length : i;
}

const deg = (v) => `${Math.round(v) || 0}°`; // -0°를 0°로
const ok = (...values) => values.every(Number.isFinite);
const rows = (list, size) => Array.isArray(list) && list.length > 0
  && list.every((row) => Array.isArray(row) && row.length === size && ok(...row));
const pickAir = (air) => (Array.isArray(air) && air.length === 2 && ok(...air) ? air : null);

async function getJson(url, signal) {
  const res = await fetch(url, {
    cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// 화면에 쓰는 값만 골라 저장. 빠진 값이 있으면 오류
function pickForecast({ current: c, hourly: h, daily: d }) {
  const data = {
    now: { temp: c.temperature_2m, feel: c.apparent_temperature, code: c.weather_code },
    hours: h.time.map((t, i) => [t * 1000, h.temperature_2m[i], h.precipitation_probability[i], h.weather_code[i]])
      .filter((row) => ok(...row)),
    days: d.time.map((t, i) => [t * 1000, d.temperature_2m_min[i], d.temperature_2m_max[i], d.precipitation_probability_max[i], d.weather_code[i]])
      .filter((row) => ok(...row)),
  };
  if (!ok(...Object.values(data.now)) || !data.hours.length || !data.days.length) throw new Error('응답 형식');
  return data;
}

// 저장값이 깨졌으면 버림. 칸 모양과 숫자까지 확인해 그리다 멈추지 않게 함
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    const age = Date.now() - s.at;
    const n = s.now;
    const valid = age >= 0 && age < KEEP_MS && ok(n?.temp, n?.feel, n?.code) && rows(s.hours, 4) && rows(s.days, 5);
    return valid ? { at: s.at, now: { temp: n.temp, feel: n.feel, code: n.code }, hours: s.hours, days: s.days, air: pickAir(s.air) } : null;
  } catch {
    return null;
  }
}

// 지금부터 STEP시간 간격. 비 올 확률과 비·눈은 그 칸이 맡은 STEP시간에서 가장 높은 값
function columns(hours, now) {
  const start = hours.findLastIndex(([t]) => t <= now);
  if (start < 0) return [];
  const out = [];
  for (let i = start + STEP; out.length < COLS && i + STEP < hours.length; i += STEP) {
    const span = hours.slice(i, i + STEP + 1);
    const worst = Math.max(...span.map((row) => row[3]));
    out.push({
      time: hours[i][0], temp: hours[i][1],
      rain: Math.max(...span.slice(1).map((row) => row[2])), // 확률은 앞 1시간의 값이라 한 칸 뒤부터
      code: worst >= WET ? worst : hours[i][3],
    });
  }
  return out;
}

export default {
  className: 'weather-page',
  mount(root) {
    let data = null;   // { at, now, hours, days, air }
    let request = null;
    let busy = false;  // 날씨를 받는 중. 미세먼지만 남으면 false
    let failed = '';
    let nextAt = 0;    // 다음에 저절로 받을 시각

    const timeEl = el('span', { id: 'weather-time', className: 'dof-badge', role: 'status' });
    const tempEl = el('p', { id: 'weather-temp' });
    const skyEl = el('p', { id: 'weather-sky' });
    const feelEl = el('p', { id: 'weather-feel' });
    const airEls = ['미세먼지', '초미세먼지'].map((name) => ({ name, node: el('span', { className: 'weather-air' }) }));
    const airBox = el('div', { id: 'weather-air' }, ...airEls.map((a) => a.node));
    const colEls = Array.from({ length: COLS }, () => {
      const col = { hour: el('span', { className: 'weather-hour' }), temp: el('b'), sky: el('span'), rain: el('span', { className: 'weather-rain' }) };
      col.node = el('div', { className: 'weather-col' }, col.hour, col.temp, col.sky, col.rain);
      return col;
    });
    const hoursBox = el('div', { id: 'weather-hours' }, ...colEls.map((c) => c.node));
    const nextEl = el('p', { id: 'weather-next' });
    const tipEl = el('p', { id: 'weather-tip', text: '집으면 새로 받기 · 자료 Open-Meteo, CAMS' });
    const mainBtn = el('button', { id: 'weather-main', className: 'pinch-all', type: 'button', 'aria-label': '새로 받기', on: { click: refresh } });
    root.append(
      el('header', { className: 'dof-head' }, el('h1', { text: '서울 날씨' }), timeEl),
      el('div', { id: 'weather-now' }, tempEl, el('div', {}, skyEl, feelEl)),
      airBox, hoursBox, nextEl, tipEl, mainBtn,
    );

    function cancel() {
      request?.abort();
      request = null;
      busy = false;
    }

    function store() {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch { /* 이번 실행에만 */ }
    }

    async function refresh() {
      if (request || root.hidden || document.hidden) return;
      const mine = new AbortController();
      request = mine;
      const timer = setTimeout(() => mine.abort(), TIMEOUT_MS);
      mine.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
      failed = '';
      busy = true;
      wake();
      // 미세먼지는 따로 받아, 늦거나 실패해도 날씨를 먼저 보여 줌
      const air = getJson(AIR, mine.signal).then(({ current: c }) => pickAir([c?.pm10, c?.pm2_5])).catch(() => null);
      try {
        const forecast = pickForecast(await getJson(FORECAST, mine.signal));
        if (request !== mine) return;
        data = { at: Date.now(), ...forecast, air: data?.air ?? null }; // 새 미세먼지가 올 때까지 앞 값
        nextAt = data.at + FRESH_MS;
        busy = false;
        store();
        wake();
        const fresh = await air;
        if (request !== mine) return;
        data.air = fresh;
        store();
      } catch (err) {
        if (request !== mine) return;
        failed = navigator.onLine === false ? '연결 없음' : '받지 못함';
        nextAt = Date.now() + RETRY_MS;
        log('날씨', `받기 실패 ${err.name} ${err.message}`);
      } finally {
        // 예보 실패 시에도 아직 응답이 없는 미세먼지 요청을 정리
        mine.abort();
        if (request === mine) {
          request = null;
          busy = false;
          wake();
        }
      }
    }

    function render(now) {
      const has = Boolean(data);
      const at = has ? `${CLOCK.format(data.at)} 기준` : '';
      setText(timeEl, busy ? '받는 중…' : failed ? [failed, at].filter(Boolean).join(' · ') : at);
      timeEl.classList.toggle('is-old', Boolean(failed) && !busy);
      for (const node of [airBox, hoursBox, nextEl]) node.hidden = !has;
      if (!has) {
        setText(tempEl, busy ? '…' : '–');
        setText(skyEl, busy ? '날씨를 받는 중' : '날씨를 받지 못함');
        setText(feelEl, busy ? '' : '인터넷 연결 확인 후 집기');
        return;
      }
      const day = (ms) => data.days.find(([t]) => DAY.format(t) === DAY.format(ms));
      const today = day(now);
      const next = day(now + 86400000);
      setText(tempEl, deg(data.now.temp));
      setText(skyEl, sky(data.now.code));
      setText(feelEl, `체감 ${deg(data.now.feel)}${today ? `\n최저 ${deg(today[1])} · 최고 ${deg(today[2])}` : ''}`);
      airEls.forEach(({ name, node }, i) => {
        const level = data.air ? grade(data.air[i], [PM10, PM25][i]) : -1;
        node.dataset.level = level;
        setText(node, level < 0 ? `${name} 정보 없음` : `${name} ${GRADES[level]}`);
      });
      const cols = columns(data.hours, now);
      colEls.forEach((c, i) => {
        c.node.hidden = !cols[i];
        if (!cols[i]) return;
        setText(c.hour, HOUR.format(cols[i].time));
        setText(c.temp, deg(cols[i].temp));
        setText(c.sky, sky(cols[i].code));
        setText(c.rain, `${cols[i].rain}%`);
      });
      setText(nextEl, next ? `내일 ${sky(next[4])} · ${deg(next[1])} ~ ${deg(next[2])} · 비·눈 ${next[3]}%` : '');
    }

    return {
      enter(signal) {
        signal.addEventListener('abort', cancel, { once: true });
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) cancel();
        }, { signal });
        data ??= load();
        failed = '';
        nextAt = data ? data.at + FRESH_MS : 0;
        mainBtn.focus({ preventScroll: true });
      },
      key(key) {
        if (key !== 'Enter' || document.activeElement === mainBtn) return false;
        refresh();
        mainBtn.focus({ preventScroll: true });
        return true;
      },
      frame() {
        const now = Date.now();
        if (data && now - data.at > KEEP_MS) data = null;
        if (now >= nextAt && !request) refresh();
        render(now);
        // 다음에 받을 때나, 칸의 시각이 바뀌는 다음 분까지 쉼
        return request ? 60000 : Math.min(60000, Math.max(1000, nextAt - now));
      },
    };
  },
};
