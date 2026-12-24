// 모든 시험 실행: node tests/run.mjs [이름 일부]
// Node 22 이상과 Chrome 또는 Edge 필요. 다른 폴더의 앱을 시험하려면 RAYHUD_ROOT, 메뉴 화면을 저장하려면 RAYHUD_SHOTS에 폴더 지정

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openBrowser } from './browser.mjs';
import { cases } from './cases.mjs';

const AT_ONCE = 5; // 동시에 여는 창 수
const root = path.resolve(process.env.RAYHUD_ROOT ?? path.join(import.meta.dirname, '..'));
const shots = process.env.RAYHUD_SHOTS;
const pick = process.argv[2] ?? '';

// 버전이 다르면 모듈이 두 번 로드됨
function checkVersions(dir = root) {
  const read = (file) => readFileSync(path.join(dir, file), 'utf8');
  const version = read('version.txt').trim();
  const files = [...readdirSync(dir), ...readdirSync(path.join(dir, 'pages')).map((f) => `pages/${f}`)].filter((f) => /\.(js|html)$/.test(f));
  for (const file of files) {
    for (const [, address] of read(file).matchAll(/(?:from '|(?:src|href)=")(\.{0,2}\/?[\w./-]+\.(?:js|css)[^'"]*)['"]/g)) {
      const [target, query] = address.split('?');
      assert.equal(query, `v=${version}`, `${file}의 ${address}`);
      assert.ok(existsSync(path.join(dir, path.dirname(file), target)), `${file}: ${target} 없음`);
    }
  }
}

// 어느 시간대의 컴퓨터에서 올려도 한국 시각이어야 앱이 앞뒤를 바르게 가림
function checkBump() {
  const dir = mkdtempSync(path.join(tmpdir(), 'rayhud-bump-'));
  try {
    cpSync(root, dir, { recursive: true, filter: (from) => !['.git', 'node_modules'].includes(path.basename(from)) });
    const gitShell = path.join(process.env.PROGRAMFILES ?? '', 'Git/bin/sh.exe');
    const stamp = (at) => new Date(at + 9 * 3600000).toISOString().replace(/^\d+-(\d+)-(\d+)T(\d+):(\d+).*/, '$1-$2-$3$4');
    for (const TZ of ['UTC0', 'EST5']) {
      const before = Date.now();
      const done = spawnSync(existsSync(gitShell) ? gitShell : 'sh', ['tools/bump-version.sh'], { cwd: dir, env: { ...process.env, TZ }, encoding: 'utf8' });
      assert.equal(done.status, 0, done.stderr || String(done.error));
      const version = readFileSync(path.join(dir, 'version.txt'), 'utf8').trim();
      assert.ok([stamp(before), stamp(Date.now())].includes(version), `${TZ}에서 ${version} (한국 시각 ${stamp(before)})`);
    }
    checkVersions(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const browser = await openBrowser(root);
const queue = Object.entries({ '파일 버전이 모두 같음': () => checkVersions(), '버전 번호는 어디서 올려도 한국 시각': checkBump, ...cases }).filter(([name]) => name.includes(pick));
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
