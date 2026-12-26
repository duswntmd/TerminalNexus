import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fetchWithAccess } from '../../util/fetchUtil';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import {
  Box,
  Container,
  Typography,
  Button,
  Stack,
  Chip,
  Pagination,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import SearchIcon from '@mui/icons-material/Search';

const BACKEND_API_BASE_URL = import.meta.env.VITE_BACKEND_API_BASE_URL;

/* ── 공통 다크 인풋 스타일 ── */
const darkSx = {
  '& .MuiOutlinedInput-root': {
    bgcolor: 'rgba(var(--tn-fg-rgb), 0.04)',
    borderRadius: '10px',
    color: 'var(--tn-text)',
    '& fieldset': { borderColor: 'rgba(var(--tn-fg-rgb), 0.1)' },
    '&:hover fieldset': { borderColor: 'rgba(var(--tn-fg-rgb), 0.22)' },
    '&.Mui-focused fieldset': { borderColor: 'var(--tn-tape)' },
  },
  '& .MuiInputLabel-root': { color: 'var(--tn-text-3)' },
  '& .MuiInputLabel-root.Mui-focused': { color: 'var(--tn-tape)' },
  '& .MuiSelect-icon': { color: 'var(--tn-text-3)' },
};

const FreeBoardList = () => {
  const { t } = useTranslation();
  const [data, setData] = useState({ dtoList: [], pageList: [], page: 1, totalPage: 1 });
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const page = parseInt(searchParams.get('page')) || 1;
  const type = searchParams.get('type') || 'tcw';
  const keyword = searchParams.get('keyword') || '';

  const [searchType, setSearchType] = useState(type);
  const [searchKeyword, setSearchKeyword] = useState(keyword);

  useEffect(() => { fetchData(page, type, keyword); }, [page, type, keyword]);

  const fetchData = async (pageNum, sType, sKeyword) => {
    try {
      let url = `${BACKEND_API_BASE_URL}/freeboard?page=${pageNum}&size=10`;
      if (sType && sKeyword && sKeyword.trim() !== '') {
        url += `&type=${sType}&keyword=${encodeURIComponent(sKeyword)}`;
      }
      const res = await fetchWithAccess(url, { method: 'GET' });
      if (!res.ok) throw new Error('Failed to fetch');
      setData(await res.json());
    } catch (e) { console.error(e); }
  };

  const handlePageChange = (_, value) => {
    const params = new URLSearchParams();
    params.set('page', value);
    if (type) params.set('type', type);
    if (keyword) params.set('keyword', keyword);
    setSearchParams(params);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    params.set('page', '1');
    if (searchType) params.set('type', searchType);
    if (searchKeyword.trim()) params.set('keyword', searchKeyword);
    setSearchParams(params);
  };

  const handleResetSearch = () => {
    setSearchType('tcw');
    setSearchKeyword('');
    setSearchParams({ page: '1' });
  };

  return (
    <>
      <Helmet>
        <title>{t('board.meta_title')}</title>
        <meta name="description" content={t('board.meta_desc')} />
        <link rel="canonical" href="https://tnhub.kr/freeboard" />
      </Helmet>

      <Box sx={{ minHeight: '100vh', bgcolor: 'var(--tn-bg)', color: 'var(--tn-text)', position: 'relative', overflow: 'hidden' }}>
        {/* 배경 글로우 */}
        <Box sx={{
          position: 'absolute', top: '5%', left: '60%',
          width: '40vw', height: '40vw', maxWidth: 500, maxHeight: 500,
          background: 'radial-gradient(circle, rgba(242,194,48,0.06) 0%, transparent 65%)',
          pointerEvents: 'none',
        }} />

        <Container maxWidth="lg" sx={{ pt: { xs: 12, md: 14 }, pb: 10, position: 'relative', zIndex: 1 }}>
          {/* 헤더 */}
          <Box display="flex" justifyContent="space-between" alignItems="flex-end" mb={5}>
            <Box>
              <Typography
                variant="h3" component="h1" fontWeight={800}
                sx={{ color: 'var(--tn-text)', letterSpacing: '-1.5px', fontSize: { xs: '2rem', md: '2.4rem' } }}
              >
                {t('board.title')}
              </Typography>
            </Box>
            <Button
              variant="contained"
              startIcon={<EditIcon />}
              onClick={() => navigate('/freeboard/register')}
              sx={{
                px: 3, py: 1.4, borderRadius: '10px',
                bgcolor: 'var(--tn-tape)', color: 'var(--tn-tape-ink)', fontWeight: 700,
                textTransform: 'none', fontSize: '0.88rem',
                
                '&:hover': { bgcolor: 'var(--tn-tape-hover)', transform: 'translateY(-1px)' },
                transition: 'all 0.2s',
              }}
            >
              {t('board.write')}
            </Button>
          </Box>

          {/* 검색 */}
          <Box
            component="form"
            onSubmit={handleSearch}
            sx={{
              p: 3, mb: 4, borderRadius: '16px',
              border: '1px solid rgba(var(--tn-fg-rgb), 0.07)',
              bgcolor: 'rgba(var(--tn-fg-rgb), 0.02)',
            }}
          >
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
              <FormControl sx={{ minWidth: 160 }}>
                <InputLabel sx={{ color: 'var(--tn-text-3)', '&.Mui-focused': { color: 'var(--tn-tape)' } }}>{t('board.search_type')}</InputLabel>
                <Select
                  value={searchType}
                  label={t('board.search_type')}
                  onChange={(e) => setSearchType(e.target.value)}
                  sx={{
                    ...darkSx['& .MuiOutlinedInput-root'],
                    borderRadius: '10px',
                    color: 'var(--tn-text)',
                    '& .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(var(--tn-fg-rgb), 0.1)' },
                    '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(var(--tn-fg-rgb), 0.22)' },
                    '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: 'var(--tn-tape)' },
                    '& .MuiSelect-icon': { color: 'var(--tn-text-3)' },
                  }}
                  MenuProps={{
                    PaperProps: {
                      sx: { bgcolor: 'var(--tn-panel)', border: '1px solid rgba(var(--tn-fg-rgb), 0.08)', color: 'var(--tn-text)' }
                    }
                  }}
                >
                  {[
                    'tcw', 'tc', 't', 'c', 'w',
                  ].map((value) => ({ value, label: t(`board.types.${value}`) })).map(({ value, label }) => (
                    <MenuItem key={value} value={value} sx={{ '&:hover': { bgcolor: 'rgba(242,194,48,0.08)' } }}>
                      {label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              <TextField
                fullWidth
                label={t('board.keyword')}
                variant="outlined"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder={t('board.keyword_ph')}
                sx={darkSx}
              />

              <Stack direction="row" spacing={1.5} flexShrink={0}>
                <Button
                  type="submit"
                  variant="contained"
                  startIcon={<SearchIcon />}
                  sx={{
                    px: 2.5, height: 56, borderRadius: '10px',
                    bgcolor: 'var(--tn-tape)', color: 'var(--tn-tape-ink)', fontWeight: 600,
                    whiteSpace: 'nowrap', textTransform: 'none',
                    '&:hover': { bgcolor: 'var(--tn-tape)' },
                  }}
                >
                  {t('board.search')}
                </Button>
                <Button
                  variant="outlined"
                  onClick={handleResetSearch}
                  sx={{
                    px: 2.5, height: 56, borderRadius: '10px',
                    borderColor: 'rgba(var(--tn-fg-rgb), 0.1)', color: 'var(--tn-text-2)',
                    whiteSpace: 'nowrap', textTransform: 'none',
                    '&:hover': { borderColor: 'rgba(var(--tn-fg-rgb), 0.25)', bgcolor: 'rgba(var(--tn-fg-rgb), 0.04)' },
                  }}
                >
                  {t('board.reset')}
                </Button>
              </Stack>
            </Stack>
          </Box>

          {/* 테이블 헤더 */}
          <Box
            sx={{
              display: { xs: 'none', md: 'grid' },
              gridTemplateColumns: '80px 1fr 130px 120px 80px',
              px: 3, py: 1.5,
              borderRadius: '10px 10px 0 0',
              bgcolor: 'rgba(var(--tn-fg-rgb), 0.03)',
              border: '1px solid rgba(var(--tn-fg-rgb), 0.07)',
              borderBottom: 'none',
            }}
          >
            {t('board.head', { returnObjects: true }).map((label) => (
              <Typography key={label} sx={{ color: 'var(--tn-text-3)', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }}>
                {label}
              </Typography>
            ))}
          </Box>

          {/* 게시글 목록 */}
          <Box sx={{ border: '1px solid rgba(var(--tn-fg-rgb), 0.07)', borderRadius: '0 0 14px 14px', overflow: 'hidden' }}>
            {data.dtoList && data.dtoList.length > 0 ? (
              data.dtoList.map((dto, idx) => (
                <Box
                  key={dto.id}
                  onClick={() => navigate(`/freeboard/${dto.id}`)}
                  sx={{
                    display: { xs: 'flex', md: 'grid' },
                    flexWrap: 'wrap', columnGap: 1.5, rowGap: 0.6, alignItems: 'baseline',
                    gridTemplateColumns: '80px 1fr 130px 120px 80px',
                    px: { xs: 2, md: 3 }, py: 2,
                    cursor: 'pointer',
                    bgcolor: idx % 2 === 0 ? 'transparent' : 'rgba(var(--tn-fg-rgb), 0.01)',
                    borderTop: idx === 0 ? 'none' : '1px solid rgba(var(--tn-fg-rgb), 0.04)',
                    '&:hover': { bgcolor: 'rgba(242,194,48,0.05)' },
                    transition: 'background-color 0.15s',
                  }}
                >
                  <Typography sx={{ display: { xs: 'none', md: 'block' }, color: 'var(--tn-text-3)', fontSize: '0.82rem' }}>{dto.id}</Typography>
                  <Typography sx={{ flexBasis: { xs: '100%', md: 'auto' }, minWidth: 0, color: 'var(--tn-text)', fontSize: { xs: '0.95rem', md: '0.9rem' }, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', pr: { xs: 0, md: 2 } }}>
                    {dto.title}
                    {dto.commentCount > 0 && <Box component="span" sx={{ color: 'var(--tn-tape)', fontFamily: 'var(--tn-mono)', fontSize: '0.8rem', ml: 0.7 }}>[{dto.commentCount}]</Box>}
                  </Typography>
                  <Typography sx={{ color: 'var(--tn-text-2)', fontSize: { xs: '0.78rem', md: '0.82rem' } }}>{dto.writerNickname}</Typography>
                  <Typography sx={{ color: 'var(--tn-text-3)', fontSize: { xs: '0.76rem', md: '0.8rem' } }}>{new Date(dto.regDate).toLocaleDateString()}</Typography>
                  <Typography sx={{ color: 'var(--tn-text-3)', fontSize: { xs: '0.76rem', md: '0.8rem' } }}>
                    <Box component="span" sx={{ display: { md: 'none' } }}>{t('board.views_short')}</Box>{dto.viewCount}
                  </Typography>
                </Box>
              ))
            ) : (
              <Box sx={{ py: 8, textAlign: 'center' }}>
                <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.9rem' }}>
                  {keyword ? t('board.no_result', { q: keyword }) : t('board.no_posts')}
                </Typography>
              </Box>
            )}
          </Box>

          {/* 페이지네이션 */}
          <Box display="flex" justifyContent="center" mt={5}>
            <Pagination
              count={data.totalPage || 1}
              page={page}
              onChange={handlePageChange}
              sx={{
                '& .MuiPaginationItem-root': {
                  color: 'var(--tn-text-3)',
                  borderColor: 'rgba(var(--tn-fg-rgb), 0.08)',
                  '&:hover': { bgcolor: 'rgba(var(--tn-fg-rgb), 0.05)' },
                  '&.Mui-selected': { bgcolor: 'var(--tn-tape)', color: 'var(--tn-tape-ink)', borderColor: 'var(--tn-tape)' },
                },
              }}
            />
          </Box>
        </Container>
      </Box>
    </>
  );
};

export default FreeBoardList;
