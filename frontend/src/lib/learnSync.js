// 학습 기록(절차서 완료 단계·작업 계획서·명령 연습 기록·저장한 글)을 로그인한 계정에 맞춘다.
// 기록은 늘 브라우저(localStorage)에 먼저 쓰고, 로그인했으면 서버(/api/learn/progress)에 통째로 올린다.
// 처음 불러올 때만 서버 것과 합친다: 완료 단계는 합집합, 연습은 더 좋은 기록, 계획서는 이 기기 값 우선, 저장한 글은 나중에 바뀐 쪽.
import { fetchWithAccess } from '../util/fetchUtil.js';

export const LEARN_KEY = /^tn\.(playbook|playbook\.plan|drill)\.[a-z0-9-]{1,80}$|^tn\.(bookmarks|read)$/;
export const CHANGE_EVENT = 'tn-learn-change';
const SYNCED = 'tn.learn.synced';
const API = '/api/learn/progress';

const parse = (v, fallback) => { try { return v == null ? fallback : JSON.parse(v); } catch { return fallback; } };

export const collect = () => {
  const out = {};
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (LEARN_KEY.test(k)) out[k] = localStorage.getItem(k);
    }
  } catch { /* 저장소 못 씀 */ }
  return out;
};

const better = (a, b) => {
  if (!a) return b;
  if (!b) return a;
  return { ms: Math.min(a.ms, b.ms), miss: Math.min(a.miss ?? 0, b.miss ?? 0) };
};

/** 키 하나의 두 값(JSON 문자열)을 합친다. a = 이 기기, b = 서버 */
export const mergeValue = (key, a, b) => {
  if (a == null) return b;
  if (b == null) return a;
  if (key === 'tn.bookmarks') {
    const x = parse(a, { at: 0 }); const y = parse(b, { at: 0 });
    return (x.at || 0) >= (y.at || 0) ? a : b;
  }
  if (key === 'tn.read') {
    return JSON.stringify([...new Set([...parse(a, []), ...parse(b, [])].filter((x) => typeof x === 'string'))]);
  }
  if (key.startsWith('tn.playbook.plan.')) {
    const x = parse(a, {}); const y = parse(b, {});
    const out = { ...y };
    for (const [k, v] of Object.entries(x)) if (v) out[k] = v;
    return JSON.stringify(out);
  }
  if (key.startsWith('tn.playbook.')) {
    const set = new Set([...parse(a, []), ...parse(b, [])].filter(Number.isInteger));
    return JSON.stringify([...set].sort((m, n) => m - n));
  }
  if (key.startsWith('tn.drill.')) {
    const x = parse(a, {}); const y = parse(b, {});
    const out = {};
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) out[k] = better(x[k], y[k]);
    return JSON.stringify(out);
  }
  return a;
};

export const mergeAll = (local, remote) => {
  const out = {};
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    if (!LEARN_KEY.test(k)) continue;
    const v = mergeValue(k, local[k], remote[k]);
    if (v != null) out[k] = v;
  }
  return out;
};

export const lastSynced = () => { try { return localStorage.getItem(SYNCED); } catch { return null; } };
const markSynced = () => { try { localStorage.setItem(SYNCED, new Date().toISOString()); } catch { /* 무시 */ } };

const push = async (data) => {
  const res = await fetchWithAccess(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: JSON.stringify(data) }) });
  if (res.ok) markSynced();
  return res.ok;
};

/** 로그인 직후·첫 화면: 서버 기록을 받아 합치고, 합친 결과를 양쪽에 쓴다 */
export const pullAndMerge = async () => {
  const res = await fetchWithAccess(API);
  if (res.status !== 200 && res.status !== 204) return false;
  const remote = res.status === 200 ? parse((await res.json()).data, {}) : {};
  const merged = mergeAll(collect(), remote);
  try { for (const [k, v] of Object.entries(merged)) localStorage.setItem(k, v); } catch { /* 무시 */ }
  window.dispatchEvent(new Event('tn-learn-merged'));
  return push(merged);
};

let timer = null;
/** 기록을 바꾼 화면이 부른다. 로그인했으면 잠시 모았다가 올린다 */
export const notifyLearnChange = () => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(CHANGE_EVENT));
  if (!localStorage.getItem('accessToken')) return;
  clearTimeout(timer);
  timer = setTimeout(() => { push(collect()).catch(() => {}); }, 2000);
};
