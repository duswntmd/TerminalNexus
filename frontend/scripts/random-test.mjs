// 비밀번호·UUID 생성 로직 시험: node scripts/random-test.mjs
import { CHARSETS, entropyBits, makeHex, makePassword, makeUuid, randomInt, strengthOf } from '../src/pages/tools/randomLogic.js';

let pass = 0; let fail = 0;
const ok = (cond, name) => { if (cond) pass++; else { fail++; console.error('실패:', name); } };

// randomInt 범위와 고른 분포 (6면 주사위 60,000번, 각 면 기대 10,000)
const counts = Array(6).fill(0);
for (let i = 0; i < 60000; i++) counts[randomInt(6)]++;
ok(counts.every((c) => c > 9400 && c < 10600), `randomInt 분포 ${counts}`);
ok((() => { try { randomInt(0); return false; } catch { return true; } })(), '0은 거절');

// 비밀번호 길이·종류
const all = ['lower', 'upper', 'digit', 'symbol'];
for (let k = 0; k < 500; k++) {
  const len = 4 + (k % 60);
  const p = makePassword(len, all);
  ok(p.length === len, `길이 ${len}`);
  ok(all.every((s) => [...p].some((c) => CHARSETS[s].includes(c))), `종류마다 한 글자 이상 ${p}`);
}
ok(makePassword(3, all) === null, '종류 수보다 짧으면 null');
ok(makePassword(10, []) === null, '종류 없으면 null');
ok(/^[0-9]{12}$/.test(makePassword(12, ['digit'])), '숫자만');

// 헷갈리는 글자 빼기
for (let k = 0; k < 200; k++) {
  ok(!/[Il1O0o|`'"]/.test(makePassword(40, all, { noAmbiguous: true })), '헷갈리는 글자 없음');
}

// 엔트로피
ok(entropyBits(16, all) === Math.floor(16 * Math.log2(26 + 26 + 10 + CHARSETS.symbol.length)), '엔트로피 계산');
ok(entropyBits(10, ['digit']) === 33, '숫자 10자리 33비트');
ok(strengthOf(30) === 'weak' && strengthOf(60) === 'fair' && strengthOf(80) === 'strong' && strengthOf(128) === 'very_strong', '강도 구간');

// UUID v4 형식과 중복
const seen = new Set();
for (let k = 0; k < 2000; k++) {
  const u = makeUuid();
  ok(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(u), `UUID 형식 ${u}`);
  seen.add(u);
}
ok(seen.size === 2000, 'UUID 중복 없음');

// randomUUID가 없을 때의 대체 경로
const real = globalThis.crypto.randomUUID;
Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined, configurable: true });
ok(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(makeUuid()), 'UUID 대체 경로');
Object.defineProperty(globalThis.crypto, 'randomUUID', { value: real, configurable: true });

ok(/^[0-9a-f]{64}$/.test(makeHex(32)), 'hex 32바이트');

console.log(`random-test: 통과 ${pass}, 실패 ${fail}`);
if (fail) process.exit(1);
