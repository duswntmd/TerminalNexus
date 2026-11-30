import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;

/**
 * 방문 통계: 페이지를 열 때마다 경로만 서버에 알린다 (쿼리·로그인 정보는 보내지 않음).
 * 같은 경로로 다시 그려질 때는 보내지 않고, 실패해도 화면에는 영향이 없다.
 */
const VisitTracker = () => {
  const { pathname } = useLocation();
  const last = useRef(null);

  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    if (pathname.startsWith('/admin')) return;
    try {
      fetch(`${API}/visit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: pathname }),
        keepalive: true,
      }).catch(() => {});
    } catch { /* 통계는 실패해도 그만 */ }
  }, [pathname]);

  return null;
};

export default VisitTracker;
