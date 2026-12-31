import { useState, useCallback } from 'react';
import { fetchOptional, fetchWithAccess } from '../../../util/fetchUtil';
import i18n from '../../../i18n';

const BACKEND_API_BASE_URL = import.meta.env.VITE_BACKEND_API_BASE_URL;

export const usePost = (id) => {
    const [post, setPost] = useState(null);
    const [loading, setLoading] = useState(true);

    const fetchPost = useCallback(async () => {
        try {
            const res = await fetchOptional(`${BACKEND_API_BASE_URL}/freeboard/${id}`);
            if (res.ok) {
                const data = await res.json();
                setPost(data);
            }
        } catch (error) {
            console.error('게시글 조회 오류:', error);
        } finally {
            setLoading(false);
        }
    }, [id]);

    const handleDelete = useCallback(async () => {
        if (!window.confirm(i18n.t('board.confirm_delete'))) return false;

        try {
            const res = await fetchWithAccess(`${BACKEND_API_BASE_URL}/freeboard/${id}`, {
                method: 'DELETE'
            });

            if (res.ok) return true;
        } catch (error) {
            console.error('삭제 오류:', error);
            alert(i18n.t('board.delete_fail'));
        }
        return false;
    }, [id]);

    const handleLike = useCallback(async () => {
        try {
            const res = await fetchWithAccess(`${BACKEND_API_BASE_URL}/freeboard/${id}/like`, {
                method: 'POST'
            });

            if (res.ok) {
                await fetchPost();
            }
        } catch (error) {
            console.error('좋아요 오류:', error);
        }
    }, [id, fetchPost]);

    const handleDislike = useCallback(async () => {
        try {
            const res = await fetchWithAccess(`${BACKEND_API_BASE_URL}/freeboard/${id}/dislike`, {
                method: 'POST'
            });

            if (res.ok) {
                await fetchPost();
            }
        } catch (error) {
            console.error('싫어요 오류:', error);
        }
    }, [id, fetchPost]);

    return {
        post,
        loading,
        fetchPost,
        handleDelete,
        handleLike,
        handleDislike
    };
};
