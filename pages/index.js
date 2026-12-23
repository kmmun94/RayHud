// 화면 목록. 시작 화면은 웹앱 + 묶음 3개로 고정하고, 새 화면은 묶음의 pages에만 추가

import apps from './apps.js?v=12-23-1720';
import space from './space.js?v=12-23-1720';
import cover from './cover.js?v=12-23-1720';
import presets from './presets.js?v=12-23-1720';
import rhythm from './rhythm.js?v=12-23-1720';
import nod from './nod.js?v=12-23-1720';
import alert from './alert.js?v=12-23-1720';
import twist from './twist.js?v=12-23-1720';
import pointer from './pointer.js?v=12-23-1720';
import glance from './glance.js?v=12-23-1720';
import dof from './dof.js?v=12-23-1720';
import perm from './perm.js?v=12-23-1720';
import check from './check.js?v=12-23-1720';
import calib from './calib.js?v=12-23-1720';
import logs from './logs.js?v=12-23-1720';
import update from './update.js?v=12-23-1720';

export const GROUPS = [
  { id: 'g-demo', title: '데모', pages: [space, cover, presets, rhythm] },
  { id: 'g-control', title: '조작', pages: [nod, alert, twist, pointer, glance] },
  { id: 'g-check', title: '점검', pages: [calib, dof, perm, check, logs, update] },
];

export const HOME = [apps, ...GROUPS]; // 위, 오른쪽, 아래, 왼쪽 순서
export const PAGES = [apps, ...GROUPS.flatMap((g) => g.pages)];
