// 오프라인 저장 — public/sw.js 와 같은 캐시 이름을 쓴다 (바꾸면 둘 다)
export const PAGES = 'tn-pages-v1';
export const ASSETS = 'tn-assets-v1';
const SAVED_KEY = 'tn.offline.saved';

export const offlineSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'caches' in window;

export const registerServiceWorker = () => {
  if (!offlineSupported()) return;
  const go = () => navigator.serviceWorker.register('/sw.js').catch(() => { /* 등록 실패해도 사이트는 그대로 */ });
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
};

export const pageKey = (path) => {
  let p = path.replace(/\.html$/, '');
  if (p.length > 1) p = p.replace(/\/$/, '');
  return location.origin + p;
};

/** HTML 안의 /assets/ 파일 주소 (스크립트·스타일·미리 받기) */
export const assetRefs = (html) => [...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]))];

/** 저장할 화면 목록: 목록 화면 + 절차서·학습 글·연습 전부 */
export const offlineTargets = async () => {
  const [{ PLAYBOOKS }, { ARTICLES }, { DRILLS }, { COMMANDS }, { ERRORS }] = await Promise.all([
    import('../content/playbooks.js'), import('../content/articles.js'), import('../content/drills.js'), import('../content/commands.js'), import('../content/errors.js'),
  ]);
  return [
    '/', '/playbook', '/learn', '/drill', '/incident', '/commands', '/errors', '/paths', '/my', '/tools', '/cert',
    ...PLAYBOOKS.map((p) => `/playbook/${p.slug}`),
    ...ARTICLES.map((a) => `/learn/${a.slug}`),
    ...DRILLS.map((d) => `/drill/${d.slug}`),
    ...COMMANDS.map((c) => `/commands/${c.name}`),
    ...ERRORS.map((e) => `/errors/${e.slug}`),
  ];
};

// 화면 코드 조각도 미리 받아 둔다 (첫 화면 HTML 에는 안 나오는, 이동할 때 받는 파일들)
const warmChunks = () => Promise.allSettled([
  import('../pages/playbook/PlaybookPage'), import('../pages/learn/LearnPage'), import('../pages/drill/DrillPage'), import('../pages/commands/CommandsPage'), import('../pages/errors/ErrorsPage'),
  import('../pages/paths/PathsPage'), import('../pages/my/MyLearnPage'), import('../pages/tools/ToolsPage'),
  import('./rocky/shell'),
]);

/**
 * 전부 저장. onProgress(done, total). 실패한 주소 수를 돌려준다.
 * 서비스 워커가 아직 없어도 Cache API 로 바로 넣으므로, 다음 방문부터(워커가 켜진 뒤) 오프라인에서 열린다.
 */
export const saveAllOffline = async (onProgress = () => {}) => {
  if (!offlineSupported()) throw new Error('unsupported');
  await warmChunks();
  const urls = await offlineTargets();
  const pages = await caches.open(PAGES);
  const assets = await caches.open(ASSETS);
  const seenAssets = new Set();
  let done = 0; let failed = 0;
  const one = async (path) => {
    try {
      const res = await fetch(path, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      const html = await res.clone().text();
      await pages.put(pageKey(path), res);
      for (const a of assetRefs(html)) {
        if (seenAssets.has(a)) continue;
        seenAssets.add(a);
        if (!(await assets.match(a))) await assets.add(a).catch(() => {});
      }
    } catch { failed++; }
    onProgress(++done, urls.length);
  };
  // 라즈베리파이 서버에 부담 주지 않게 4개씩
  for (let i = 0; i < urls.length; i += 4) await Promise.all(urls.slice(i, i + 4).map(one));
  try { localStorage.setItem(SAVED_KEY, JSON.stringify({ at: Date.now(), count: urls.length - failed })); } catch { /* 저장 불가 */ }
  return { total: urls.length, failed };
};

export const offlineSaved = () => {
  try { return JSON.parse(localStorage.getItem(SAVED_KEY) || 'null'); } catch { return null; }
};

export const offlinePageCount = async () => {
  if (!offlineSupported()) return 0;
  return (await (await caches.open(PAGES)).keys()).length;
};

export const clearOffline = async () => {
  await caches.delete(PAGES);
  await caches.delete(ASSETS);
  try { localStorage.removeItem(SAVED_KEY); } catch { /* 저장 불가 */ }
};
