// 학습 경로 진도: 절차서는 모든 단계 완료, 연습은 ★ 하나 이상, 글은 끝까지 읽음(tn.read)
import { notifyLearnChange } from './learnSync.js';

const READ_KEY = 'tn.read';
const DONE_KEY = 'tn.pathdone'; // { 경로 slug: 처음 모두 끝낸 날 YYYY-MM-DD }
const get = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };

export const readSet = () => new Set(get(READ_KEY, []));
export const markRead = (slug) => {
  const s = readSet();
  if (s.has(slug)) return;
  s.add(slug);
  try { localStorage.setItem(READ_KEY, JSON.stringify([...s])); } catch { /* 저장 불가 */ }
  notifyLearnChange();
};

export const pathDoneMap = () => { const m = get(DONE_KEY, {}); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** 모든 단계를 끝낸 경로의 완주 날짜를 처음 한 번만 적는다. 새로 적은 게 있으면 true */
export const recordPathDone = (progressBySlug) => {
  const m = pathDoneMap(); let added = false;
  Object.entries(progressBySlug).forEach(([slug, pr]) => { if (pr.n === pr.total && pr.total > 0 && !m[slug]) { m[slug] = today(); added = true; } });
  if (!added) return false;
  try { localStorage.setItem(DONE_KEY, JSON.stringify(m)); } catch { return false; }
  notifyLearnChange();
  return true;
};

/** stepCount: 절차서 slug → 단계 수 */
export const isStepDone = ([kind, slug], stepCount, read = readSet()) => {
  if (kind === 'learn') return read.has(slug);
  if (kind === 'playbook') return get(`tn.playbook.${slug}`, []).length >= (stepCount[slug] || Infinity);
  if (kind === 'drill') return Object.keys(get(`tn.drill.${slug}`, {})).length > 0;
  return false;
};

export const pathProgress = (path, stepCount) => {
  const read = readSet();
  const done = path.steps.map((s) => isStepDone(s, stepCount, read));
  const n = done.filter(Boolean).length;
  return { done, n, total: path.steps.length, next: path.steps.find((_, i) => !done[i]) || null, doneAt: pathDoneMap()[path.slug] || null };
};
