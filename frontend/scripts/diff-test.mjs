// 텍스트 비교 도구 로직 시험: node scripts/diff-test.mjs
import { diffLines, toUnified, wordDiff } from '../src/pages/tools/diffLogic.js';

let pass = 0; let fail = 0;
const ok = (cond, name) => { if (cond) pass++; else { fail++; console.error('실패:', name); } };
const kinds = (r) => r.rows.map((x) => (x.type === 'same' ? '=' : x.type === 'add' ? '+' : '-')).join('');

// 같은 글
let r = diffLines('a\nb\nc', 'a\nb\nc');
ok(r.added === 0 && r.removed === 0 && r.same === 3, '같은 글');
ok(toUnified(r.rows) === '', '같으면 unified 비어 있음');

// 한 줄 바뀜
r = diffLines('a\nb\nc', 'a\nB\nc');
ok(kinds(r) === '=-+=', '한 줄 바뀜 순서');
ok(r.rows[1].words && r.rows[2].words, '바뀐 줄 쌍에 단어 비교');

// 추가·삭제
r = diffLines('a\nb\nc\nd', 'a\nc\nd\ne');
ok(r.removed === 1 && r.added === 1 && r.same === 3, '추가와 삭제 수');
ok(r.rows.find((x) => x.type === 'del').text === 'b' && r.rows.find((x) => x.type === 'add').text === 'e', '삭제 b, 추가 e');

// 줄 번호
r = diffLines('x\ny', 'x\nz\ny');
const add = r.rows.find((x) => x.type === 'add');
ok(add.b === 2 && add.text === 'z', '추가 줄 번호');
ok(r.rows.filter((x) => x.type === 'same').map((x) => `${x.a}:${x.b}`).join(',') === '1:1,2:3', '같은 줄 번호 짝');

// 빈 글
r = diffLines('', 'a\nb');
ok(r.added === 2 && r.removed === 0, '빈 왼쪽');
r = diffLines('a\n', '');
ok(r.removed === 1 && r.added === 0, '빈 오른쪽, 끝 줄바꿈');

// CRLF와 LF는 같게
r = diffLines('a\r\nb\r\n', 'a\nb');
ok(r.added === 0 && r.removed === 0, 'CRLF = LF');

// 공백·대소문자 무시
ok(diffLines('a  b\nC', 'a b \nc', { ignoreSpace: true, ignoreCase: true }).added === 0, '공백·대소문자 무시');
ok(diffLines('a  b', 'a b').added === 1, '기본은 공백 구분');

// 단어 비교
const [wa, wb] = wordDiff('listen 80;', 'listen 443 ssl;');
ok(wa.map((x) => x.t).join('') === 'listen 80;' && wb.map((x) => x.t).join('') === 'listen 443 ssl;', '단어 조각을 이으면 원문');
ok(wa.some((x) => x.c && x.t.includes('80')) && wb.some((x) => x.c && x.t.includes('443')), '바뀐 단어 표시');
ok(!wa[0].c && wa[0].t.startsWith('listen'), '같은 단어는 표시 안 함');

// unified 형식
r = diffLines('1\n2\n3\n4\n5\n6\n7\n8\n9\n10', '1\n2\n3\n4\n5\nX\n7\n8\n9\n10');
const u = toUnified(r.rows);
ok(u.split('\n')[2] === '@@ -3,7 +3,7 @@', `hunk 머리 (${u.split('\n')[2]})`);
ok(u.includes('\n-6\n+X\n'), 'unified 본문');

// 무작위: 결과를 따라가면 양쪽 원문이 나와야 한다
let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
for (let k = 0; k < 300; k++) {
  const a = Array.from({ length: rnd(30) }, () => 'w' + rnd(6));
  const b = a.filter(() => rnd(5)).flatMap((x) => (rnd(6) ? [x] : [x, 'n' + rnd(4)]));
  const d = diffLines(a.join('\n'), b.join('\n'));
  const backA = d.rows.filter((x) => x.type !== 'add').map((x) => x.text);
  const backB = d.rows.filter((x) => x.type !== 'del').map((x) => x.text);
  ok(backA.join('\n') === a.join('\n') && backB.join('\n') === b.join('\n'), `무작위 복원 ${k}`);
  ok(d.same + d.removed === a.length && d.same + d.added === b.length, `무작위 개수 ${k}`);
}

// 너무 큰 입력
ok(diffLines('x\n'.repeat(5001), 'y').error === 'too_many', '줄 수 한도');

console.log(`diff-test: 통과 ${pass}, 실패 ${fail}`);
if (fail) process.exit(1);
