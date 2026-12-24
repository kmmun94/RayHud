// 안경 안에 남기는 기록(권한 결과, 센서 상태, 고개 답장 판정, 다이얼 잡기·놓기, 웹앱 링크 누름).
// 외부로 보내지 않고 이 안경의 localStorage에만 저장. 기록 화면(#logs)에서 확인

import { wake } from './loop.js?v=12-24-0951';

const KEY = 'rayhud.log.v1';
const MAX = 200;

let items = [];
try { items = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { items = []; }
if (!Array.isArray(items)) items = [];

// 구버전의 위치 결과에는 좌표나 장치가 돌려준 오류 원문이 붙어 있음.
// 다른 기록과 발생 시각은 유지하고, 위치는 성공·실패만 남김.
function message(kind, text) {
  if (kind === '권한') {
    const result = /^(위치 (?:성공|실패))(?:\s|$)/.exec(text);
    if (result) return result[1];
  }
  return text;
}

let changed = false;
for (const item of items) {
  if (!item || typeof item.m !== 'string') continue;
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
