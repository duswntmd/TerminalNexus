// 저장한 글: tn.bookmarks = { at: 마지막 변경 시각, items: [{ path, title, kind, at }] }
import { notifyLearnChange } from './learnSync.js';

const KEY = 'tn.bookmarks';
export const readBookmarks = () => {
  try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v?.items) ? v.items : []; } catch { return []; }
};
export const isBookmarked = (path) => readBookmarks().some((b) => b.path === path);
export const toggleBookmark = ({ path, title, kind }) => {
  const items = readBookmarks();
  const on = items.some((b) => b.path === path);
  const next = on ? items.filter((b) => b.path !== path) : [{ path, title, kind, at: Date.now() }, ...items].slice(0, 200);
  try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), items: next })); } catch { /* 저장 불가 */ }
  notifyLearnChange();
  return !on;
};
