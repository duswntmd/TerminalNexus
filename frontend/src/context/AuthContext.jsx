import React, { createContext, useState, useContext, useEffect, useCallback, useMemo } from 'react';
import { refreshAccessToken } from '../util/fetchUtil';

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
          response = await get(await refreshAccessToken());
        } catch (err) {
          // 요청이 잦아 막혔거나(429) 네트워크가 끊긴 것(TypeError)이면 토큰은 그대로 둔다
          if (err?.rateLimited || err instanceof TypeError) return;
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          setIsLoggedIn(false);
          setUser(null);
          return;
        }
      }

      if (response.ok) {
        const userData = await response.json();
        setUser(userData);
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

  // login/logout이 렌더마다 새로 만들어지지 않아야 이를 의존하는 effect가 한 번만 돈다
  const login = useCallback((accessToken, refreshToken) => {
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    setIsLoggedIn(true);
    fetchUserInfo(accessToken);
  }, [fetchUserInfo]);

  const logout = useCallback(() => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    setIsLoggedIn(false);
    setUser(null);
  }, []);

  const value = useMemo(() => ({ isLoggedIn, user, loading, login, logout }), [isLoggedIn, user, loading, login, logout]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
