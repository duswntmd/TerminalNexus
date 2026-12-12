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

const { fetchWithAccess } = await import(pathToFileURL(tmp).href);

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

console.log(`통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
