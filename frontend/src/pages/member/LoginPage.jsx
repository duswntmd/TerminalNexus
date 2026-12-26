import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import {
  Box,
  Container,
  Typography,
  TextField,
  Button,
  Stack,
  Divider,
  Alert,
} from '@mui/material';

const BACKEND_API_BASE_URL = '';
// 소셜 로그인은 같은 사이트 주소로 시작한다 (운영은 nginx, 개발은 vite 프록시가 백엔드로 넘김).
// Google·네이버 콘솔에 https://tnhub.kr/login/oauth2/code/{google|naver} 를 등록한 뒤 VITE_SOCIAL_LOGIN=1 로 켠다
const SOCIAL_ON = import.meta.env.VITE_SOCIAL_LOGIN === '1';

/* ── 공통 다크 인풋 스타일 ── */
const darkInput = {
  '& .MuiOutlinedInput-root': {
    bgcolor: 'rgba(var(--tn-fg-rgb), 0.04)',
    borderRadius: '10px',
    color: 'var(--tn-text)',
    '& fieldset': { borderColor: 'rgba(var(--tn-fg-rgb), 0.1)' },
    '&:hover fieldset': { borderColor: 'rgba(var(--tn-fg-rgb), 0.25)' },
    '&.Mui-focused fieldset': { borderColor: 'var(--tn-tape)' },
  },
  '& .MuiInputLabel-root': { color: 'var(--tn-text-3)' },
  '& .MuiInputLabel-root.Mui-focused': { color: 'var(--tn-tape)' },
};

function LoginPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { login } = useAuth();
  const location = useLocation();
  const from = location.state?.from?.pathname || new URLSearchParams(location.search).get('redirect') || "/";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    if (!username || !password) {
      setError(t('auth.enter_credentials'));
      return;
    }
    try {
      const res = await fetch(`${BACKEND_API_BASE_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) {
        if (res.status === 429) {
          const sec = Number(res.headers.get('Retry-After')) || 900;
          throw new Error(t('auth.locked', { min: Math.max(1, Math.ceil(sec / 60)) }));
        }
        throw new Error(t('auth.login_failed'));
      }
      const data = await res.json();
      login(data.accessToken, data.refreshToken);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || t('auth.login_failed'));
    }
  };

  const handleSocialLogin = (provider) => {
    window.location.href = `/oauth2/authorization/${provider}`;
  };

  return (
    <>
      <Helmet>
        <title>{`${t('auth.login')} - TerminalNexus`}</title>
        <meta name="description" content={t('auth.login_meta')} />
        <link rel="canonical" href="https://tnhub.kr/login" />
      </Helmet>

      <Box
        sx={{
          minHeight: '100vh',
          bgcolor: 'var(--tn-bg)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* 배경 글로우 */}
        <Box sx={{
          position: 'absolute', top: '30%', left: '50%',
          transform: 'translateX(-50%)',
          width: '60vw', height: '60vw', maxWidth: 700, maxHeight: 700,
          background: 'radial-gradient(circle, rgba(242,194,48,0.08) 0%, transparent 65%)',
          pointerEvents: 'none',
        }} />

        <Container maxWidth="xs" sx={{ position: 'relative', zIndex: 1, py: 8 }}>
          {/* 로고 */}
          <Box textAlign="center" mb={5}>
            <Box
              onClick={() => navigate('/')}
              sx={{
                display: 'inline-flex',
                justifyContent: 'center',
                alignItems: 'center',
                cursor: 'pointer',
                mb: 1.5,
                transition: 'transform 0.2s',
                '&:hover': { transform: 'scale(1.05)' },
              }}
            >
              <Box
                component="img"
                src="/favicon-192.png"
                alt="TerminalNexus Logo"
                sx={{ height: 36, width: 'auto', borderRadius: '6px' }}
              />
            </Box>
            <Typography
              component="h1" variant="h4" fontWeight={800}
              sx={{
                color: 'var(--tn-text)', letterSpacing: '-1.5px', mb: 1,
                fontSize: { xs: '1.8rem', md: '2rem' },
              }}
            >
              {t('auth.welcome_back')}
            </Typography>
            <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.9rem' }}>
              {t('auth.login_sub')}
            </Typography>
          </Box>

          {/* 폼 */}
          <Box
            component="form"
            onSubmit={handleLogin}
            sx={{
              p: { xs: 3, md: 4 },
              borderRadius: '20px',
              border: '1px solid rgba(var(--tn-fg-rgb), 0.07)',
              bgcolor: 'rgba(var(--tn-fg-rgb), 0.02)',
              backdropFilter: 'blur(8px)',
            }}
          >
            <Stack spacing={2.5}>
              <TextField
                fullWidth
                label={t('auth.username')}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
                sx={darkInput}
              />
              <TextField
                fullWidth
                label={t('auth.password')}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                sx={darkInput}
              />

              {error && (
                <Alert
                  severity="error"
                  sx={{
                    bgcolor: 'rgba(239,68,68,0.1)',
                    color: '#fca5a5',
                    border: '1px solid rgba(239,68,68,0.2)',
                    '& .MuiAlert-icon': { color: '#f87171' },
                  }}
                >
                  {error}
                </Alert>
              )}

              <Button
                type="submit"
                fullWidth
                variant="contained"
                sx={{
                  py: 1.6, borderRadius: '10px',
                  bgcolor: 'var(--tn-tape)', color: 'var(--tn-tape-ink)', fontWeight: 700,
                  fontSize: '0.95rem', textTransform: 'none',
                  
                  '&:hover': { bgcolor: 'var(--tn-tape-hover)', transform: 'translateY(-1px)' },
                  transition: 'all 0.2s',
                }}
              >
                {t('auth.continue')}
              </Button>
            </Stack>

            <Box textAlign="center" mt={3}>
              <Typography component="span" sx={{ color: 'var(--tn-text-3)', fontSize: '0.85rem' }}>
                {t('auth.no_account')}{' '}
              </Typography>
              <Typography
                component="span"
                onClick={() => navigate('/join')}
                sx={{
                  color: 'var(--tn-tape)', fontSize: '0.85rem', fontWeight: 600,
                  cursor: 'pointer',
                  '&:hover': { color: 'var(--tn-tape)' },
                }}
              >
                {t('header.signup')}
              </Typography>
            </Box>
          </Box>

          {SOCIAL_ON && (<>
          {/* 구분선 */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, my: 3 }}>
            <Divider sx={{ flex: 1, borderColor: 'rgba(var(--tn-fg-rgb), 0.07)' }} />
            <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.75rem' }}>{t('auth.or')}</Typography>
            <Divider sx={{ flex: 1, borderColor: 'rgba(var(--tn-fg-rgb), 0.07)' }} />
          </Box>

          {/* 소셜 로그인 */}
          <Stack spacing={2}>
            <Button
              fullWidth variant="outlined"
              onClick={() => handleSocialLogin("google")}
              sx={{
                py: 1.5, borderRadius: '10px',
                borderColor: 'rgba(var(--tn-fg-rgb), 0.1)',
                color: 'var(--tn-text)', textTransform: 'none',
                bgcolor: 'rgba(var(--tn-fg-rgb), 0.03)',
                fontWeight: 500,
                '&:hover': { borderColor: 'rgba(var(--tn-fg-rgb), 0.25)', bgcolor: 'rgba(var(--tn-fg-rgb), 0.06)' },
              }}
            >
              <Box component="span" mr={1.5} sx={{ fontSize: '1.1rem' }}>🔵</Box>
              {t('auth.continue_with', { provider: 'Google' })}
            </Button>
            <Button
              fullWidth variant="outlined"
              onClick={() => handleSocialLogin("naver")}
              sx={{
                py: 1.5, borderRadius: '10px',
                borderColor: 'rgba(var(--tn-fg-rgb), 0.1)',
                color: 'var(--tn-text)', textTransform: 'none',
                bgcolor: 'rgba(var(--tn-fg-rgb), 0.03)',
                fontWeight: 500,
                '&:hover': { borderColor: 'rgba(var(--tn-fg-rgb), 0.25)', bgcolor: 'rgba(var(--tn-fg-rgb), 0.06)' },
              }}
            >
              <Box component="span" mr={1.5} sx={{ fontSize: '1.1rem' }}>🟢</Box>
              {t('auth.continue_with', { provider: 'Naver' })}
            </Button>
          </Stack>
          </>)}
        </Container>
      </Box>
    </>
  );
}

export default LoginPage;