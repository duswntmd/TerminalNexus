import React from 'react';
import { useTranslation } from 'react-i18next';
import {
    Box,
    Stack,
    Avatar,
    Typography,
    Chip,
    TextField,
    Button,
} from '@mui/material';

/* ── 다크 인풋 공통 SX ── */
const darkInputSx = {
    '& .MuiOutlinedInput-root': {
        bgcolor: 'rgba(var(--tn-fg-rgb), 0.04)',
        borderRadius: '10px',
        color: 'var(--tn-text)',
        '& fieldset': { borderColor: 'rgba(var(--tn-fg-rgb), 0.08)' },
        '&:hover fieldset': { borderColor: 'rgba(var(--tn-fg-rgb), 0.18)' },
        '&.Mui-focused fieldset': { borderColor: 'var(--tn-tape)' },
    },
    '& .MuiInputBase-input::placeholder': { color: 'var(--tn-text-3)', opacity: 1 },
};

/* 재귀 댓글 컴포넌트 */
const CommentItem = ({
    comment,
    depth = 0,
    editMode,
    setEditMode,
    replyMode,
    setReplyMode,
    handleCommentEdit,
    handleCommentDelete,
}) => {
    const { t } = useTranslation();
    const isDeleted = comment.isDeleted;
    // 수정일이 작성일보다 1초 넘게 늦을 때만 고친 댓글로 본다 (수정일이 없는 새 댓글 포함)
    const edited = !!comment.modDate && new Date(comment.modDate) - new Date(comment.regDate) > 1000;
    const avatarColor = isDeleted
        ? 'rgba(var(--tn-fg-rgb), 0.05)'
        : depth === 0
            ? 'rgba(242,194,48,0.15)'
            : 'rgba(var(--tn-fg-rgb), 0.07)';

    return (
        <Box>
            <Box
                sx={{
                    p: { xs: 2, md: 2.5 },
                    ml: depth * 4,
                    borderRadius: '14px',
                    border: '1px solid rgba(var(--tn-fg-rgb), 0.06)',
                    bgcolor: isDeleted
                        ? 'rgba(var(--tn-fg-rgb), 0.01)'
                        : depth === 0
                            ? 'rgba(var(--tn-fg-rgb), 0.02)'
                            : 'rgba(var(--tn-fg-rgb), 0.015)',
                }}
            >
                <Stack direction="row" spacing={1.5} alignItems="flex-start">
                    {/* 아바타 */}
                    <Avatar
                        sx={{
                            bgcolor: avatarColor,
                            color: isDeleted ? 'var(--tn-text-3)' : depth === 0 ? 'var(--tn-tape)' : 'var(--tn-text-3)',
                            width: depth === 0 ? 36 : 30,
                            height: depth === 0 ? 36 : 30,
                            fontSize: depth === 0 ? '0.9rem' : '0.75rem',
                            fontWeight: 700,
                            border: isDeleted ? 'none' : depth === 0 ? '1px solid rgba(242,194,48,0.25)' : '1px solid rgba(var(--tn-fg-rgb), 0.07)',
                            flexShrink: 0,
                        }}
                    >
                        {comment.writerNickname?.charAt(0) || '?'}
                    </Avatar>

                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        {/* 작성자 + 날짜 */}
                        <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" sx={{ mb: 0.8 }}>
                            <Typography sx={{
                                fontWeight: 700,
                                fontSize: depth === 0 ? '0.88rem' : '0.82rem',
                                color: isDeleted ? 'var(--tn-text-3)' : '#d4d4d8',
                            }}>
                                {isDeleted ? '—' : comment.writerNickname}
                            </Typography>
                            <Typography sx={{ fontSize: '0.72rem', color: 'var(--tn-text-3)' }}>
                                {new Date(comment.regDate).toLocaleString('ko-KR')}
                            </Typography>
                            {!isDeleted && edited && (
                                <Chip label={t('board.edited')} size="small" variant="outlined"
                                    sx={{ height: 18, fontSize: '0.62rem', borderColor: 'rgba(var(--tn-fg-rgb), 0.1)', color: 'var(--tn-text-3)' }} />
                            )}
                            {isDeleted && (
                                <Chip label={t('board.deleted')} size="small"
                                    sx={{ height: 18, fontSize: '0.62rem', bgcolor: 'rgba(var(--tn-fg-rgb), 0.04)', color: 'var(--tn-text-3)', border: '1px solid rgba(var(--tn-fg-rgb), 0.06)' }} />
                            )}
                        </Stack>

                        {/* 삭제된 댓글 */}
                        {isDeleted ? (
                            <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.85rem', fontStyle: 'italic' }}>
                                {t('board.deleted_comment')}
                            </Typography>
                        ) : (
                            <>
                                {/* 수정 모드 */}
                                {editMode.active && editMode.commentId === comment.id ? (
                                    <>
                                        <TextField
                                            fullWidth multiline minRows={2}
                                            inputProps={{ maxLength: 1000 }}
                                            value={editMode.text}
                                            onChange={(e) => setEditMode({ ...editMode, text: e.target.value })}
                                            sx={{ ...darkInputSx, mb: 1 }}
                                        />
                                        <Stack direction="row" spacing={1}>
                                            <Button size="small" variant="contained"
                                                onClick={() => handleCommentEdit(comment.id)}
                                                sx={{ borderRadius: '8px', bgcolor: 'var(--tn-tape)', color: 'var(--tn-tape-ink)', textTransform: 'none', fontSize: '0.78rem', '&:hover': { bgcolor: 'var(--tn-tape)' } }}>
                                                {t('board.save')}
                                            </Button>
                                            <Button size="small"
                                                onClick={() => setEditMode({ active: false, commentId: null, text: '' })}
                                                sx={{ borderRadius: '8px', color: 'var(--tn-text-3)', textTransform: 'none', fontSize: '0.78rem' }}>
                                                {t('board.cancel')}
                                            </Button>
                                        </Stack>
                                    </>
                                ) : (
                                    <>
                                        <Typography sx={{
                                            color: 'var(--tn-text-2)', fontSize: depth === 0 ? '0.9rem' : '0.85rem',
                                            mb: 1, whiteSpace: 'pre-wrap', lineHeight: 1.65,
                                        }}>
                                            {comment.comment}
                                        </Typography>
                                        <Stack direction="row" spacing={0.5}>
                                            <Button size="small"
                                                onClick={() => setReplyMode({ active: true, parentId: comment.id, parentNickname: comment.writerNickname })}
                                                sx={{ borderRadius: '7px', color: 'var(--tn-text-3)', textTransform: 'none', fontSize: '0.75rem', px: 1.2, py: 0.4, minWidth: 'auto', '&:hover': { color: 'var(--tn-tape)', bgcolor: 'rgba(242,194,48,0.06)' } }}>
                                                {t('board.reply')}
                                            </Button>
                                            {comment.canEdit && (
                                                <Button size="small"
                                                    onClick={() => setEditMode({ active: true, commentId: comment.id, text: comment.comment })}
                                                    sx={{ borderRadius: '7px', color: 'var(--tn-text-3)', textTransform: 'none', fontSize: '0.75rem', px: 1.2, py: 0.4, minWidth: 'auto', '&:hover': { color: '#a3a3a3', bgcolor: 'rgba(var(--tn-fg-rgb), 0.04)' } }}>
                                                    {t('board.edit')}
                                                </Button>
                                            )}
                                            {comment.canDelete && (
                                                <Button size="small"
                                                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleCommentDelete(comment.id); }}
                                                    sx={{ borderRadius: '7px', color: 'var(--tn-text-3)', textTransform: 'none', fontSize: '0.75rem', px: 1.2, py: 0.4, minWidth: 'auto', '&:hover': { color: '#f87171', bgcolor: 'rgba(239,68,68,0.06)' } }}>
                                                    {t('board.delete')}
                                                </Button>
                                            )}
                                        </Stack>
                                    </>
                                )}
                            </>
                        )}
                    </Box>
                </Stack>
            </Box>

            {/* 대댓글 재귀 렌더링 */}
            {comment.children && comment.children.length > 0 && (
                <Box sx={{ mt: 1 }}>
                    <Stack spacing={1}>
                        {comment.children.map((child) => (
                            <CommentItem
                                key={child.id}
                                comment={child}
                                depth={depth + 1}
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
            )}
        </Box>
    );
};

export default CommentItem;
