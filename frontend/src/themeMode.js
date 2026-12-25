// 밝은·어두운 화면 선택. 게임판·채팅·관리자처럼 어두운 화면을 전제로 그린 곳만 빼고 모든 화면에 적용.
// 선택은 브라우저에 저장한다(tn.theme). 깜빡임을 막는 같은 판정이 index.html 머리에도 있다 — 바꾸면 둘 다.
export const DARK_ONLY_RE = /^\/(play|games|forge|chat|fruit-ai|lotto|admin)(\/|$)/;
export const themeable = (pathname) => !DARK_ONLY_RE.test(pathname);
export const THEME_KEY = 'tn.theme';
// 직접 고른 적이 없으면 기기 설정(prefers-color-scheme)을 따른다
export const getThemePref = () => {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark') return v;
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch { return 'dark'; }
};
export const setThemePref = (v) => {
  try { localStorage.setItem(THEME_KEY, v); } catch { /* 저장 불가 */ }
};
export const applyTheme = (pathname, pref = getThemePref()) => {
  document.documentElement.dataset.theme = pref === 'light' && themeable(pathname) ? 'light' : 'dark';
};
