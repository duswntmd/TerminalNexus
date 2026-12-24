// 학습 경로 진도: 절차서는 모든 단계 완료, 연습은 ★ 하나 이상, 글은 끝까지 읽음(tn.read)
import { notifyLearnChange } from './learnSync.js';

const READ_KEY = 'tn.read';
const get = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };

export const readSet = () => new Set(get(READ_KEY, []));
export const markRead = (slug) => {
  const s = readSet();
  if (s.has(slug)) return;
  s.add(slug);
  try { localStorage.setItem(READ_KEY, JSON.stringify([...s])); } catch { /* 저장 불가 */ }
  notifyLearnChange();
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
  return { done, n, total: path.steps.length, next: path.steps.find((_, i) => !done[i]) || null };
};
