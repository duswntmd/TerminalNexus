// 학습 기록 합치기 시험: node scripts/learnsync-test.mjs
import { LEARN_KEY, clearLearnLocal, mergeAll, mergeValue, notifyLearnChange, pullAndMerge } from '../src/lib/learnSync.js';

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

// 같은 브라우저에서 계정을 바꿔도 기록이 섞이지 않는다
{
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); }, key: (n) => [...store.keys()][n] ?? null, get length() { return store.size; } };
  globalThis.window = { dispatchEvent() {} };
  const server = {}; let who = null;
  globalThis.fetch = async (_u, opt = {}) => {
    if (opt.method === 'PUT') { server[who] = JSON.parse(opt.body).data; return new Response('{}', { status: 200 }); }
    return server[who] ? new Response(JSON.stringify({ data: server[who] }), { status: 200 }) : new Response(null, { status: 204 });
  };
  const loginAs = async (u) => { who = u; store.set('accessToken', u); await pullAndMerge(u); };
  store.set('tn.read', '["로그인 전"]');
  await loginAs('a');
  ok(server.a.includes('로그인 전'), '로그인 전 기록은 처음 로그인한 계정에 합침');
  store.set('tn.playbook.plan.x', '{"host":"a의 서버"}'); await loginAs('a');
  store.delete('accessToken');
  await loginAs('b');
  ok(!server.b.includes('a의 서버') && !server.b.includes('로그인 전') && !store.has('tn.playbook.plan.x'), '다른 계정으로 로그인하면 앞사람 기록이 섞이지 않음');
  await loginAs('a');
  ok(store.get('tn.playbook.plan.x')?.includes('a의 서버'), '다시 앞 계정으로 로그인하면 기록이 돌아옴');
  notifyLearnChange(); store.delete('accessToken'); const before = J(server);
  await new Promise((r) => { setTimeout(r, 2100); });
  ok(J(server) === before, '바꾼 직후 로그아웃하면 보내지 않음');
  clearLearnLocal();
  ok(!store.has('tn.read'), '탈퇴하면 이 기기 기록도 지움');
}

ok(LEARN_KEY.test('tn.pathdone'), '경로 완주 키');
ok(LEARN_KEY.test('tn.incident'), '실전 기록 키');
{ const m = JSON.parse(mergeValue('tn.incident', JSON.stringify({ disk: { n: 2, ms: 90000, hints: 1, at: '2027-01-01' } }), JSON.stringify({ disk: { n: 3, ms: 120000, hints: 0, at: '2026-12-31' }, net: { n: 1, ms: 50000, hints: 2, at: '2026-12-30' } })));
  ok(m.disk.n === 3 && m.disk.ms === 90000 && m.disk.hints === 0 && m.disk.at === '2027-01-01' && m.net.n === 1, '실전 기록은 좋은 쪽을 남김'); }
{ const m = JSON.parse(mergeValue('tn.pathdone', JSON.stringify({ a: '2027-01-05', b: '2026-12-30' }), JSON.stringify({ a: '2026-12-31', c: '2027-01-01', d: 'x' })));
  ok(m.a === '2026-12-31' && m.b === '2026-12-30' && m.c === '2027-01-01' && !('d' in m), '완주 날짜는 이른 날을 남기고 이상한 값은 버림'); }
console.log(`learnsync-test: 통과 ${pass}, 실패 ${fail}`);
if (fail) process.exit(1);
