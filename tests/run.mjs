// 모든 시험 실행: node tests/run.mjs [이름 일부]
// Node 22 이상과 Chrome 또는 Edge 필요. 다른 폴더의 앱을 시험하려면 RAYHUD_ROOT, 메뉴 화면을 저장하려면 RAYHUD_SHOTS에 폴더 지정

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { openBrowser } from './browser.mjs';
import { cases } from './cases.mjs';

const AT_ONCE = 5; // 동시에 여는 창 수
const root = path.resolve(process.env.RAYHUD_ROOT ?? path.join(import.meta.dirname, '..'));
const shots = process.env.RAYHUD_SHOTS;
const pick = process.argv[2] ?? '';

// 버전이 다르면 모듈이 두 번 로드됨
function checkVersions() {
  const read = (file) => readFileSync(path.join(root, file), 'utf8');
  const version = read('version.txt').trim();
  const files = [...readdirSync(root), ...readdirSync(path.join(root, 'pages')).map((f) => `pages/${f}`)].filter((f) => /\.(js|html)$/.test(f));
  for (const file of files) {
    for (const [, address] of read(file).matchAll(/(?:from '|(?:src|href)=")(\.{0,2}\/?[\w./-]+\.(?:js|css)[^'"]*)['"]/g)) {
      const [target, query] = address.split('?');
      assert.equal(query, `v=${version}`, `${file}의 ${address}`);
      assert.ok(existsSync(path.join(root, path.dirname(file), target)), `${file}: ${target} 없음`);
    }
  }
}

const browser = await openBrowser(root);
const queue = Object.entries({ '파일 버전이 모두 같음': checkVersions, ...cases }).filter(([name]) => name.includes(pick));
const total = queue.length;
let failed = 0;

async function work() {
  while (queue.length) {
    const [name, test] = queue.shift();
    const began = Date.now();
    let page = null;
    try {
      if (test.length) {
        page = await browser.openPage();
        if (shots) page.shots = async (file) => writeFileSync(path.join(shots, `${file}.png`), await page.screenshot());
      }
      await test(page);
      console.log(`통과  ${name} (${((Date.now() - began) / 1000).toFixed(1)}초)`);
    } catch (err) {
      failed++;
      console.log(`실패  ${name}\n      ${String(err.message).replaceAll('\n', '\n      ')}`);
    }
    await page?.close();
  }
}

try {
  await Promise.all(Array.from({ length: AT_ONCE }, work));
} finally {
  await browser.close();
}
console.log(failed || !total ? `\n${total}개 중 ${failed}개 실패` : `\n${total}개 모두 통과`);
process.exit(failed || !total ? 1 : 0);
