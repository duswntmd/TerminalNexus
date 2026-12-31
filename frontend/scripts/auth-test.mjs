// 토큰 갱신 시험: node scripts/auth-test.mjs
// 서버는 리프레시 토큰을 쓸 때마다 바꾸므로, 만료된 토큰으로 요청 여러 개가 동시에 401을 받아도
// /jwt/refresh는 한 번만 나가고 모두 성공해야 한다 (전에는 두 번째부터 실패해 로그인 화면으로 튕김).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const src = fs.readFileSync(new URL('../src/util/fetchUtil.js', import.meta.url), 'utf8')
  .replaceAll('import.meta.env.VITE_BACKEND_API_BASE_URL', '"/api"');
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tn-auth-')), 'fetchUtil.mjs');
fs.writeFileSync(tmp, src);

let pass = 0, fail = 0;
const check = (ok, name, detail) => { if (ok) pass++; else { fail++; console.log('실패:', name, detail ?? ''); } };

const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
globalThis.location = { href: '', pathname: '/x', search: '' };
let refreshCalls = 0;
let refreshStatus = 200;
let valid = new Set();
globalThis.fetch = async (url, opt = {}) => {
  if (String(url).endsWith('/jwt/refresh')) {
    refreshCalls++;
    await new Promise((r) => setTimeout(r, 20));
    if (refreshStatus !== 200) return new Response('', { status: refreshStatus });
    const { refreshToken } = JSON.parse(opt.body);
    if (!valid.has(refreshToken)) return new Response('', { status: 401 });
    valid = new Set(['r2']);
    return new Response(JSON.stringify({ accessToken: 'new', refreshToken: 'r2' }), { status: 200 });
  }
  return new Response('{}', { status: opt.headers?.Authorization === 'Bearer new' ? 200 : 401 });
};
const reset = () => { Object.assign(store, { accessToken: 'old', refreshToken: 'r1' }); valid = new Set(['r1']); refreshCalls = 0; refreshStatus = 200; location.href = ''; };

const { fetchWithAccess, fetchOptional, freshAccessToken, refreshAccessToken } = await import(pathToFileURL(tmp).href);
const other = await import(`${pathToFileURL(tmp).href}?tab2`); // 다른 탭

// 1. 동시에 401 세 번 → 갱신 한 번, 모두 성공
reset();
const res = await Promise.all([1, 2, 3].map(() => fetchWithAccess('/api/a', {})));
check(res.every((r) => r.status === 200), '동시 요청 모두 성공', res.map((r) => r.status));
check(refreshCalls === 1, '갱신 요청 한 번', refreshCalls);
check(location.href === '' && store.refreshToken === 'r2', '로그인 화면으로 가지 않고 새 토큰 저장', location.href);

// 2. 갱신이 429면 로그아웃하지 않음
reset(); refreshStatus = 429;
const busy = await fetchWithAccess('/api/a', {}).catch((e) => e);
check(busy?.response?.status === 429, '429는 그대로 오류로', busy?.message);
check(location.href === '' && store.refreshToken === 'r1', '429에 토큰 유지');

// 3. 리프레시 토큰이 정말 만료면 로그인 화면으로
reset(); valid = new Set();
await fetchWithAccess('/api/a', {}).catch(() => {});
check(location.href.startsWith('/login?redirect='), '만료면 로그인 화면', location.href);
check(!store.refreshToken, '만료면 토큰 삭제');

// 4. 배포 중(502)이면 로그아웃하지 않음
reset(); refreshStatus = 502;
const down = await fetchWithAccess('/api/a', {}).catch((e) => e);
check(down?.response?.status === 502 && location.href === '' && store.refreshToken === 'r1', '502에 토큰 유지', down?.message);

// 5. 탭 두 개가 동시에 갱신해도 둘 다 성공 (잠금이 있는 브라우저, 없는 브라우저)
const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
let tail = Promise.resolve();
const locks = { request: (_n, fn) => { const p = tail.then(fn); tail = p.catch(() => {}); return p; } };
for (const nav of [{ locks }, {}]) {
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
  reset();
  const two = await Promise.all([fetchWithAccess('/api/a', {}), other.fetchWithAccess('/api/b', {})].map((p) => p.catch((e) => e)));
  check(two.every((r) => r.status === 200) && location.href === '' && store.refreshToken === 'r2', `탭 두 개 동시 갱신 (잠금 ${nav.locks ? '있음' : '없음'})`, two.map((r) => r.status ?? r.message));
}
if (origNav) Object.defineProperty(globalThis, 'navigator', origNav);

// 6. 로그인이 선택인 요청: 만료면 갱신해 보내고, 갱신이 안 되면 토큰 없이 + 로그아웃, 화면은 옮기지 않음
reset();
check((await fetchOptional('/api/a')).status === 200 && refreshCalls === 1, '선택 요청도 갱신');
reset(); valid = new Set();
check((await fetchOptional('/api/a')).status === 401 && location.href === '' && !store.accessToken, '선택 요청은 로그인 화면으로 보내지 않음');

// 7. 갱신을 기다리는 동안 로그아웃하면 토큰이 되살아나지 않음
reset();
const late = refreshAccessToken('old').catch((e) => e);
await new Promise((r) => setTimeout(r, 5));
delete store.accessToken; delete store.refreshToken;
await late;
check(!store.accessToken && !store.refreshToken, '로그아웃 뒤 토큰이 되살아나지 않음');

// 8. 실시간 연결: 남은 시간이 넉넉하면 그대로, 만료됐으면 갱신
const tok = (sec) => `h.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + sec })).toString('base64url')}.s`;
reset(); const okTok = tok(3000); store.accessToken = okTok;
check(await freshAccessToken() === okTok && refreshCalls === 0, '남은 토큰은 그대로');
reset(); store.accessToken = tok(-10);
check(await freshAccessToken() === 'new' && refreshCalls === 1, '만료된 토큰은 갱신');

// 9. 로그인 뒤 돌아갈 곳: 이 사이트 안만
const { safePath, returnPath } = await import('../src/util/loginReturn.js');
check(safePath('/play/omok?mode=online&room=ab#x') === '/play/omok?mode=online&room=ab#x', '사이트 안 주소는 그대로');
for (const p of ['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '/login?redirect=/x', '/cookie', '', null]) check(safePath(p) === '/', '바깥 주소 막기', p);
check(returnPath({ state: { from: { pathname: '/cert/result/3', search: '?a=1', hash: '' } }, search: '' }) === '/cert/result/3?a=1', '보호된 화면의 물음표 뒤 값 유지');

console.log(`통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
