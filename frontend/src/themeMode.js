// 읽기 화면 밝은 테마. 글·절차서·연습·도구처럼 오래 읽는 화면에만 적용하고(게임·홈은 어두운 화면 그대로),
// 선택은 브라우저에 저장한다(tn.theme). 깜빡임을 막는 같은 판정이 index.html 머리에도 있다.
export const READING_RE = /^\/(learn|playbook|drill|tools|cert|search|rules|my|paths)(\/|$)/;
export const THEME_KEY = 'tn.theme';
export const getThemePref = () => {
  try { return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
};
export const setThemePref = (v) => {
  try { localStorage.setItem(THEME_KEY, v); } catch { /* 저장 불가 */ }
};
export const applyTheme = (pathname, pref = getThemePref()) => {
  document.documentElement.dataset.theme = pref === 'light' && READING_RE.test(pathname) ? 'light' : 'dark';
};
