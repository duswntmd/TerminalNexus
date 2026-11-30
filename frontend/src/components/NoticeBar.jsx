import React, { useEffect, useState } from 'react';

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;
const KEY = 'tn.notice.closed';

/** 관리자가 띄운 사이트 공지 (닫으면 같은 공지는 다시 안 보임, 내용이 바뀌면 다시 보임) */
const NoticeBar = () => {
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let alive = true;
    fetch(`${API}/notice`)
      .then((r) => (r.status === 200 ? r.json() : null))
      .then((n) => {
        if (!alive || !n) return;
        let closed = null;
        try { closed = localStorage.getItem(KEY); } catch { /* 저장 불가 */ }
        if (closed !== n.updatedAt) setNotice(n);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!notice) return null;
  const close = () => {
    try { localStorage.setItem(KEY, notice.updatedAt); } catch { /* 저장 불가 */ }
    setNotice(null);
  };
  return (
    <div className={`tn-notice is-${notice.level}`} role="status">
      <span>{notice.message}</span>
      <button type="button" onClick={close} aria-label="공지 닫기">✕</button>
    </div>
  );
};

export default NoticeBar;
