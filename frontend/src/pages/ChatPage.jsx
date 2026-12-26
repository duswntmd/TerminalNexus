import React, { useState, useEffect, useRef } from 'react';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { Client } from '@stomp/stompjs';
import {
    Container,
    Typography,
    TextField,
    Button,
    Box,
    List,
    ListItem,
    ListItemText,
    Tabs,
    Tab,
    Chip,
    Avatar,
    Divider,
    IconButton,
    Badge,
} from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import GroupIcon from '@mui/icons-material/Group';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import WhisperIcon from '@mui/icons-material/VolumeDown';

const BACKEND_URL = import.meta.env.VITE_API_URL ||
    (window.location.hostname === 'localhost'
        ? 'http://localhost:8080'
        : `${window.location.protocol}//${window.location.host}`);

const ChatPage = () => {
    const { t } = useTranslation();
    const { user, loading: authLoading } = useAuth();
    const [stompClient, setStompClient] = useState(null);
    const [connected, setConnected] = useState(false);
    const [currentTab, setCurrentTab] = useState(0);
    const [messages, setMessages] = useState([]);
    const [inputMessage, setInputMessage] = useState('');
    const [onlineUsers, setOnlineUsers] = useState([]);
    const [whisperTarget, setWhisperTarget] = useState('');
    const [lastWhisperTarget, setLastWhisperTarget] = useState('');
    const [historyLoading, setHistoryLoading] = useState(false);
    const messagesEndRef = useRef(null);
    const subscriptionRef = useRef(null);
    // 익명 채팅: 내가 보낸 메시지 content를 추적하여 에코 중복 방지
    const pendingAnonMessages = useRef(new Set());

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => { scrollToBottom(); }, [messages]);

    useEffect(() => {
        if (!user) return;

        // SockJS 대신 순수 WebSocket 사용 (sockjs-client의 unload 경고 제거)
        const wsUrl = BACKEND_URL
            .replace(/^http:/, 'ws:')
            .replace(/^https:/, 'wss:');

        const client = new Client({
            // SockJS 엔드포인트의 raw WebSocket 경로 (nginx /ws-chat/ 프록시 경유)
            brokerURL: `${wsUrl}/ws-chat/websocket`,
            debug: () => {},  // 콘솔 디버그 로그 비활성화
            reconnectDelay: 5000,
            heartbeatIncoming: 4000,
            heartbeatOutgoing: 4000,
        });

        // 연결(재연결)마다 최신 AccessToken 전달 → 서버가 사용자 확인 (귓속말 수신에 필요)
        client.beforeConnect = () => {
            const token = localStorage.getItem('accessToken');
            client.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
        };

        client.onConnect = () => {
            console.log('WebSocket 연결 성공!');
            setConnected(true);
            subscribeToRoom(client, getRoomId());
            client.subscribe('/user/queue/whisper', (message) => {
                const whisperMsg = JSON.parse(message.body);
                setMessages(prev => [...prev, { ...whisperMsg, isWhisper: true }]);
            });
            client.publish({
                destination: `/app/chat.addUser/${getRoomId()}`,
                body: JSON.stringify({ sender: user.nickname, type: 'JOIN' })
            });
            fetchOnlineUsers();
        };

        client.onStompError = (frame) => console.error('STOMP 에러:', frame);
        client.activate();
        setStompClient(client);
        return () => { if (client) client.deactivate(); };
        // 연결은 사용자가 바뀔 때만 새로 맺는다 (방 이동은 아래 effect가 구독만 바꿈)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    useEffect(() => {
        if (stompClient && connected) {
            setMessages([]);
            subscribeToRoom(stompClient, getRoomId());
        }
        // 탭을 바꿀 때만 다시 구독한다. 연결 상태 변화는 위 onConnect가 처리
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentTab]);

    const getRoomId = () => {
        switch (currentTab) {
            case 0: return 'public';
            case 1: return 'anonymous';
            default: return 'public';
        }
    };

    const subscribeToRoom = (client, roomId) => {
        if (subscriptionRef.current) subscriptionRef.current.unsubscribe();
        const isAnonRoom = roomId === 'anonymous'; // roomId로 익명 방 판별 (Jackson 직렬화 이슈 우회)
        const subscription = client.subscribe(`/topic/${roomId}`, (message) => {
            const receivedMessage = JSON.parse(message.body);

            // 익명 채팅: pending Set에 있으면 내가 보낸 메시지 → isMine:true
            if (isAnonRoom && receivedMessage.type === 'CHAT') {
                if (pendingAnonMessages.current.has(receivedMessage.content)) {
                    pendingAnonMessages.current.delete(receivedMessage.content);
                    setMessages(prev => [...prev, { ...receivedMessage, isMine: true }]);
                    return;
                }
            }

            setMessages(prev => [...prev, receivedMessage]);
            if (receivedMessage.type === 'JOIN' || receivedMessage.type === 'LEAVE') {
                fetchOnlineUsers();
            }
        });
        subscriptionRef.current = subscription;

        // 채팅방 구독 후 히스토리 로드
        fetchChatHistory(roomId);
    };




    /**
     * 채팅 히스토리 로드
     * - 서버에서 최근 100건(시간순)을 받아 messages 초기값으로 설정
     * - 이후 도착하는 WebSocket 메시지와 자연스럽게 이어짐
     */
    const fetchChatHistory = async (roomId) => {
        setHistoryLoading(true);
        try {
            const token = localStorage.getItem('accessToken');
            const res = await fetch(`${BACKEND_URL}/api/chat/history/${roomId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const history = await res.json();
                /**
                 * isOwner: 서버에서 senderId를 비교한 결과(boolean)
                 * - 익명 채팅: 서버만 알고 있는 senderId로 비교 → 프론트에는 boolean만 전달
                 * - 전체 채팅: 동일하게 isOwner 사용 (일관성)
                 */
                const enriched = history.map(msg => ({
                    ...msg,
                    isMine: msg.isOwner === true,
                }));
                setMessages(enriched);
            }
        } catch (error) {
            console.error('채팅 히스토리 조회 실패:', error);
        } finally {
            setHistoryLoading(false);
        }
    };

    const fetchOnlineUsers = async () => {
        try {
            const token = localStorage.getItem('accessToken');
            const res = await fetch(`${BACKEND_URL}/api/chat/users`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) setOnlineUsers(await res.json());
        } catch (error) {
            console.error('온라인 사용자 조회 실패:', error);
        }
    };

    const sendMessage = () => {
        if (!inputMessage.trim() || !stompClient || !connected) return;
        const trimmedMessage = inputMessage.trim();

        const whisperMatch = trimmedMessage.match(/^\/(w|whisper)\s+(\S+)\s+(.+)$/);
        if (whisperMatch) { sendWhisperCommand(whisperMatch[2], whisperMatch[3]); return; }

        const replyMatch = trimmedMessage.match(/^\/r\s+(.+)$/);
        if (replyMatch) {
            if (!lastWhisperTarget) {
                setMessages(prev => [...prev, { type: 'CHAT', sender: t('chatpage.system'), content: t('chatpage.no_reply_target'), timestamp: new Date() }]);
                setInputMessage('');
                return;
            }
            sendWhisperCommand(lastWhisperTarget, replyMatch[1]);
            return;
        }

        const messageBody = {
            sender: currentTab === 1 ? '익명' : user.nickname,
            senderId: user.username || user.nickname,
            content: inputMessage,
            type: 'CHAT',
            roomType: currentTab === 1 ? 'ANONYMOUS' : 'PUBLIC',
            isAnonymous: currentTab === 1,
        };

        // 익명 채팅: 서버 에코가 오기 전에 pending Set에 등록 (isMine 판별용)
        if (currentTab === 1) {
            pendingAnonMessages.current.add(inputMessage);
        }


        stompClient.publish({
            destination: `/app/chat.sendMessage/${getRoomId()}`,
            body: JSON.stringify(messageBody),
        });
        setInputMessage('');
    };


    const sendWhisperCommand = (targetUser, message) => {
        if (!onlineUsers.includes(targetUser)) {
            setMessages(prev => [...prev, { type: 'CHAT', sender: t('chatpage.system'), content: t('chatpage.user_not_found', { name: targetUser }), timestamp: new Date() }]);
            setInputMessage('');
            return;
        }
        stompClient.publish({
            destination: '/app/chat.whisper',
            body: JSON.stringify({ sender: user.nickname, senderId: user.id, receiver: targetUser, content: message, type: 'WHISPER' })
        });
        setLastWhisperTarget(targetUser);
        setInputMessage('');
    };

    const sendWhisper = () => {
        if (!whisperTarget || !inputMessage.trim() || !stompClient) return;
        stompClient.publish({
            destination: '/app/chat.whisper',
            body: JSON.stringify({ sender: user.nickname, senderId: user.id, receiver: whisperTarget, content: inputMessage, type: 'WHISPER' })
        });
        setLastWhisperTarget(whisperTarget);
        setInputMessage('');
        setWhisperTarget('');
    };

    const handleKeyPress = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            whisperTarget ? sendWhisper() : sendMessage();
        }
    };

    const formatTime = (timestamp) => {
        if (!timestamp) return '';
        return new Date(timestamp).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    };

    /* ── 메시지 렌더링 ── */
    const renderMessage = (msg, index) => {
        /**
         * isMine 판별 우선순위:
         * 1. isMine 플래그(WebSocket 실시간 메시지 및 히스토리 모두)
         * 2. isOwner (서버에서 senderId 비교 결과 — 주로 히스토리용)
         * 3. sender 비교 (전체 채팅 실시간 폴백립)
         */
        const isMyMessage = msg.isMine === true
            || msg.isOwner === true
            || (!msg.isAnonymous && msg.sender === user?.nickname);
        const isSystemMessage = msg.type === 'JOIN' || msg.type === 'LEAVE';
        const isWhisper = msg.isWhisper || msg.type === 'WHISPER';


        if (isSystemMessage) {
            return (
                <Box key={index} textAlign="center" my={1}>
                    <Chip
                        label={t(msg.type === 'JOIN' ? 'chatpage.joined' : 'chatpage.left', { name: msg.sender })}
                        size="small"
                        sx={{
                            bgcolor: msg.type === 'JOIN' ? 'rgba(52,211,153,0.08)' : 'rgba(255,255,255,0.04)',
                            color: msg.type === 'JOIN' ? '#34d399' : 'var(--tn-text-3)',
                            border: msg.type === 'JOIN' ? '1px solid rgba(52,211,153,0.2)' : '1px solid rgba(255,255,255,0.07)',
                            fontSize: '0.72rem',
                        }}
                    />
                </Box>
            );
        }

        return (
            <Box
                key={index}
                display="flex"
                justifyContent={isMyMessage ? 'flex-end' : 'flex-start'}
                mb={1.5}
            >
                <Box maxWidth="70%">
                    {!isMyMessage && (
                        <Box display="flex" alignItems="center" gap={0.5} mb={0.5}>
                            <Avatar sx={{
                                width: 22, height: 22, fontSize: '0.68rem',
                                bgcolor: 'rgba(255,255,255,0.08)', color: 'var(--tn-text-2)',
                            }}>
                                {msg.sender[0]}
                            </Avatar>
                            <Typography sx={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--tn-text-2)' }}>
                                {msg.sender}
                            </Typography>
                            {isWhisper && (
                                <Chip label={t('chatpage.whisper')} size="small" sx={{
                                    height: 16, bgcolor: 'rgba(168,85,247,0.1)', color: '#c084fc',
                                    border: '1px solid rgba(168,85,247,0.2)', fontSize: '0.6rem', fontWeight: 700,
                                }} />
                            )}
                        </Box>
                    )}
                    {isMyMessage && isWhisper && (
                        <Box display="flex" alignItems="center" gap={0.5} mb={0.5} justifyContent="flex-end">
                            <Chip label={t('chatpage.whisper_to', { name: msg.receiver })} size="small" sx={{
                                height: 16, bgcolor: 'rgba(168,85,247,0.1)', color: '#c084fc',
                                border: '1px solid rgba(168,85,247,0.2)', fontSize: '0.6rem', fontWeight: 700,
                            }} />
                        </Box>
                    )}
                    <Box
                        sx={{
                            px: 1.8, py: 1.2,
                            borderRadius: isMyMessage ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                            bgcolor: isMyMessage
                                ? (isWhisper ? 'rgba(147,51,234,0.3)' : 'rgba(242,194,48,0.22)')
                                : (isWhisper ? 'rgba(168,85,247,0.08)' : 'rgba(255,255,255,0.05)'),
                            border: isWhisper
                                ? '1px solid rgba(168,85,247,0.25)'
                                : isMyMessage
                                    ? '1px solid rgba(242,194,48,0.3)'
                                    : '1px solid rgba(255,255,255,0.06)',
                        }}
                    >
                        <Typography sx={{ color: '#e4e4e7', fontSize: '0.88rem', lineHeight: 1.5 }}>
                            {msg.content}
                        </Typography>
                        <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.68rem', display: 'block', mt: 0.5, textAlign: isMyMessage ? 'right' : 'left' }}>
                            {formatTime(msg.timestamp)}
                        </Typography>
                    </Box>
                </Box>
            </Box>
        );
    };

    /* ── 로딩 상태 ── */
    if (authLoading || !user) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', bgcolor: 'var(--tn-bg)' }}>
                <Box sx={{
                    width: 32, height: 32,
                    border: '3px solid rgba(255,255,255,0.08)',
                    borderTop: '3px solid var(--tn-tape)',
                    borderRadius: '50%',
                    animation: 'spin 0.8s linear infinite',
                }} />
                <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </Box>
        );
    }

    return (
        <>
            <Helmet>
                <title>{t('chatpage.meta_title')}</title>
                <meta name="description" content={t('chatpage.meta_desc')} />
            </Helmet>

            <Box sx={{ minHeight: '100vh', bgcolor: 'var(--tn-bg)', color: '#fff', pt: { xs: 10, md: 12 }, pb: 4, px: { xs: 1, md: 2 } }}>
                <Container maxWidth="lg">
                    <Box display="flex" gap={2} height="calc(100vh - 140px)">

                        {/* ── 왼쪽: 채팅 영역 ── */}
                        <Box
                            sx={{
                                flex: 1, display: 'flex', flexDirection: 'column',
                                borderRadius: '20px',
                                border: '1px solid rgba(255,255,255,0.07)',
                                bgcolor: 'rgba(255,255,255,0.02)',
                                overflow: 'hidden',
                            }}
                        >
                            {/* 헤더 */}
                            <Box sx={{ p: 2.5, borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', gap: 2 }}>
                                <Typography sx={{ fontSize: '1rem', fontWeight: 700, color: '#f4f4f5' }}>
                                    {t('chatpage.title')}
                                </Typography>
                                <Chip
                                    label={t(connected ? 'chatpage.connected' : 'chatpage.connecting')}
                                    size="small"
                                    sx={{
                                        bgcolor: connected ? 'rgba(52,211,153,0.1)' : 'rgba(255,255,255,0.05)',
                                        color: connected ? '#34d399' : 'var(--tn-text-3)',
                                        border: connected ? '1px solid rgba(52,211,153,0.25)' : '1px solid rgba(255,255,255,0.08)',
                                        fontSize: '0.7rem', fontWeight: 600,
                                    }}
                                />
                            </Box>

                            {/* 탭 */}
                            <Tabs
                                value={currentTab}
                                onChange={(e, v) => setCurrentTab(v)}
                                sx={{
                                    borderBottom: '1px solid rgba(255,255,255,0.06)',
                                    '& .MuiTab-root': { color: 'var(--tn-text-3)', textTransform: 'none', fontWeight: 500, fontSize: '0.85rem', minHeight: 48 },
                                    '& .Mui-selected': { color: 'var(--tn-tape) !important' },
                                    '& .MuiTabs-indicator': { bgcolor: 'var(--tn-tape)' },
                                }}
                            >
                                <Tab icon={<GroupIcon sx={{ fontSize: '1.1rem' }} />} iconPosition="start" label={t('chatpage.tab_all')} />
                                <Tab icon={<VisibilityOffIcon sx={{ fontSize: '1.1rem' }} />} iconPosition="start" label={t('chatpage.tab_anon')} />
                            </Tabs>

                            {/* 메시지 영역 */}
                            <Box flex={1} overflow="auto" p={2.5} sx={{
                                '&::-webkit-scrollbar': { width: 4 },
                                '&::-webkit-scrollbar-track': { bgcolor: 'transparent' },
                                '&::-webkit-scrollbar-thumb': { bgcolor: 'rgba(255,255,255,0.1)', borderRadius: 2 },
                            }}>
                                {/* 히스토리 로딩 스피너 */}
                                {historyLoading && (
                                    <Box display="flex" justifyContent="center" alignItems="center" py={3} gap={1}>
                                        <Box sx={{
                                            width: 16, height: 16,
                                            border: '2px solid rgba(255,255,255,0.08)',
                                            borderTop: '2px solid var(--tn-tape)',
                                            borderRadius: '50%',
                                            animation: 'spin 0.8s linear infinite',
                                        }} />
                                        <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.72rem' }}>{t('chatpage.loading_history')}</Typography>
                                        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                                    </Box>
                                )}
                                {/* 히스토리/실시간 메시지 렌더링 */}
                                {messages.map((msg, index) => renderMessage(msg, index))}
                                <div ref={messagesEndRef} />
                            </Box>

                            {/* 입력 영역 */}
                            <Box sx={{ p: 2, borderTop: '1px solid rgba(255,255,255,0.06)', bgcolor: 'rgba(0,0,0,0.2)' }}>
                                {whisperTarget && (
                                    <Box mb={1.5}>
                                        <Chip
                                            label={t('chatpage.whisper_chip', { name: whisperTarget })}
                                            onDelete={() => setWhisperTarget('')}
                                            size="small"
                                            sx={{
                                                bgcolor: 'rgba(168,85,247,0.1)', color: '#c084fc',
                                                border: '1px solid rgba(168,85,247,0.25)', fontWeight: 600,
                                                '& .MuiChip-deleteIcon': { color: '#c084fc', '&:hover': { color: '#a855f7' } },
                                            }}
                                        />
                                    </Box>
                                )}
                                <Box display="flex" gap={1.5} alignItems="center">
                                    <TextField
                                        fullWidth multiline maxRows={3}
                                        placeholder={whisperTarget ? t('chatpage.whisper_ph', { name: whisperTarget }) : t('chatpage.input_ph')}
                                        value={inputMessage}
                                        onChange={(e) => setInputMessage(e.target.value)}
                                        onKeyPress={handleKeyPress}
                                        disabled={!connected}
                                        slotProps={{ htmlInput: { maxLength: 500 } }}
                                        variant="outlined"
                                        sx={{
                                            '& .MuiOutlinedInput-root': {
                                                bgcolor: 'rgba(255,255,255,0.04)', borderRadius: '12px', color: '#f4f4f5',
                                                '& fieldset': { borderColor: 'rgba(255,255,255,0.08)' },
                                                '&:hover fieldset': { borderColor: 'rgba(255,255,255,0.18)' },
                                                '&.Mui-focused fieldset': { borderColor: 'var(--tn-tape)' },
                                            },
                                            '& .MuiInputBase-input::placeholder': { color: 'var(--tn-text-3)', opacity: 1 },
                                        }}
                                    />
                                    <Button
                                        variant="contained"
                                        onClick={whisperTarget ? sendWhisper : sendMessage}
                                        disabled={!connected || !inputMessage.trim()}
                                        sx={{
                                            minWidth: 90, height: 56, borderRadius: '12px',
                                            fontWeight: 700, fontSize: '0.88rem', textTransform: 'none',
                                            bgcolor: whisperTarget ? '#9333ea' : 'var(--tn-tape)', color: '#fff', boxShadow: 'none',
                                            '&:hover:not(:disabled)': { bgcolor: whisperTarget ? '#7c3aed' : 'var(--tn-tape)', transform: 'translateY(-1px)' },
                                            '&.Mui-disabled': { bgcolor: 'rgba(255,255,255,0.05)', color: 'var(--tn-text-3)' },
                                            transition: 'all 0.2s',
                                        }}
                                    >
                                        <SendIcon sx={{ fontSize: '1.1rem', mr: 0.5 }} />
                                        {t('chatpage.send')}
                                    </Button>
                                </Box>
                            </Box>
                        </Box>

                        {/* ── 오른쪽: 온라인 사용자 ── */}
                        <Box
                            sx={{
                                width: 220, display: { xs: 'none', md: 'flex' }, flexDirection: 'column',
                                borderRadius: '20px',
                                border: '1px solid rgba(255,255,255,0.07)',
                                bgcolor: 'rgba(255,255,255,0.02)',
                                p: 2.5, overflow: 'hidden',
                            }}
                        >
                            {/* 익명 채팅: 참여자 수만 표시, 전체 채팅: 실제 사용자 목록 표시 */}
                            {currentTab === 1 ? (
                                /* ── 익명 채팅 사이드바: 신원 비공개 ── */
                                <Box display="flex" flexDirection="column" alignItems="center" justifyContent="center" flex={1} gap={2}>
                                    <Box
                                        sx={{
                                            width: 56, height: 56, borderRadius: '50%',
                                            bgcolor: 'rgba(242,194,48,0.08)',
                                            border: '1px solid rgba(242,194,48,0.2)',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        }}
                                    >
                                        <VisibilityOffIcon sx={{ color: 'var(--tn-tape)', fontSize: '1.6rem' }} />
                                    </Box>
                                    <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.72rem', fontWeight: 600, textAlign: 'center', lineHeight: 1.6 }}>
                                        <span dangerouslySetInnerHTML={{ __html: t('chatpage.anon_note') }} />
                                    </Typography>
                                    <Chip
                                        label={t('chatpage.anon_count', { n: onlineUsers.length })}
                                        size="small"
                                        sx={{ bgcolor: 'rgba(242,194,48,0.08)', color: 'var(--tn-tape)', border: '1px solid rgba(242,194,48,0.2)', fontSize: '0.72rem' }}
                                    />
                                </Box>
                            ) : (
                                /* ── 전체 채팅 사이드바: 실제 사용자 목록 ── */
                                <>
                                    <Typography sx={{ color: 'var(--tn-text-3)', fontSize: '0.7rem', fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', mb: 1.5 }}>
                                        Online
                                    </Typography>
                                    <Chip
                                        label={t('chatpage.online_count', { n: onlineUsers.length })}
                                        size="small"
                                        sx={{ mb: 2, alignSelf: 'flex-start', bgcolor: 'rgba(52,211,153,0.08)', color: '#34d399', border: '1px solid rgba(52,211,153,0.2)', fontSize: '0.72rem' }}
                                    />
                                    <Divider sx={{ borderColor: 'rgba(255,255,255,0.06)', mb: 2 }} />
                                    <Box flex={1} overflow="auto" sx={{
                                        '&::-webkit-scrollbar': { width: 3 },
                                        '&::-webkit-scrollbar-thumb': { bgcolor: 'rgba(255,255,255,0.08)', borderRadius: 2 },
                                    }}>
                                        <List dense disablePadding>
                                            {onlineUsers.map((username, index) => (
                                                <ListItem
                                                    key={index}
                                                    sx={{ px: 0.5, py: 0.8, borderRadius: '8px', '&:hover': { bgcolor: 'rgba(255,255,255,0.03)' } }}
                                                    secondaryAction={
                                                        username !== user.nickname && (
                                                            <IconButton
                                                                edge="end" size="small"
                                                                onClick={() => setWhisperTarget(username)}
                                                                title={t('chatpage.whisper_btn')}
                                                                sx={{ color: 'var(--tn-text-3)', '&:hover': { color: '#c084fc', bgcolor: 'rgba(168,85,247,0.08)' } }}
                                                            >
                                                                <WhisperIcon sx={{ fontSize: '0.9rem' }} />
                                                            </IconButton>
                                                        )
                                                    }
                                                >
                                                    <Badge
                                                        color="success" variant="dot" overlap="circular"
                                                        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                                                        sx={{ '& .MuiBadge-badge': { bgcolor: '#34d399', width: 8, height: 8, boxShadow: '0 0 5px #34d399' } }}
                                                    >
                                                        <Avatar sx={{
                                                            width: 28, height: 28, mr: 1.2,
                                                            bgcolor: username === user.nickname ? 'rgba(242,194,48,0.15)' : 'rgba(255,255,255,0.06)',
                                                            color: username === user.nickname ? 'var(--tn-tape)' : 'var(--tn-text-3)',
                                                            fontSize: '0.72rem', fontWeight: 700, border: username === user.nickname ? '1px solid rgba(242,194,48,0.3)' : 'none',
                                                        }}>
                                                            {username[0]}
                                                        </Avatar>
                                                    </Badge>
                                                    <ListItemText
                                                        primary={username}
                                                        primaryTypographyProps={{
                                                            fontSize: '0.8rem',
                                                            fontWeight: username === user.nickname ? 700 : 400,
                                                            color: username === user.nickname ? 'var(--tn-tape)' : 'var(--tn-text-2)',
                                                            noWrap: true,
                                                        }}
                                                    />
                                                </ListItem>
                                            ))}
                                        </List>
                                    </Box>
                                </>
                            )}
                        </Box>

                    </Box>
                </Container>
            </Box>
        </>
    );
};

export default ChatPage;
