import { lazy } from 'react';

// 페이지 코드를 나눠 받는다. 배포 뒤 예전 화면을 연 채로 이동하면 지워진 옛 파일을 요청해 실패하므로,
// 그때는 새 화면을 받도록 한 번만 새로고침한다 (무한 새로고침 방지: 30초 안에 다시 실패하면 오류를 그대로 보여 줌).
const KEY = 'tn.chunk-reload';

export const lazyPage = (load) => lazy(() => load().catch((err) => {
  let last = 0;
  try { last = Number(sessionStorage.getItem(KEY)) || 0; } catch { /* 저장 불가 */ }
  if (Date.now() - last > 30_000) {
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* 저장 불가 */ }
    window.location.reload();
    return new Promise(() => {}); // 새로고침될 때까지 대기 화면 유지
  }
  throw err;
}));

/** MUI를 쓰는 화면: 화면 코드와 MUI 테마를 함께 받아 테마로 감싼다 */
export const lazyMuiPage = (load) => lazyPage(() => Promise.all([load(), import('../components/MuiTheme')])
  .then(([page, mui]) => ({ default: mui.withMui(page.default) })));
