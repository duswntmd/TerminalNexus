import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import {
    Container,
    Typography,
    Box,
    Button,
    Stack,
    Avatar,
    TextField,
    CircularProgress,
    Chip,
    Dialog,
    IconButton,
    Divider,
} from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import VisibilityIcon from '@mui/icons-material/Visibility';
import ThumbUpIcon from '@mui/icons-material/ThumbUp';
import ThumbDownIcon from '@mui/icons-material/ThumbDown';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import CloseIcon from '@mui/icons-material/Close';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';

import { Viewer } from '@toast-ui/react-editor';
import { sanitizeHtml } from '../../util/sanitizeHtml';
import '@toast-ui/editor/dist/toastui-editor.css';

import { usePost } from './hooks/usePost';
import { useComments } from './hooks/useComments';
import CommentItem from './components/CommentItem';

const BACKEND_API_BASE_URL = import.meta.env.VITE_BACKEND_API_BASE_URL;

/* ── 다크 인풋 공통 SX ── */
const darkInputSx = {
    '& .MuiOutlinedInput-root': {
        bgcolor: 'rgba(var(--tn-fg-rgb), 0.04)',
        borderRadius: '10px',
        color: 'var(--tn-text)',
        '& fieldset': { borderColor: 'rgba(var(--tn-fg-rgb), 0.1)' },
        '&:hover fieldset': { borderColor: 'rgba(var(--tn-fg-rgb), 0.22)' },
        '&.Mui-focused fieldset': { borderColor: 'var(--tn-tape)' },
    },
    '& .MuiInputBase-input::placeholder': { color: 'var(--tn-text-3)', opacity: 1 },
};

