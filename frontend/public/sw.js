/* TerminalNexus 서비스 워커 — 한 번 연 화면은 인터넷이 끊겨도 열리게 (전산실·폐쇄망 현장용)
 *
 * - 화면(HTML): 네트워크 먼저, 실패하면 저장본, 저장본도 없으면 "저장된 화면" 목록
 * - /assets/*: 파일 이름에 해시가 있어 바뀌지 않으므로 저장본 먼저
 * - 아이콘·글꼴 등: 저장본을 주고 뒤에서 새로 받아 둠
 * - API·로그인·로그아웃·채팅·관리자: 손대지 않음 (항상 서버로)
 * 캐시 이름을 바꾸면 src/lib/offline.js 도 같이 바꿀 것
 */
const PAGES = 'tn-pages-v1';
const ASSETS = 'tn-assets-v1';
const KEEP = [PAGES, ASSETS];
const BYPASS = /^\/(api|oauth2|login\/oauth2|logout|ws-chat|admin|upload)(\/|$)/;
const STATIC_EXT = /\.(png|jpe?g|svg|ico|webp|woff2?|webmanifest)$/;
const MAX_PAGES = 400;
const MAX_ASSETS = 600;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('tn-') && !KEEP.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

// 오래된 것부터 지워 개수를 맞춘다 (Cache API 는 넣은 순서로 keys 를 돌려준다)
const trim = async (name, max) => {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
};

const pageKey = (url) => {
  const u = new URL(url);
  let p = u.pathname.replace(/\.html$/, '');
  if (p.length > 1) p = p.replace(/\/$/, '');
  return u.origin + p;
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const offlinePage = async (path) => {
  const cache = await caches.open(PAGES);
  const keys = await cache.keys();
  const items = [];
  for (const req of keys.slice(-300)) {
    const res = await cache.match(req);
    const html = res ? await res.text() : '';
    const t = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || new URL(req.url).pathname;
    items.push({ path: new URL(req.url).pathname, title: t.replace(/\s*\|\s*TerminalNexus.*$/, '') });
  }
  items.sort((a, b) => a.path.localeCompare(b.path));
  const list = items.length
    ? items.map((i) => `<li><a href="${esc(i.path)}">${esc(i.title)}</a> <code>${esc(i.path)}</code></li>`).join('')
    : '<li>저장된 화면이 없습니다. 인터넷이 될 때 "내 학습"에서 오프라인 저장을 눌러 두세요.</li>';
  const body = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>오프라인 | TerminalNexus</title><style>
body{margin:0;font-family:system-ui,-apple-system,'Malgun Gothic',sans-serif;background:#1d2026;color:#eceef1;line-height:1.6}
main{max-width:760px;margin:0 auto;padding:32px 20px}h1{font-size:1.4rem;margin:0 0 6px}p{color:#b3bac5;margin:0 0 20px}
ul{list-style:none;padding:0;margin:0}li{padding:8px 0;border-bottom:1px solid #3a404a}a{color:#f2c230;text-decoration:none;font-weight:600}
code{color:#8c94a1;font-size:.8rem;margin-left:6px}</style></head><body><main>
<h1>인터넷에 연결되어 있지 않습니다</h1><p><code>${esc(path)}</code> 은(는) 저장되지 않았습니다. 아래 저장된 화면은 지금도 열 수 있습니다.</p>
<ul>${list}</ul></main></body></html>`;
  return new Response(body, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
};

const handlePage = async (event) => {
  const { request } = event;
  try {
    const res = await fetch(request);
    if (res.ok && (res.headers.get('content-type') || '').includes('text/html')) {
      const copy = res.clone();
      event.waitUntil(caches.open(PAGES).then((c) => c.put(pageKey(request.url), copy)).then(() => trim(PAGES, MAX_PAGES)));
    }
    return res;
  } catch {
    const cache = await caches.open(PAGES);
    const hit = await cache.match(pageKey(request.url), { ignoreVary: true, ignoreSearch: true });
    if (hit) return hit;
    return offlinePage(new URL(request.url).pathname);
  }
};

const handleAsset = async (event) => {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(event.request, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(event.request);
  if (res.ok) {
    const copy = res.clone();
    event.waitUntil(cache.put(event.request, copy).then(() => trim(ASSETS, MAX_ASSETS)));
  }
  return res;
};

const handleStatic = async (event) => {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(event.request, { ignoreVary: true });
  const fresh = fetch(event.request).then((res) => {
    if (res.ok) cache.put(event.request, res.clone());
    return res;
  });
  if (hit) { event.waitUntil(fresh.catch(() => {})); return hit; }
  return fresh;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (BYPASS.test(url.pathname)) return;
  if (request.mode === 'navigate') { event.respondWith(handlePage(event)); return; }
  if (url.pathname.startsWith('/assets/')) { event.respondWith(handleAsset(event)); return; }
  if (STATIC_EXT.test(url.pathname) && !url.pathname.startsWith('/hwatu/')) event.respondWith(handleStatic(event));
});
