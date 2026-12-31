import { useState, useCallback } from 'react';
import { fetchOptional, fetchWithAccess } from '../../../util/fetchUtil';
import i18n from '../../../i18n';

const BACKEND_API_BASE_URL = import.meta.env.VITE_BACKEND_API_BASE_URL;

/** 서버가 보낸 오류 문구 (없으면 기본 문구) */
export const errorMessage = async (err, fallback) => {
    try {
        const body = await err?.response?.json();
        if (body?.message) return body.message;
    } catch { /* 본문 없음 */ }
    return fallback;
};

export const useComments = (boardId) => {
    const [comments, setComments] = useState([]);
    const [commentText, setCommentText] = useState('');
    const [editMode, setEditMode] = useState({ active: false, commentId: null, text: '' });
    const [replyMode, setReplyMode] = useState({ active: false, parentId: null });

    const fetchComments = useCallback(async () => {
        try {
            const res = await fetchOptional(`${BACKEND_API_BASE_URL}/freeboard/${boardId}/comments`, {
                method: 'GET',
                cache: 'no-cache',
                headers: {
                    'Cache-Control': 'no-cache, no-store, must-revalidate',
                    'Pragma': 'no-cache',
                    'Expires': '0'
                }
            });
            
            if (res.ok) {
                const data = await res.json();
                setComments(data);
            }
        } catch (error) {
            console.error('댓글 조회 오류:', error);
        }
    }, [boardId]);

    const handleCommentSubmit = useCallback(async () => {
        if (!commentText.trim()) {
            alert(i18n.t('board.comment_empty'));
            return;
        }

        try {
            const res = await fetchWithAccess(`${BACKEND_API_BASE_URL}/freeboard/${boardId}/comments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    comment: commentText,
                    parentId: replyMode.active ? replyMode.parentId : null
                })
            });

            if (res.ok) {
                setCommentText('');
                setReplyMode({ active: false, parentId: null });
                await fetchComments();
            }
        } catch (error) {
            alert(await errorMessage(error, i18n.t('board.comment_add_fail')));
        }
    }, [boardId, commentText, replyMode, fetchComments]);

    const handleCommentEdit = useCallback(async (commentId) => {
        if (!editMode.text.trim()) {
            alert(i18n.t('board.comment_empty'));
            return;
        }

        try {
            const res = await fetchWithAccess(`${BACKEND_API_BASE_URL}/freeboard/${boardId}/comments/${commentId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ comment: editMode.text })
            });

            if (res.ok) {
                setEditMode({ active: false, commentId: null, text: '' });
                await fetchComments();
            }
        } catch (error) {
            alert(await errorMessage(error, i18n.t('board.comment_edit_fail')));
        }
    }, [boardId, editMode, fetchComments]);

    const handleCommentDelete = useCallback(async (commentId) => {
        if (!window.confirm(i18n.t('board.confirm_delete'))) return;

        try {
            const res = await fetchWithAccess(`${BACKEND_API_BASE_URL}/freeboard/${boardId}/comments/${commentId}`, {
                method: 'DELETE'
            });

            if (res.ok) await fetchComments();
        } catch (error) {
            alert(await errorMessage(error, i18n.t('board.comment_delete_fail')));
        }
    }, [boardId, fetchComments]);

    return {
        comments,
        commentText,
        setCommentText,
        editMode,
        setEditMode,
        replyMode,
        setReplyMode,
        fetchComments,
        handleCommentSubmit,
        handleCommentEdit,
        handleCommentDelete
    };
};
