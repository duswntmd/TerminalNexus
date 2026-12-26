import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import {
  Box,
  Container,
  Typography,
  TextField,
  Button,
  Stack,
  Alert,
  CircularProgress,
  Chip,
} from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';

const BACKEND_API_BASE_URL = '';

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
  '& .MuiFormHelperText-root': { color: 'var(--tn-text-3)' },
  '& .MuiFormHelperText-root.Mui-error': { color: '#f87171' },
};

const successInput = {
  ...darkInput,
  '& .MuiOutlinedInput-root': {
    ...darkInput['& .MuiOutlinedInput-root'],
    '& fieldset': { borderColor: 'rgba(52,211,153,0.4)' },
  },
  '& .MuiFormHelperText-root': { color: '#34d399' },
};

const JoinPage = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [formData, setFormData] = useState({ username: "", password: "", nickname: "", email: "" });
  const [validity, setValidity] = useState({ username: null, nickname: null });
  const [loading, setLoading] = useState({ username: false, nickname: false, submit: false });
  const [errorMsg, setErrorMsg] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (name === "username" || name === "nickname") {
      setValidity(prev => ({ ...prev, [name]: null }));
    }
  };

  // 입력을 멈추고 0.5초 뒤 중복 확인. 그사이 다시 입력하면 이전 확인 결과는 버린다
  const usernameInput = formData.username;
  useEffect(() => {
    const username = usernameInput;
    let stale = false;
    if (username.length < 4) { setValidity(prev => ({ ...prev, username: null })); return; }
    const check = async () => {
      setLoading(prev => ({ ...prev, username: true }));
      try {
        const res = await fetch(`${BACKEND_API_BASE_URL}/api/user/exist`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username }),
        });
        if (stale) return;
        if (res.ok) { const exists = await res.json(); if (stale) return; setValidity(prev => ({ ...prev, username: !exists })); }
        else setValidity(prev => ({ ...prev, username: "server_error" }));
      } catch { if (!stale) setValidity(prev => ({ ...prev, username: "network_error" })); }
      finally { setLoading(prev => ({ ...prev, username: false })); }
    };
    const t = setTimeout(check, 500);
    return () => { stale = true; clearTimeout(t); };
  }, [usernameInput]);

  // 입력을 멈추고 0.5초 뒤 중복 확인. 그사이 다시 입력하면 이전 확인 결과는 버린다
  const nicknameInput = formData.nickname;
  useEffect(() => {
    const nickname = nicknameInput;
    let stale = false;
    if (!nickname.trim()) { setValidity(prev => ({ ...prev, nickname: null })); return; }
    const check = async () => {
      setLoading(prev => ({ ...prev, nickname: true }));
      try {
        const res = await fetch(`${BACKEND_API_BASE_URL}/api/user/exist/nickname`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nickname }),
        });
        if (stale) return;
        if (res.ok) { const exists = await res.json(); if (stale) return; setValidity(prev => ({ ...prev, nickname: !exists })); }
        else setValidity(prev => ({ ...prev, nickname: "server_error" }));
      } catch { if (!stale) setValidity(prev => ({ ...prev, nickname: "network_error" })); }
      finally { setLoading(prev => ({ ...prev, nickname: false })); }
    };
    const t = setTimeout(check, 500);
    return () => { stale = true; clearTimeout(t); };
  }, [nicknameInput]);

  const handleSignUp = async () => {
    const { username, password, nickname, email } = formData;
    if (username.length < 4 || password.length < 8 || !nickname || !email) {
      setErrorMsg(t('auth.fill_all')); return;
    }
    if (validity.username !== true || validity.nickname !== true) {
      setErrorMsg(t('auth.need_check')); return;
    }
    setLoading(prev => ({ ...prev, submit: true }));
    setErrorMsg("");
    try {
      const res = await fetch(`${BACKEND_API_BASE_URL}/api/user`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        credentials: "include", body: JSON.stringify(formData),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMsg(body.message || t('auth.signup_error'));
        return;
      }
      alert(t('auth.signup_done'));
      navigate("/login");
    } catch {
      setErrorMsg(t('auth.signup_error'));
    } finally {
      setLoading(prev => ({ ...prev, submit: false }));
    }
  };

  const isError = (v) => v === false || v === "server_error" || v === "network_error";
  const isSubmitDisabled = loading.submit || validity.username !== true || validity.nickname !== true
    || formData.password.length < 8 || !formData.email;

  const getHelper = (field) => {
    if (field === 'username') {
      if (loading.username) return t('auth.checking');
      if (formData.username.length > 0 && formData.username.length < 4) return t('auth.min4');
      if (validity.username === true) return t('auth.username_ok');
      if (validity.username === false) return t('auth.username_taken');
    }
    if (field === 'nickname') {
      if (loading.nickname) return t('auth.checking');
      if (validity.nickname === true) return t('auth.nickname_ok');
      if (validity.nickname === false) return t('auth.nickname_taken');
    }
    return "";
  };

  const getInputSx = (field) => {
    if (validity[field] === true) return successInput;
    if (isError(validity[field])) return {
      ...darkInput,
      '& .MuiOutlinedInput-root': {
        ...darkInput['& .MuiOutlinedInput-root'],
        '& fieldset': { borderColor: 'rgba(239,68,68,0.4)' },
      },
      '& .MuiFormHelperText-root': { color: '#f87171' },
    };
    return darkInput;
  };

  return (
    <>
      <Helmet>
        <title>{`${t('header.signup')} - TerminalNexus`}</title>
        <meta name="description" content={t('auth.join_meta')} />
        <link rel="canonical" href="https://tnhub.kr/join" />
      </Helmet>

      <Box
        sx={{
          minHeight: '100vh', bgcolor: 'var(--tn-bg)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          position: 'relative', overflow: 'hidden',
        }}
      >
        {/* 배경 글로우 */}
        <Box sx={{
          position: 'absolute', top: '20%', left: '50%', transform: 'translateX(-50%)',
          width: '60vw', height: '60vw', maxWidth: 700, maxHeight: 700,
          background: 'radial-gradient(circle, rgba(242,194,48,0.08) 0%, transparent 65%)',
          pointerEvents: 'none',
        }} />

        <Container maxWidth="xs" sx={{ position: 'relative', zIndex: 1, py: 8 }}>
          {/* 헤더 */}
          <Box textAlign="center" mb={4}>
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
              sx={{ color: 'var(--tn-text)', letterSpacing: '-1.5px', mb: 1, fontSize: { xs: '1.8rem', md: '2rem' } }}
            >
              {t('auth.create_account')}
            </Typography>
            <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.9rem' }}>
              {t('auth.join_sub')}
            </Typography>
          </Box>

          {/* 폼 카드 */}
          <Box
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
                fullWidth label={t('auth.username')} name="username"
                value={formData.username} onChange={handleChange}
                autoFocus autoComplete="username"
                error={isError(validity.username) || (formData.username.length > 0 && formData.username.length < 4)}
                helperText={getHelper('username')}
                InputProps={{ endAdornment: loading.username ? <CircularProgress size={18} sx={{ color: 'var(--tn-tape)' }} /> : null }}
                sx={getInputSx('username')}
              />
              <TextField
                fullWidth label={t('auth.password')} name="password"
                type="password" value={formData.password} onChange={handleChange}
                autoComplete="new-password"
                helperText={formData.password.length > 0 && formData.password.length < 8 ? t('auth.pw_min8') : ""}
                error={formData.password.length > 0 && formData.password.length < 8}
                sx={darkInput}
              />
              <TextField
                fullWidth label={t('auth.nickname')} name="nickname"
                value={formData.nickname} onChange={handleChange}
                error={isError(validity.nickname)}
                helperText={getHelper('nickname')}
                InputProps={{ endAdornment: loading.nickname ? <CircularProgress size={18} sx={{ color: 'var(--tn-tape)' }} /> : null }}
                sx={getInputSx('nickname')}
              />
              <TextField
                fullWidth label={t('auth.email')} name="email"
                type="email" value={formData.email} onChange={handleChange}
                autoComplete="email"
                sx={darkInput}
              />

              {errorMsg && (
                <Alert
                  severity="error"
                  sx={{
                    bgcolor: 'rgba(239,68,68,0.1)', color: '#fca5a5',
                    border: '1px solid rgba(239,68,68,0.2)',
                    '& .MuiAlert-icon': { color: '#f87171' },
                  }}
                >
                  {errorMsg}
                </Alert>
              )}

              <Button
                fullWidth variant="contained"
                onClick={handleSignUp}
                disabled={isSubmitDisabled}
                endIcon={!loading.submit && <ArrowForwardIcon />}
                sx={{
                  py: 1.6, borderRadius: '10px',
                  bgcolor: isSubmitDisabled ? 'rgba(var(--tn-fg-rgb), 0.06)' : 'var(--tn-tape)',
                  color: isSubmitDisabled ? 'var(--tn-text-3)' : '#000',
                  fontWeight: 700, fontSize: '0.95rem', textTransform: 'none',
                  boxShadow: 'none',
                  '&:hover:not(:disabled)': { bgcolor: 'var(--tn-tape-hover)', transform: 'translateY(-1px)' },
                  '&.Mui-disabled': { color: 'var(--tn-text-3)' },
                  transition: 'all 0.2s',
                }}
              >
                {loading.submit ? <CircularProgress size={22} sx={{ color: 'var(--tn-tape)' }} /> : t('header.signup')}
              </Button>
            </Stack>

            <Box textAlign="center" mt={3}>
              <Typography component="span" sx={{ color: 'var(--tn-text-3)', fontSize: '0.85rem' }}>
                {t('auth.have_account')}{' '}
              </Typography>
              <Typography
                component="span" onClick={() => navigate('/login')}
                sx={{ color: 'var(--tn-tape)', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer', '&:hover': { color: 'var(--tn-tape)' } }}
              >
                {t('header.login')}
              </Typography>
            </Box>
          </Box>

          {/* 보안 뱃지 */}
          <Stack direction="row" justifyContent="center" gap={1.5} mt={3} flexWrap="wrap">
            {[t('auth.badge_secure'), t('auth.badge_instant'), t('auth.badge_free')].map(label => (
              <Chip key={label} label={label} size="small" sx={{
                bgcolor: 'rgba(var(--tn-fg-rgb), 0.03)',
                border: '1px solid rgba(var(--tn-fg-rgb), 0.07)',
                color: 'var(--tn-text-3)', fontSize: '0.7rem',
              }} />
            ))}
          </Stack>
        </Container>
      </Box>
    </>
  );
};

export default JoinPage;
