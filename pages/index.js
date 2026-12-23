// 화면 목록. 시작 화면은 웹앱 + 묶음 3개로 고정하고, 새 화면은 묶음의 pages에만 추가

import apps from './apps.js?v=12-23d';
import space from './space.js?v=12-23d';
import nod from './nod.js?v=12-23d';
import alert from './alert.js?v=12-23d';
import twist from './twist.js?v=12-23d';
import glance from './glance.js?v=12-23d';
import dof from './dof.js?v=12-23d';
import perm from './perm.js?v=12-23d';
import check from './check.js?v=12-23d';
import logs from './logs.js?v=12-23d';

export const GROUPS = [
  { id: 'g-demo', title: '데모', pages: [space] },
  { id: 'g-control', title: '조작', pages: [nod, alert, twist, glance] },
  { id: 'g-check', title: '점검', pages: [dof, perm, check, logs] },
];

export const HOME = [apps, ...GROUPS]; // 위, 오른쪽, 아래, 왼쪽 순서
export const PAGES = [apps, ...GROUPS.flatMap((g) => g.pages)];
