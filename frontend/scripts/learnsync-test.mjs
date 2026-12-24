// 학습 기록 합치기 시험: node scripts/learnsync-test.mjs
import { LEARN_KEY, mergeAll, mergeValue } from '../src/lib/learnSync.js';

let pass = 0; let fail = 0;
const ok = (cond, name) => { if (cond) pass++; else { fail++; console.error('실패:', name); } };
const J = JSON.stringify;

// 받는 키 (서버 LearnProgressService.KEY 와 같아야 한다)
ok(LEARN_KEY.test('tn.playbook.ssh-port-change'), '절차서 키');
ok(LEARN_KEY.test('tn.playbook.plan.xfs-repair'), '계획서 키');
ok(LEARN_KEY.test('tn.drill.fstab-check'), '연습 키');
ok(LEARN_KEY.test('tn.bookmarks'), '저장 키');
ok(LEARN_KEY.test('tn.read'), '읽음 키');
ok(mergeValue('tn.read', '["a","b"]', '["b","c"]') === '["a","b","c"]', '읽은 글 합집합');
ok(!LEARN_KEY.test('accessToken') && !LEARN_KEY.test('tn.theme') && !LEARN_KEY.test('tn.learn.synced'), '다른 키는 안 받음');

// 절차서 완료 단계: 합집합, 정렬
ok(mergeValue('tn.playbook.a', '[0,2]', '[1,2]') === '[0,1,2]', '완료 단계 합집합');
ok(mergeValue('tn.playbook.a', '[0]', null) === '[0]', '서버에 없으면 이 기기 값');
ok(mergeValue('tn.playbook.a', null, '[3]') === '[3]', '이 기기에 없으면 서버 값');
ok(mergeValue('tn.playbook.a', 'oops', '[1]') === '[1]', '깨진 값은 빈 것으로');

// 계획서: 이 기기에서 채운 칸 우선, 빈 칸은 서버 값
ok(mergeValue('tn.playbook.plan.a', J({ site: 'A', note: '' }), J({ site: 'B', note: 'n', worker: 'w' })) === J({ site: 'A', note: 'n', worker: 'w' }), '계획서 칸 합치기');

// 연습: 단계마다 더 빠른 시간·더 적은 실수
const d = JSON.parse(mergeValue('tn.drill.a', J({ l1: { ms: 5000, miss: 2 } }), J({ l1: { ms: 8000, miss: 0 }, l3: { ms: 9000, miss: 1 } })));
ok(d.l1.ms === 5000 && d.l1.miss === 0 && d.l3.ms === 9000, '연습 기록 합치기');

// 저장한 글: 나중에 바뀐 쪽 (지운 것이 되살아나지 않게)
const older = J({ at: 100, items: [{ path: '/learn/a' }, { path: '/learn/b' }] });
const newer = J({ at: 200, items: [{ path: '/learn/a' }] });
ok(mergeValue('tn.bookmarks', older, newer) === newer, '저장 목록은 최신 쪽');
ok(mergeValue('tn.bookmarks', newer, older) === newer, '저장 목록 순서 무관');

// 전체 합치기: 모르는 키는 버림
const all = mergeAll({ 'tn.playbook.a': '[0]', 'accessToken': 'x' }, { 'tn.drill.b': J({ l2: { ms: 1, miss: 0 } }) });
ok(Object.keys(all).sort().join(',') === 'tn.drill.b,tn.playbook.a', '전체 합치기 키');

console.log(`learnsync-test: 통과 ${pass}, 실패 ${fail}`);
if (fail) process.exit(1);