function FreeBoardRead() {
    const { t } = useTranslation();
    const { id } = useParams();
    const navigate = useNavigate();
    const { isLoggedIn } = useAuth();
    const loginPath = `/login?redirect=${encodeURIComponent(`/freeboard/${id}`)}`;
    // 로그인하지 않았으면 좋아요·싫어요 대신 로그인 안내
    const needLogin = (fn) => () => {
        if (isLoggedIn) fn();
        else if (window.confirm(t('board.login_to_vote'))) navigate(loginPath);
    };

    const [previewOpen, setPreviewOpen] = useState(false);
    const [previewUrl, setPreviewUrl] = useState('');

    const {
        post, loading, fetchPost,
        handleDelete, handleLike, handleDislike
    } = usePost(id);

    const {
        comments, commentText, setCommentText,
        editMode, setEditMode, replyMode, setReplyMode,
        fetchComments, handleCommentSubmit,
        handleCommentEdit, handleCommentDelete
    } = useComments(id);

    useEffect(() => {
        fetchPost();
        fetchComments();
    }, [fetchPost, fetchComments]);

    const onDelete = async () => {
        const success = await handleDelete();
        if (success) navigate('/freeboard');
    };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', bgcolor: 'var(--tn-bg)' }}>
                <CircularProgress sx={{ color: 'var(--tn-tape)' }} />
            </Box>
        );
    }

    if (!post) {
        return (
            <Box sx={{ minHeight: '100vh', bgcolor: 'var(--tn-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Box sx={{ p: 3, borderRadius: '14px', bgcolor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171' }}>
                    <Typography component="h1" sx={{ fontSize: '1rem', mb: 1.5 }}>{t('board.not_found')}</Typography>
                    <Button size="small" onClick={() => navigate('/freeboard')} sx={{ color: 'var(--tn-text)', textTransform: 'none' }}>{t('board.list')}</Button>
                </Box>
            </Box>
        );
    }

    const plain = (post.content || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/<[^>]+>/g, '').replace(/[#>*_`~\-[\]()]/g, '').replace(/\s+/g, ' ').trim();
    const totalComments = post.commentCount ?? comments.length;

    return (
        <Box sx={{ minHeight: '100vh', bgcolor: 'var(--tn-bg)', color: 'var(--tn-text)', pt: { xs: 10, md: 12 }, pb: 10 }}>
            <Helmet>
                <title>{t('board.read_title', { title: post.title })}</title>
                <meta name="description" content={plain.slice(0, 150) || post.title} />
                <link rel="canonical" href={`https://tnhub.kr/freeboard/${post.id}`} />
            </Helmet>
            {/* 배경 글로우 */}
            <Box sx={{
                position: 'fixed', top: '10%', right: '5%',
                width: '35vw', height: '35vw', maxWidth: 500, maxHeight: 500,
                background: 'radial-gradient(circle, rgba(242,194,48,0.05) 0%, transparent 65%)',
                pointerEvents: 'none', zIndex: 0,
            }} />

            <Container maxWidth="lg" sx={{ position: 'relative', zIndex: 1 }}>
                {/* 본문 카드 */}
                <Box
                    sx={{
                        borderRadius: '20px',
                        border: '1px solid rgba(var(--tn-fg-rgb), 0.07)',
                        bgcolor: 'rgba(var(--tn-fg-rgb), 0.02)',
                        p: { xs: 3, md: 5 },
                        mb: 4,
                    }}
                >
                    {/* 제목 */}
                    <Typography
                        component="h1" variant="h3" fontWeight={800}
                        sx={{ mb: 3, color: 'var(--tn-text)', letterSpacing: '-1px', lineHeight: 1.3, fontSize: { xs: '1.6rem', md: '2.2rem' } }}
                    >
                        {post.title}
                    </Typography>

                    {/* 메타 정보 */}
                    <Stack direction="row" spacing={1} flexWrap="wrap" gap={1} sx={{ mb: 4 }}>
                        <Chip
                            icon={<PersonIcon sx={{ fontSize: '0.9rem !important', color: '#71717a !important' }} />}
                            label={post.writerNickname}
                            size="small"
                            sx={{ bgcolor: 'rgba(var(--tn-fg-rgb), 0.04)', color: 'var(--tn-text-2)', border: '1px solid rgba(var(--tn-fg-rgb), 0.07)' }}
                        />
                        <Chip
                            icon={<AccessTimeIcon sx={{ fontSize: '0.9rem !important', color: '#71717a !important' }} />}
                            label={new Date(post.regDate).toLocaleString('ko-KR')}
                            size="small"
                            sx={{ bgcolor: 'rgba(var(--tn-fg-rgb), 0.04)', color: 'var(--tn-text-3)', border: '1px solid rgba(var(--tn-fg-rgb), 0.07)' }}
                        />
                        <Chip
                            icon={<VisibilityIcon sx={{ fontSize: '0.9rem !important', color: '#71717a !important' }} />}
                            label={t('board.views', { n: post.viewCount })}
                            size="small"
                            sx={{ bgcolor: 'rgba(var(--tn-fg-rgb), 0.04)', color: 'var(--tn-text-3)', border: '1px solid rgba(var(--tn-fg-rgb), 0.07)' }}
                        />
                    </Stack>

                    <Divider sx={{ borderColor: 'rgba(var(--tn-fg-rgb), 0.06)', mb: 4 }} />

                    {/* 본문 - Toast UI Viewer (다크 오버라이드) */}
                    <Box sx={{
                        minHeight: 120, mb: 4,
                        '& .toastui-editor-contents': {
                            color: '#d4d4d8 !important',
                            fontFamily: 'inherit !important',
                            fontSize: '0.95rem !important',
                            lineHeight: '1.8 !important',
                        },
                        '& .toastui-editor-contents p': { color: '#d4d4d8 !important' },
                        '& .toastui-editor-contents h1, & .toastui-editor-contents h2, & .toastui-editor-contents h3': { color: 'var(--tn-text) !important' },
                        '& .toastui-editor-contents code': {
                            bgcolor: 'rgba(var(--tn-fg-rgb), 0.08) !important',
                            color: '#a5b4fc !important',
                            borderRadius: '4px',
                            padding: '0.1em 0.4em',
                        },
                        '& .toastui-editor-contents blockquote': {
                            borderLeft: '3px solid rgba(242,194,48,0.4)',
                            color: '#71717a !important',
                        },
                    }}>
                        <Viewer
                            initialValue={post.content ? post.content
                                .replace(/!\[youtube_video\]\(https:\/\/img\.youtube\.com\/vi\/([a-zA-Z0-9_-]+)\/0\.jpg\)/g, (_, videoId) => {
                                    return `\n\n<div style="display:flex;justify-content:center;margin:20px 0"><iframe src="https://www.youtube.com/embed/${videoId}" width="640" height="360" frameborder="0" allow="accelerometer;autoplay;clipboard-write;encrypted-media;gyroscope;picture-in-picture" allowfullscreen></iframe></div>\n\n`;
                                })
                                .replace(/!\[(.*?)\]\((http:\/\/localhost:8080\/display\?fileName=.*?)\)/g, (_, alt, url) => {
                                    return `\n\n<div style="text-align:center;margin:20px 0"><img src="${url}" alt="${alt}" style="max-width:100%;height:auto;border-radius:8px;" /></div>\n\n`;
                                })
                                .replace(/\$\$widget\d+\s+@video\[(.*?)\]\$\$/g, (_, url) => {
                                    return `\n\n<div style="display:flex;justify-content:center;margin:20px 0"><video controls style="max-width:100%;border-radius:8px"><source src="${url}" type="video/mp4" /></video></div>\n\n`;
                                })
                                : ''}
                            customHTMLSanitizer={sanitizeHtml}
                        />
                    </Box>

                    {/* 첨부파일 */}
                    {post.fileDTOs && post.fileDTOs.length > 0 && (
                        <Box sx={{ mb: 4, p: 2.5, borderRadius: '12px', bgcolor: 'rgba(var(--tn-fg-rgb), 0.03)', border: '1px solid rgba(var(--tn-fg-rgb), 0.07)' }}>
                            <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.75rem', fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', mb: 1.5 }}>
                                {t('board.attachments')}
                            </Typography>
                            <Stack spacing={1}>
                                {post.fileDTOs.map((file, index) => {
                                    const isImage = file.type === 'IMAGE' || (file.fileName && file.fileName.match(/\.(jpg|jpeg|png|gif|bmp)$/i));
                                    const imageUrl = `${BACKEND_API_BASE_URL}/display?fileName=${encodeURIComponent(file.folderPath + "/" + file.uuid + "_" + file.fileName)}`;
                                    return (
                                        <Stack key={index} direction="row" alignItems="center" spacing={1.5}
                                            sx={{ p: 1.5, borderRadius: '8px', bgcolor: 'rgba(var(--tn-fg-rgb), 0.03)', border: '1px solid rgba(var(--tn-fg-rgb), 0.05)' }}
                                        >
                                            <Typography sx={{ fontSize: '0.85rem' }}>📎</Typography>
                                            <Typography
                                                component="a"
                                                href={`${BACKEND_API_BASE_URL}/download?fileName=${encodeURIComponent(file.folderPath + "/" + file.uuid + "_" + file.fileName)}`}
                                                target="_blank" rel="noopener noreferrer"
                                                sx={{ color: 'var(--tn-tape)', fontSize: '0.85rem', textDecoration: 'none', flex: 1, '&:hover': { textDecoration: 'underline' } }}
                                            >
                                                {file.fileName}
                                            </Typography>
                                            {isImage && (
                                                <IconButton size="small" onClick={() => { setPreviewUrl(imageUrl); setPreviewOpen(true); }}
                                                    sx={{ color: 'var(--tn-text-3)', '&:hover': { color: 'var(--tn-tape)' } }}>
                                                    <ZoomInIcon fontSize="small" />
                                                </IconButton>
                                            )}
                                        </Stack>
                                    );
                                })}
                            </Stack>
                        </Box>
                    )}

                    {/* 이미지 미리보기 모달 */}
                    <Dialog open={previewOpen} onClose={() => setPreviewOpen(false)} maxWidth="lg" fullWidth
                        PaperProps={{ style: { backgroundColor: 'transparent', boxShadow: 'none', maxHeight: '90vh' } }}
                    >
                        <Box sx={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                            <IconButton onClick={() => setPreviewOpen(false)}
                                sx={{ position: 'absolute', top: -40, right: 0, color: 'white', bgcolor: 'rgba(0,0,0,0.5)', '&:hover': { bgcolor: 'rgba(0,0,0,0.8)' } }}>
                                <CloseIcon />
                            </IconButton>
                            <img src={previewUrl} alt="Preview"
                                style={{ maxWidth: '100%', maxHeight: '85vh', objectFit: 'contain', borderRadius: '8px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }} />
                        </Box>
                    </Dialog>

                    {/* 좋아요 / 싫어요 */}
                    <Stack direction="row" spacing={2} justifyContent="center" sx={{ my: 4 }}>
                        <Button
                            variant={post.isLiked ? "contained" : "outlined"}
                            startIcon={<ThumbUpIcon />}
                            onClick={needLogin(handleLike)}
                            sx={post.isLiked
                                ? { bgcolor: 'var(--tn-tape)', color: 'var(--tn-tape-ink)', borderRadius: '10px', textTransform: 'none', '&:hover': { bgcolor: 'var(--tn-tape)' } }
                                : { borderColor: 'rgba(var(--tn-fg-rgb), 0.12)', color: 'var(--tn-text-2)', borderRadius: '10px', textTransform: 'none', '&:hover': { borderColor: 'var(--tn-tape)', color: 'var(--tn-tape)', bgcolor: 'rgba(242,194,48,0.06)' } }
                            }
                        >
                            {t('board.like', { n: post.likeCount })}
                        </Button>
                        <Button
                            variant={post.isDisliked ? "contained" : "outlined"}
                            startIcon={<ThumbDownIcon />}
                            onClick={needLogin(handleDislike)}
                            sx={post.isDisliked
                                ? { bgcolor: '#ef4444', color: '#fff', borderRadius: '10px', textTransform: 'none', '&:hover': { bgcolor: '#dc2626' } }
                                : { borderColor: 'rgba(var(--tn-fg-rgb), 0.12)', color: 'var(--tn-text-2)', borderRadius: '10px', textTransform: 'none', '&:hover': { borderColor: '#ef4444', color: '#ef4444', bgcolor: 'rgba(239,68,68,0.06)' } }
                            }
                        >
                            {t('board.dislike', { n: post.dislikeCount })}
                        </Button>
                    </Stack>

                    <Divider sx={{ borderColor: 'rgba(var(--tn-fg-rgb), 0.06)', mb: 3 }} />

                    {/* 하단 버튼 */}
                    <Stack direction="row" spacing={1.5} justifyContent="flex-end">
                        <Button
                            variant="outlined" startIcon={<ArrowBackIcon />}
                            onClick={() => navigate('/freeboard')}
                            sx={{ borderRadius: '10px', borderColor: 'rgba(var(--tn-fg-rgb), 0.1)', color: 'var(--tn-text-2)', textTransform: 'none', '&:hover': { borderColor: 'rgba(var(--tn-fg-rgb), 0.25)', bgcolor: 'rgba(var(--tn-fg-rgb), 0.03)' } }}
                        >
                            {t('board.list')}
                        </Button>
                        {post.canEdit && (
                            <Button variant="outlined" startIcon={<EditIcon />}
                                onClick={() => navigate(`/freeboard/edit/${id}`)}
                                sx={{ borderRadius: '10px', borderColor: 'rgba(242,194,48,0.3)', color: 'var(--tn-tape)', textTransform: 'none', '&:hover': { bgcolor: 'rgba(242,194,48,0.06)', borderColor: 'var(--tn-tape)' } }}
                            >
                                {t('board.edit')}
                            </Button>
                        )}
                        {post.canDelete && (
                            <Button variant="outlined" startIcon={<DeleteIcon />} onClick={onDelete}
                                sx={{ borderRadius: '10px', borderColor: 'rgba(239,68,68,0.25)', color: '#f87171', textTransform: 'none', '&:hover': { bgcolor: 'rgba(239,68,68,0.06)', borderColor: '#ef4444' } }}
                            >
                                {t('board.delete')}
                            </Button>
                        )}
                    </Stack>
                </Box>

                {/* ── 댓글 섹션 ── */}
                <Box>
                    <Typography sx={{ color: 'var(--tn-text)', fontWeight: 700, fontSize: '1rem', mb: 3 }}>
                        {t('board.comments')} <span style={{ color: 'var(--tn-text-3)', fontWeight: 400 }}>{t('board.comment_count', { n: totalComments })}</span>
                    </Typography>

                    {/* 댓글 작성 폼 (로그인 필요) */}
                    {!isLoggedIn ? (
                        <Box sx={{ p: 3, mb: 4, borderRadius: '16px', border: '1px solid rgba(var(--tn-fg-rgb), 0.07)', bgcolor: 'rgba(var(--tn-fg-rgb), 0.02)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                            <Typography sx={{ color: 'var(--tn-text-2)', fontSize: '0.9rem' }}>{t('board.comment_login')}</Typography>
                            <Button component={Link} to={loginPath} variant="contained"
                                sx={{ borderRadius: '10px', bgcolor: 'var(--tn-tape)', color: 'var(--tn-tape-ink)', fontWeight: 600, textTransform: 'none', '&:hover': { bgcolor: 'var(--tn-tape)' } }}>
                                {t('board.login')}
                            </Button>
                        </Box>
                    ) : (
                    <Box sx={{ p: 3, mb: 4, borderRadius: '16px', border: '1px solid rgba(var(--tn-fg-rgb), 0.07)', bgcolor: 'rgba(var(--tn-fg-rgb), 0.02)' }}>
                        {replyMode.active && (
                            <Box sx={{ mb: 2 }}>
                                <Chip
                                    label={t('board.replying', { name: replyMode.parentNickname })}
                                    onDelete={() => setReplyMode({ active: false, parentId: null })}
                                    size="small"
                                    sx={{ bgcolor: 'rgba(242,194,48,0.08)', color: 'var(--tn-tape)', border: '1px solid rgba(242,194,48,0.2)', '& .MuiChip-deleteIcon': { color: 'var(--tn-tape)' } }}
                                />
                            </Box>
                        )}
                        <TextField
                            fullWidth multiline minRows={3}
                            placeholder={t('board.comment_ph')}
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                            inputProps={{ maxLength: 1000 }}
                            helperText={commentText.length > 900 ? `${commentText.length} / 1000` : ' '}
                            FormHelperTextProps={{ sx: { color: 'var(--tn-text-3)', textAlign: 'right', mx: 0 } }}
                            sx={{ ...darkInputSx, mb: 1 }}
                        />
                        <Stack direction="row" spacing={1.5} justifyContent="flex-end">
                            {replyMode.active && (
                                <Button onClick={() => setReplyMode({ active: false, parentId: null })}
                                    sx={{ borderRadius: '10px', color: 'var(--tn-text-3)', textTransform: 'none' }}>
                                    {t('board.cancel')}
                                </Button>
                            )}
                            <Button variant="contained" onClick={handleCommentSubmit}
                                sx={{ borderRadius: '10px', bgcolor: 'var(--tn-tape)', color: 'var(--tn-tape-ink)', fontWeight: 600, textTransform: 'none', '&:hover': { bgcolor: 'var(--tn-tape)' } }}>
                                {t(replyMode.active ? 'board.write_reply' : 'board.write_comment')}
                            </Button>
                        </Stack>
                    </Box>
                    )}

                    {/* 댓글 목록 */}
                    <Stack spacing={2}>
                        {comments.map((comment) => (
                            <CommentItem
                                key={comment.id}
                                comment={comment}
                                depth={0}
                                editMode={editMode}
                                setEditMode={setEditMode}
                                replyMode={replyMode}
                                setReplyMode={setReplyMode}
                                handleCommentEdit={handleCommentEdit}
                                handleCommentDelete={handleCommentDelete}
                            />
                        ))}
                    </Stack>
                </Box>
            </Container>
        </Box>
    );
}

export default FreeBoardRead;
