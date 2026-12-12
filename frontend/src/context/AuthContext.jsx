import React, { createContext, useState, useContext, useEffect, useCallback, useMemo } from 'react';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [user, setUser] = useState(null); // 사용자 정보 추가
  const [loading, setLoading] = useState(true); // 초기화 중 상태

  // 상태 변경 함수만 쓰므로 한 번 만들어 계속 같은 함수를 쓴다
  const fetchUserInfo = useCallback(async (token) => {
    try {
      const response = await fetch('/api/user', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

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
