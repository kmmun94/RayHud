// 허브(링 메뉴)에 등록된 인터랙션 페이지 목록
// 새 인터랙션을 추가할 때는 pages/<이름>.js를 만들고 이 배열에 등록

import apps from './apps.js';
import space from './space.js';
import nod from './nod.js';
import glance from './glance.js';
import dof from './dof.js';
import perm from './perm.js';
import alert from './alert.js';
import twist from './twist.js';
import check from './check.js';

export const PAGES = [
  apps,
  space,
  nod,
  glance,
  dof,
  perm,
  alert,
  twist,
  check,
];
