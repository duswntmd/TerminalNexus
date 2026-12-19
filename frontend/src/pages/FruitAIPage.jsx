import React, { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import {
  Box,
  Container,
  Typography,
  TextField,
  Button,
  Stack,
  Chip,
  CircularProgress,
  Divider,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { fetchWithAccess } from '../util/fetchUtil';

const BACKEND_API_BASE_URL = '';

/* ── 공통 다크 인풋 스타일 ── */
const darkInput = {
  '& .MuiOutlinedInput-root': {
    bgcolor: 'rgba(255,255,255,0.04)',
    borderRadius: '12px',
    color: '#f4f4f5',
    height: 56,
    fontSize: '0.98rem',
    '& fieldset': { borderColor: 'rgba(255,255,255,0.1)' },
    '&:hover fieldset': { borderColor: 'rgba(255,255,255,0.22)' },
    '&.Mui-focused fieldset': { borderColor: 'var(--tn-tape)' },
  },
  '& .MuiInputBase-input::placeholder': { color: 'var(--tn-text-3)', opacity: 1 },
};

const FruitAIPage = () => {
  const { t } = useTranslation();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const exampleQuestions = t('fruit.examples', { returnObjects: true });

  const handleAsk = async () => {
    if (!question.trim()) { setError(t('fruit.need_question')); return; }
    setLoading(true);
    setError('');
    setAnswer(null);
    try {
      const res = await fetchWithAccess(`${BACKEND_API_BASE_URL}/api/fruits/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      setAnswer(await res.json());
    } catch (err) {
      // 길이 초과(400)·하루 한도(429)는 서버가 보낸 안내문을 그대로 보여 준다
      const msg = await err?.response?.json?.().then((b) => b?.message).catch(() => null);
      setError(msg || (err?.response?.status === 429 ? t('fruit.too_many') : t('fruit.error')));
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAsk(); }
  };

  return (
    <>
      <Helmet>
        <title>{t('fruit.meta_title')}</title>
        <meta name="description" content={t('fruit.meta_desc')} />
        <link rel="canonical" href="https://tnhub.kr/fruit-ai" />
      </Helmet>

      <Box sx={{ minHeight: '100vh', bgcolor: 'var(--tn-bg)', color: '#fff', overflowX: 'hidden', position: 'relative' }}>
        {/* 배경 글로우 */}
        <Box sx={{
          position: 'absolute', top: '5%', left: '50%', transform: 'translateX(-50%)',
          width: '70vw', height: '70vw', maxWidth: 800, maxHeight: 800,
          background: 'radial-gradient(circle, rgba(52,211,153,0.06) 0%, transparent 65%)',
          pointerEvents: 'none',
        }} />

        {/* ── 히어로 헤더 ── */}
        <Box sx={{ pt: { xs: 14, md: 18 }, pb: { xs: 8, md: 10 }, textAlign: 'center', position: 'relative', zIndex: 1 }}>
          <Container maxWidth="md">
            <Chip
              label="Powered by Gemini AI · RAG System"
              sx={{
                mb: 3, bgcolor: 'rgba(52,211,153,0.07)', color: '#34d399',
                border: '1px solid rgba(52,211,153,0.22)', fontWeight: 700, fontSize: '0.78rem',
              }}
            />
            <Typography
              variant="h1" component="h1" fontWeight={800}
              sx={{
                fontSize: { xs: '2.2rem', md: '3.2rem' },
                letterSpacing: '-2px', lineHeight: 1.12, mb: 2.5,
              }}
            >
              <span style={{
                background: 'linear-gradient(to right, #fff 40%, #a1a1aa)',
                WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
              }}>
                {t('fruit.title')}
              </span>
            </Typography>
            <Typography sx={{ color: 'var(--tn-text-3)', fontSize: { xs: '0.95rem', md: '1.05rem' }, lineHeight: 1.75, maxWidth: 560, mx: 'auto' }}>
              {t('fruit.lead')}
              {t('fruit.ko_note') && <><br />{t('fruit.ko_note')}</>}
            </Typography>
          </Container>
        </Box>

        <Container maxWidth="lg" sx={{ pb: 12, position: 'relative', zIndex: 1 }}>

          {/* ── 질문 입력 카드 ── */}
          <Box
            sx={{
              p: { xs: 3, md: 4 },
              mb: 4,
              borderRadius: '20px',
              border: '1px solid rgba(255,255,255,0.07)',
              bgcolor: 'rgba(255,255,255,0.02)',
              backdropFilter: 'blur(8px)',
            }}
          >
            <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '1.5px', textTransform: 'uppercase', mb: 2.5 }}>
              {t('fruit.ask_label')}
            </Typography>

            <Box display="flex" gap={2} mb={3}>
              <TextField
                fullWidth
                placeholder={t('fruit.placeholder')}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyPress={handleKeyPress}
                inputProps={{ maxLength: 200 }}
                variant="outlined"
                sx={darkInput}
              />
              <Button
                variant="contained"
                onClick={handleAsk}
                disabled={loading}
                startIcon={loading ? <CircularProgress size={18} sx={{ color: 'var(--tn-tape)' }} /> : <SearchIcon />}
                sx={{
                  minWidth: 130, height: 56, fontWeight: 700,
                  fontSize: '0.95rem', whiteSpace: 'nowrap', flexShrink: 0,
                  borderRadius: '12px', textTransform: 'none',
                  bgcolor: loading ? 'rgba(255,255,255,0.05)' : '#fff',
                  color: loading ? 'var(--tn-text-3)' : '#000',
                  boxShadow: loading ? 'none' : '0 0 20px rgba(255,255,255,0.1)',
                  '&:hover:not(:disabled)': { bgcolor: '#e4e4e7', transform: 'translateY(-1px)' },
                  '&.Mui-disabled': { color: 'var(--tn-text-3)' },
                  transition: 'all 0.2s',
                }}
              >
                {loading ? t('fruit.thinking') : t('fruit.ask')}
              </Button>
            </Box>

            {/* 예시 질문 */}
            <Box>
              <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.72rem', fontWeight: 600, letterSpacing: 1, textTransform: 'uppercase', mb: 1.5 }}>
                {t('fruit.example_title')}
              </Typography>
              <Stack direction="row" flexWrap="wrap" gap={1}>
                {exampleQuestions.map((example, i) => (
                  <Chip
                    key={i} label={example}
                    onClick={() => setQuestion(example)}
                    sx={{
                      bgcolor: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      color: 'var(--tn-text-2)', cursor: 'pointer', fontSize: '0.8rem',
                      '&:hover': { bgcolor: 'rgba(52,211,153,0.07)', borderColor: 'rgba(52,211,153,0.25)', color: '#34d399' },
                      transition: 'all 0.2s',
                    }}
                  />
                ))}
              </Stack>
            </Box>
          </Box>

          {/* 에러 */}
          {error && (
            <Box sx={{ p: 2.5, mb: 4, borderRadius: '12px', bgcolor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}>
              <Typography sx={{ color: '#fca5a5', fontSize: '0.9rem' }}>{error}</Typography>
            </Box>
          )}

          {/* ── AI 답변 ── */}
          {answer && (
            <Box
              sx={{
                p: { xs: 3, md: 4 }, mb: 4,
                borderRadius: '20px',
                border: '1px solid rgba(52,211,153,0.12)',
                bgcolor: 'rgba(52,211,153,0.03)',
              }}
            >
              {/* 제목 */}
              <Stack direction="row" alignItems="center" spacing={1} mb={3}>
                <AutoAwesomeIcon sx={{ color: '#34d399', fontSize: '1.2rem' }} />
                <Typography fontWeight={700} sx={{ color: '#f4f4f5', fontSize: '1rem' }}>
                  {t('fruit.answer')}
                </Typography>
              </Stack>

              {/* 질문 */}
              <Box sx={{ p: 2, mb: 3, borderRadius: '12px', bgcolor: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, mb: 0.8 }}>
                  {t('fruit.question')}
                </Typography>
                <Typography sx={{ color: '#e4e4e7', fontWeight: 600, fontSize: '0.95rem' }}>
                  {answer.question}
                </Typography>
              </Box>

              {/* 답변 본문 */}
              <Box sx={{ p: 3, borderRadius: '12px', bgcolor: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', mb: 4 }}>
                <Typography sx={{ color: '#d4d4d8', whiteSpace: 'pre-line', lineHeight: 1.85, fontSize: '0.95rem' }}>
                  {answer.answer}
                </Typography>
              </Box>

              {/* 관련 과일 */}
              {answer.relatedFruits && answer.relatedFruits.length > 0 && (
                <>
                  <Divider sx={{ borderColor: 'rgba(255,255,255,0.06)', mb: 3 }} />
                  <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, mb: 2.5 }}>
                    {t('fruit.refs')}
                  </Typography>
                  <Box display="grid" gridTemplateColumns={{ xs: '1fr', md: 'repeat(2, 1fr)' }} gap={2}>
                    {answer.relatedFruits.map((fruit) => (
                      <Box
                        key={fruit.id}
                        sx={{
                          p: 3, borderRadius: '14px',
                          border: '1px solid rgba(255,255,255,0.07)',
                          bgcolor: 'rgba(255,255,255,0.02)',
                        }}
                      >
                        <Typography sx={{ color: '#34d399', fontWeight: 700, mb: 1.5, fontSize: '0.95rem' }}>
                          🍃 {fruit.name} ({fruit.englishName})
                        </Typography>
                        <Box mb={1.5}>
                          <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.7rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, mb: 0.5 }}>{t('fruit.benefits')}</Typography>
                          <Typography sx={{ color: 'var(--tn-text-2)', fontSize: '0.85rem', lineHeight: 1.7 }}>{fruit.benefits}</Typography>
                        </Box>
                        <Box mb={2}>
                          <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.7rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, mb: 0.5 }}>{t('fruit.nutrients')}</Typography>
                          <Typography sx={{ color: 'var(--tn-text-2)', fontSize: '0.85rem', lineHeight: 1.7 }}>{fruit.nutrients}</Typography>
                        </Box>
                        <Stack direction="row" gap={1} flexWrap="wrap">
                          <Chip label={fruit.season} size="small" sx={{ bgcolor: 'rgba(52,211,153,0.1)', color: '#34d399', border: '1px solid rgba(52,211,153,0.2)', fontSize: '0.7rem' }} />
                          <Chip label={fruit.origin} size="small" sx={{ bgcolor: 'rgba(242,194,48,0.1)', color: 'var(--tn-tape)', border: '1px solid rgba(242,194,48,0.2)', fontSize: '0.7rem' }} />
                        </Stack>
                      </Box>
                    ))}
                  </Box>
                </>
              )}
            </Box>
          )}

          {/* ── RAG 설명 (초기 상태) ── */}
          {!answer && !loading && (
            <Box
              sx={{
                p: { xs: 3, md: 4 }, borderRadius: '20px',
                border: '1px solid rgba(255,255,255,0.06)',
                bgcolor: 'rgba(255,255,255,0.015)',
              }}
            >
              <Typography sx={{ color: 'var(--tn-tape)', fontWeight: 700, mb: 2, fontSize: '0.95rem' }}>
                {t('fruit.rag_title')}
              </Typography>
              <Typography className="fruit-rag" sx={{ color: 'var(--tn-text-3)', lineHeight: 1.8, fontSize: '0.9rem', mb: 1.5, '& strong': { color: 'var(--tn-text-2)' } }}
                dangerouslySetInnerHTML={{ __html: t('fruit.rag_p1') }} />
              <Typography sx={{ color: 'var(--tn-text-3)', lineHeight: 1.8, fontSize: '0.9rem' }}>
                {t('fruit.rag_p2')}
              </Typography>
            </Box>
          )}
        </Container>
      </Box>
    </>
  );
};

export default FruitAIPage;
