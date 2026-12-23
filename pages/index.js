// 화면 목록. 시작 화면은 웹앱 + 묶음 3개로 고정하고, 새 화면은 묶음의 pages에만 추가

import apps from './apps.js?v=12-23f';
import space from './space.js?v=12-23f';
import nod from './nod.js?v=12-23f';
import alert from './alert.js?v=12-23f';
import twist from './twist.js?v=12-23f';
import glance from './glance.js?v=12-23f';
import dof from './dof.js?v=12-23f';
import perm from './perm.js?v=12-23f';
import check from './check.js?v=12-23f';
import calib from './calib.js?v=12-23f';
import logs from './logs.js?v=12-23f';

export const GROUPS = [
  { id: 'g-demo', title: '데모', pages: [space] },
  { id: 'g-control', title: '조작', pages: [nod, alert, twist, glance] },
  { id: 'g-check', title: '점검', pages: [calib, dof, perm, check, logs] },
];

export const HOME = [apps, ...GROUPS]; // 위, 오른쪽, 아래, 왼쪽 순서
export const PAGES = [apps, ...GROUPS.flatMap((g) => g.pages)];
