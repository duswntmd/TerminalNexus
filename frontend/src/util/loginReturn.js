// 로그인한 뒤 돌아갈 곳. 이 사이트 안의 주소만 받는다 (//다른사이트, javascript: 등은 첫 화면으로)
const KEY = 'tn.login.return';

export const safePath = (p) => {
  if (typeof p !== 'string' || !/^\/(?![/\\])/.test(p) || /[\\\s]/.test(p)) return '/';
  if (/^\/(login|join|cookie|logout)([/?#]|$)/.test(p)) return '/';
  return p;
};

/** 로그인 화면이 받은 정보(라우터 state 또는 ?redirect=)에서 돌아갈 곳을 꺼낸다 */
export const returnPath = (location) => {
  const f = location.state?.from;
  if (f?.pathname) return safePath(`${f.pathname}${f.search || ''}${f.hash || ''}`);
  return safePath(new URLSearchParams(location.search).get('redirect') || '/');
};

/** 구글·네이버로 갔다 오면 화면 상태가 사라지므로 잠시 적어 둔다 */
export const rememberReturn = (path) => { try { sessionStorage.setItem(KEY, path); } catch { /* 저장 못 하면 첫 화면으로 */ } };
export const takeReturn = () => {
  try {
    const p = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return safePath(p || '/');
  } catch { return '/'; }
};
