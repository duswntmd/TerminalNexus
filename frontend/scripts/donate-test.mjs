// 후원 송금 링크 검사 시험: node scripts/donate-test.mjs
import { safeLink } from '../src/lib/donateConfig.js';

let pass = 0; let fail = 0;
const ok = (cond, name) => { if (cond) pass++; else { fail++; console.error('실패:', name); } };

ok(safeLink('https://toss.me/example', 'toss') === 'https://toss.me/example', '토스 링크');
ok(safeLink('https://qr.kakaopay.com/Abc123', 'kakao') === 'https://qr.kakaopay.com/Abc123', '카카오페이 링크');
ok(safeLink('http://toss.me/example', 'toss') === null, 'http 는 거절');
ok(safeLink('https://toss.me.evil.example/x', 'toss') === null, '비슷한 다른 주소 거절');
ok(safeLink('https://qr.kakaopay.com/x', 'toss') === null, '종류가 다르면 거절');
ok(safeLink('javascript:alert(1)', 'toss') === null, '스크립트 주소 거절');
ok(safeLink(undefined, 'kakao') === null, '값 없음');

console.log(`donate-test: 통과 ${pass}, 실패 ${fail}`);
if (fail) process.exit(1);
