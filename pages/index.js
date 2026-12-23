// 화면 목록. 시작 화면은 웹앱 + 묶음 3개로 고정하고, 새 화면은 묶음의 pages에만 추가

import apps from './apps.js';
import space from './space.js';
import nod from './nod.js';
import alert from './alert.js';
import twist from './twist.js';
import glance from './glance.js';
import dof from './dof.js';
import perm from './perm.js';
import check from './check.js';

export const GROUPS = [
  { id: 'g-demo', title: '데모', pages: [space] },
  { id: 'g-control', title: '조작', pages: [nod, alert, twist, glance] },
  { id: 'g-check', title: '점검', pages: [dof, perm, check] },
];

export const HOME = [apps, ...GROUPS]; // 위, 오른쪽, 아래, 왼쪽 순서
export const PAGES = [apps, ...GROUPS.flatMap((g) => g.pages)];
