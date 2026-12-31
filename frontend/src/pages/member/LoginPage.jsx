import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { rememberReturn, returnPath } from "../../util/loginReturn";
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
// Google·네이버 콘솔에 https://tnhub.kr/login/oauth2/code/{google|naver} 를 등록해 둬야 동작한다. 급히 감출 때는 VITE_SOCIAL_LOGIN=0
const SOCIAL_ON = import.meta.env.VITE_SOCIAL_LOGIN !== '0';

const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);
const NaverMark = () => (
  <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path fill="#FFFFFF" d="M13.56 10.7 6.15 0H0v20h6.44V9.3L13.85 20H20V0h-6.44z" /></svg>
);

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
  const from = returnPath(location);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(() => (new URLSearchParams(location.search).get('error') === 'social' ? t('auth.social_fail') : ""));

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
    rememberReturn(from);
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
            {/* 색과 로고는 각 회사의 로그인 버튼 안내를 따른다. 마음대로 바꾸지 않기 */}
            <Button
              fullWidth onClick={() => handleSocialLogin("google")}
              startIcon={<GoogleMark />}
              sx={{
                py: 1.4, borderRadius: '10px', textTransform: 'none', fontWeight: 600,
                color: '#1F1F1F', bgcolor: '#FFFFFF', border: '1px solid #747775',
                '&:hover': { bgcolor: '#F2F2F2' },
              }}
            >
              {t('auth.google')}
            </Button>
            <Button
              fullWidth onClick={() => handleSocialLogin("naver")}
              startIcon={<NaverMark />}
              sx={{
                py: 1.4, borderRadius: '10px', textTransform: 'none', fontWeight: 600,
                color: '#FFFFFF', bgcolor: '#03C75A', border: '1px solid #03C75A',
                '&:hover': { bgcolor: '#02B351' },
              }}
            >
              {t('auth.naver')}
            </Button>
            <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.8rem', lineHeight: 1.6 }}>
              {t('auth.social_note')} <Link to="/terms" style={{ color: 'inherit' }}>{t('auth.social_terms')}</Link> · <Link to="/privacy" style={{ color: 'inherit' }}>{t('auth.social_privacy')}</Link>
            </Typography>
          </Stack>
          </>)}
        </Container>
      </Box>
    </>
  );
}

export default LoginPage;