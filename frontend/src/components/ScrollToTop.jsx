import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * 페이지를 옮기면 맨 위부터 보이게 한다.
 * (없으면 아래쪽 푸터·목록에서 링크를 눌렀을 때 이전 스크롤 위치가 남아 새 페이지 중간·아래가 먼저 보였다)
 * - 주소의 경로가 바뀔 때만 (같은 페이지에서 ?mode= 같은 값만 바뀌면 그대로)
 * - 뒤로·앞으로 가기는 브라우저가 기억한 위치를 그대로 둔다
 * - #아이디 가 있으면 그 위치로
 */
const ScrollToTop = () => {
  const { pathname, hash } = useLocation();
  const navType = useNavigationType();

  useLayoutEffect(() => {
    if (navType === 'POP') return;
    if (hash) {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (el) { el.scrollIntoView(); return; }
    }
    window.scrollTo(0, 0);
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
};

export default ScrollToTop;
