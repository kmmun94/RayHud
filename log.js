// 안경 안에 남기는 기록(권한 결과, 센서 상태, 고개 답장 판정, 다이얼 잡기·놓기, 웹앱 링크 누름, 처리되지 않은 오류).
// 외부로 보내지 않고 이 안경의 localStorage에만 저장. 기록 화면(#logs)에서 확인

import { wake } from './loop.js?v=12-24-1146';

const KEY = 'rayhud.log.v1';
const MAX = 200;

let items = [];
try { items = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { items = []; }
if (!Array.isArray(items)) items = [];
// 깨진 항목은 버림. 기록 화면이 그리다 멈추지 않게 함
const valid = (x) => x !== null && typeof x === 'object' && Number.isFinite(x.t) && typeof x.k === 'string' && typeof x.m === 'string';
let changed = !items.every(valid);
items = items.filter(valid).slice(-MAX);

// 구버전의 위치 결과에는 좌표나 장치가 돌려준 오류 원문이 붙어 있음.
// 다른 기록과 발생 시각은 유지하고, 위치는 성공·실패만 남김.
function message(kind, text) {
  if (kind === '권한') {
    const result = /^(위치 (?:성공|실패))(?:\s|$)/.exec(text);
    if (result) return result[1];
  }
  return text;
}

for (const item of items) {
  const safe = message(item.k, item.m);
  if (safe !== item.m) {
    item.m = safe;
    changed = true;
  }
}
if (changed) save();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* 저장 실패면 이번 실행에만 */ }
}

export function log(kind, text) {
  const k = String(kind).slice(0, 12);
  const m = message(k, String(text).replace(/\s+/g, ' '));
  items.push({ t: Date.now(), k, m: m.slice(0, 160) });
  if (items.length > MAX) items.splice(0, items.length - MAX);
  save();
  wake(); // 기록 화면을 보고 있으면 바로 표시
}

export function logItems() {
  return items;
}

export function clearLog() {
  items = [];
  save();
}

// 처리되지 않은 오류. 원문에는 좌표 같은 값이 섞일 수 있어 오류 이름과 이 앱의 파일·줄만 남김
const BASE = new URL('.', import.meta.url).href;
const MAX_ERRORS = 20; // 한 번 실행하는 동안 남기는 오류 종류 수
const seen = new Set(); // 같은 오류는 한 번만. 매 프레임 반복돼도 저장하지 않음

function placeOf(text) {
  for (const part of text.split(BASE).slice(1)) {
    const at = /^([a-z/-]+\.js)(?:\?[\w.=-]*)?:(\d+)/.exec(part);
    if (at) return `${at[1]}:${at[2]}`;
  }
  return '';
}

function logError(err, place = '') {
  try {
    const name = /^[A-Za-z]{1,40}$/.test(err?.name ?? '') ? err.name : '이름 없는 오류';
    // stack 앞부분에는 오류 원문이 들어 있어 그 뒤만 봄
    const stack = typeof err?.stack === 'string' ? err.stack : '';
    const calls = err?.message ? stack.split(err.message).pop() : stack;
    const text = `${name} · ${placeOf(place) || placeOf(calls) || '위치 모름'}`;
    if (seen.has(text) || seen.size >= MAX_ERRORS) return;
    seen.add(text); // 기록하다 난 오류가 다시 기록을 부르지 않게 먼저 표시
    log('오류', text);
  } catch { /* 기록하지 못해도 앱은 그대로 */ }
}

addEventListener('error', (e) => logError(e.error, `${e.filename}:${e.lineno}`));
addEventListener('unhandledrejection', (e) => logError(e.reason));
