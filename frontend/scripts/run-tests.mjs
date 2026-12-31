// 프론트 시험을 한 번에 돌린다: npm test (빠른 모드) / npm run test:full (오래 걸리는 탐색까지)
// scripts/*-test.mjs 와 고스톱 엔진 시험을 찾아서 4개씩 동시에 실행하고, 하나라도 실패하면 종료 코드 1
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { cpus } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const full = process.argv.includes('--full');
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));

const files = [
  ...readdirSync(path.join(root, 'scripts')).filter((f) => f.endsWith('-test.mjs')).map((f) => `scripts/${f}`),
  'src/pages/play/gostop/test/engine.test.mjs',
].filter((f) => !only.length || only.some((o) => f.includes(o)))
  // 오래 걸리는 오목 시험은 네 조각으로 나눠 동시에 (검사 항목은 같음). 먼저 시작해 전체 시간을 줄인다
  .flatMap((f) => (f.endsWith('/omok-test.mjs') ? [0, 1, 2, 3].map((k) => `${f} --part=${k}/4`) : [f]))
  .sort((a, b) => b.includes('--part') - a.includes('--part'));

const run = (file) => new Promise((resolve) => {
  const started = Date.now();
  const args = [...file.split(' '), ...(full ? [] : ['--quick'])];
  const child = spawn(process.execPath, args, { cwd: root });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child.on('close', (code) => resolve({ file, code, out, ms: Date.now() - started }));
});

const limit = Math.max(1, Math.min(4, cpus().length));
const queue = [...files];
const results = [];
await Promise.all(Array.from({ length: limit }, async () => {
  while (queue.length) {
    const r = await run(queue.shift());
    const last = r.out.trim().split('\n').pop() ?? '';
    console.log(`${r.code === 0 ? 'ok  ' : 'FAIL'} ${r.file.split("/").slice(r.file.includes("--part") ? -2 : -1).join("/").padEnd(28)} ${(r.ms / 1000).toFixed(1).padStart(5)}s  ${last.slice(0, 70)}`);
    results.push(r);
  }
}));

const failed = results.filter((r) => r.code !== 0);
for (const r of failed) {
  console.log(`\n── ${r.file} (종료 코드 ${r.code}) ──\n${r.out.trim().split('\n').slice(-30).join('\n')}`);
}
console.log(`\n시험 ${results.length}개(파일 ${new Set(results.map((r) => r.file.split(' ')[0])).size}개): 통과 ${results.length - failed.length}, 실패 ${failed.length}${full ? '' : ' (빠른 모드, 전체는 npm run test:full)'}`);
process.exit(failed.length ? 1 : 0);
