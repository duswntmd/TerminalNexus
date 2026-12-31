import React, { createContext, useState, useContext, useEffect, useCallback, useMemo } from 'react';
import { AUTH_LOST, clearLogin, isLoginLost, refreshAccessToken } from '../util/fetchUtil';

// 서버는 roleType(USER·ADMIN)을 준다. 화면은 role('ROLE_ADMIN')로 관리자를 가린다
const withRole = (u) => ({ ...u, role: `ROLE_${u.roleType}` });

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [user, setUser] = useState(null); // 사용자 정보 추가
  const [loading, setLoading] = useState(true); // 초기화 중 상태

  // 상태 변경 함수만 쓰므로 한 번 만들어 계속 같은 함수를 쓴다
  // 저장된 토큰이 만료됐으면 한 번 갱신해 보고, 그래도 안 되면 조용히 로그아웃 상태로 (공개 화면에서 로그인 화면으로 튕기지 않게)
  const fetchUserInfo = useCallback(async (token) => {
    try {
      const get = (t) => fetch('/api/user', { headers: { 'Authorization': `Bearer ${t}` } });
      let response = await get(token);
      if (response.status === 401) {
        try {
          response = await get(await refreshAccessToken(token));
        } catch (err) {
          // 요청이 잦거나 서버 점검 중이거나 네트워크가 끊긴 것이면 토큰은 그대로 둔다
          if (isLoginLost(err)) clearLogin();
          return;
        }
      }

      if (response.ok) {
        const next = withRole(await response.json());
        // 받는 동안 로그아웃했으면 무시. 내용이 같으면 그대로 둬서 채팅 연결 등이 다시 시작되지 않게
        if (localStorage.getItem('accessToken')) setUser((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
      } else if (response.status === 401) {
        clearLogin(); // 새 토큰으로도 401: 잠겼거나 탈퇴한 계정
      }
    } catch (error) {
      console.error('사용자 정보 조회 실패:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Check if token exists in localStorage on mount
    const token = localStorage.getItem('accessToken');
    if (token) {
      setIsLoggedIn(true);
      // 사용자 정보 가져오기
      fetchUserInfo(token);
    } else {
      setLoading(false);
    }
  }, [fetchUserInfo]);

  // 다른 탭에서 로그인·로그아웃하거나 계정을 바꾸면 이 탭도 따라간다
  useEffect(() => {
    const lost = () => { setIsLoggedIn(false); setUser(null); };
    const onStorage = (e) => {
      if (e.key !== null && e.key !== 'accessToken') return;
      const token = localStorage.getItem('accessToken');
      if (token) { setIsLoggedIn(true); fetchUserInfo(token); } else lost();
    };
    window.addEventListener(AUTH_LOST, lost);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(AUTH_LOST, lost); window.removeEventListener('storage', onStorage); };
  }, [fetchUserInfo]);

  // login/logout이 렌더마다 새로 만들어지지 않아야 이를 의존하는 effect가 한 번만 돈다
  const login = useCallback((accessToken, refreshToken) => {
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    setIsLoggedIn(true);
    fetchUserInfo(accessToken);
  }, [fetchUserInfo]);

  const logout = useCallback(() => {
    const refreshToken = localStorage.getItem('refreshToken');
    clearLogin();
    // 서버에 남은 갱신 토큰도 지운다. 실패해도 이 기기에서는 이미 로그아웃됐다
    if (refreshToken) {
      fetch('/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }), keepalive: true }).catch(() => {});
    }
  }, []);

  const refreshUser = useCallback(() => fetchUserInfo(localStorage.getItem('accessToken')), [fetchUserInfo]);

  const value = useMemo(() => ({ isLoggedIn, user, loading, login, logout, refreshUser }), [isLoggedIn, user, loading, login, logout, refreshUser]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
