import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchWithAccessRaw } from '../util/fetchUtil';
import './AdminBar.css';

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;
const num = (n) => (n ?? 0).toLocaleString('ko-KR');

/**
 * 관리자로 로그인하면 모든 페이지 맨 위에 보이는 관리자 바
 * 오늘 방문자·조회, 서버 상태를 한눈에 보고 관리 화면으로 바로 간다. (1분마다 새로고침)
 */
const AdminBar = () => {
  const { user } = useAuth();
  const { pathname, hash } = useLocation();
  const isAdmin = user?.role === 'ROLE_ADMIN';
  const [v, setV] = useState(null);
  const [sys, setSys] = useState(null);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      fetchWithAccessRaw(`${API}/admin/stats`).catch(() => null),
      fetchWithAccessRaw(`${API}/admin/system`).catch(() => null),
    ]);
    if (a?.ok) setV((await a.json()).visits);
    if (b?.ok) setSys(await b.json());
  }, []);

  useEffect(() => {
    if (!isAdmin) return undefined;
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [isAdmin, load]);

  if (!isAdmin) return null;

  const ok = sys ? sys.dbOk && (sys.tempC == null || sys.tempC < 70) : null;
  const diskPct = sys ? Math.round(((sys.diskTotal - sys.diskFree) / sys.diskTotal) * 100) : null;
  const playing = sys ? sys.rooms.reduce((n, r) => n + r.playing, 0) : null;
  const here = (tab) => pathname === '/admin' && (hash.slice(1) || 'visits') === tab;

  return (
    <div className="adbar" role="region" aria-label="관리자 바">
      <div className="adbar-inner">
        <Link to="/admin" className="adbar-badge" title="관리자 대시보드">
          <span aria-hidden="true">⛨</span> ADMIN
        </Link>
        <div className="adbar-stats">
          <Link to="/admin#visits" className="adbar-stat" title="오늘 방문자 (어제)">
            <span>오늘 방문</span><b>{v ? num(v.today) : '…'}</b>
            {v && <small className={v.today >= v.yesterday ? 'up' : 'down'}>어제 {num(v.yesterday)}</small>}
          </Link>
          <Link to="/admin#visits" className="adbar-stat" title="오늘 페이지 조회">
            <span>조회</span><b>{v ? num(v.todayViews) : '…'}</b>
          </Link>
          <Link to="/admin#server" className={`adbar-stat${ok === false ? ' bad' : ''}`} title="서버 상태">
            <span>서버</span>
            <b><i className={`adbar-led ${ok == null ? '' : ok ? 'on' : 'off'}`} aria-hidden="true" />{ok == null ? '…' : ok ? '정상' : '확인 필요'}</b>
            {sys?.tempC != null && <small>{sys.tempC.toFixed(0)}℃</small>}
            {diskPct != null && <small className={diskPct >= 90 ? 'down' : ''}>디스크 {diskPct}%</small>}
          </Link>
          <Link to="/admin#server" className="adbar-stat hide-sm" title="실시간 접속 · 대국 중인 방">
            <span>접속</span><b>{sys ? num(sys.wsUsers) : '…'}</b>
            {playing > 0 && <small>대국 {playing}</small>}
          </Link>
        </div>
        <nav className="adbar-links" aria-label="관리 메뉴">
          <Link to="/admin#board" className={here('board') ? 'is-active' : ''}>게시판 관리</Link>
          <Link to="/admin#notice" className={here('notice') ? 'is-active' : ''}>공지</Link>
          <Link to="/admin/users" className={pathname === '/admin/users' ? 'is-active' : ''}>회원</Link>
        </nav>
      </div>
    </div>
  );
};

export default AdminBar;
