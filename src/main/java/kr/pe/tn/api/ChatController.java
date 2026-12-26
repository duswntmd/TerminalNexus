package kr.pe.tn.api;

import kr.pe.tn.domain.chat.dto.ChatHistoryResponseDTO;
import kr.pe.tn.domain.chat.dto.ChatMessage;
import kr.pe.tn.domain.chat.dto.ChatRoom;
import kr.pe.tn.domain.chat.service.ChatService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.handler.annotation.SendTo;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.ResponseBody;

import java.security.Principal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

/**
 * 채팅 WebSocket + REST 컨트롤러
 *
 * WebSocket 경로:
 * - /app/chat.sendMessage/{roomId} : 메시지 전송
 * - /app/chat.addUser/{roomId}     : 사용자 입장
 * - /app/chat.whisper              : 귓속말 전송
 *
 * REST 경로:
 * - GET /api/chat/history/{roomId} : 채팅 히스토리 조회 (최근 100건)
 * - GET /api/chat/users            : 온라인 사용자 목록
 * - GET /api/chat/rooms            : 채팅방 목록
 */
@Controller
@RequiredArgsConstructor
public class ChatController {

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(ChatController.class);
    private final ChatService chatService;
    private final SimpMessagingTemplate messagingTemplate;
    private final kr.pe.tn.domain.common.guard.WriteThrottle writeThrottle;

    /** 한 메시지 최대 글자 수 (넘으면 자름) */
    static final int MAX_CONTENT = 500;

    /** 빈 메시지는 null, 길면 잘라서 돌려준다 */
    static String cleanContent(String raw) {
        if (raw == null) return null;
        String s = raw.strip();
        if (s.isEmpty()) return null;
        return s.length() > MAX_CONTENT ? s.substring(0, MAX_CONTENT) : s;
    }

    /** 너무 빨리 보내면 본인에게만 안내하고 false */
    private boolean allowed(Principal principal) {
        try {
            String key = principal instanceof UsernamePasswordAuthenticationToken a && a.getDetails() != null ? a.getDetails().toString() : principal.getName();
            writeThrottle.check(key, kr.pe.tn.domain.common.guard.WriteThrottle.Kind.CHAT);
            return true;
        } catch (kr.pe.tn.domain.common.guard.WriteThrottle.TooManyWritesException e) {
            messagingTemplate.convertAndSendToUser(principal.getName(), "/queue/whisper", ChatMessage.builder()
                    .type(ChatMessage.MessageType.CHAT).sender("시스템").content(e.getMessage()).timestamp(LocalDateTime.now()).build());
            return false;
        }
    }

    /**
     * 메시지 전송 (WebSocket)
     * 클라이언트 → /app/chat.sendMessage/{roomId}
     * 서버 브로드캐스트 → /topic/{roomId}
     */
    @MessageMapping("/chat.sendMessage/{roomId}")
    @SendTo("/topic/{roomId}")
    public ChatMessage sendMessage(@DestinationVariable String roomId,
            @Payload ChatMessage chatMessage, Principal principal) {

        // 로그인한 연결만, 있는 방에만, 내용이 있을 때만 (돌려주는 값이 null 이면 아무것도 보내지 않음)
        if (principal == null || chatService.getRoom(roomId) == null) return null;
        String content = cleanContent(chatMessage.getContent());
        if (content == null || !allowed(principal)) return null;
        chatMessage.setContent(content);
        chatMessage.setType(ChatMessage.MessageType.CHAT); // 입장·퇴장 같은 시스템 메시지 흉내 방지

        boolean anonymous = "anonymous".equals(roomId)
                || chatMessage.getRoomType() == ChatMessage.RoomType.ANONYMOUS
                || chatMessage.isAnonymous();

        chatMessage.setTimestamp(LocalDateTime.now());
        chatMessage.setRoomId(roomId);
        chatMessage.setAnonymous(anonymous);
        if (anonymous) {
            chatMessage.setRoomType(ChatMessage.RoomType.ANONYMOUS);
        }

        // 발신자는 클라이언트 값 대신 인증된 WebSocket 사용자로 고정 (사칭 방지)
        if (principal instanceof UsernamePasswordAuthenticationToken auth && auth.getDetails() != null) {
            chatMessage.setSenderId(auth.getDetails().toString());
            chatMessage.setSender(anonymous ? "익명" : auth.getName());
        } else {
            chatMessage.setSender(anonymous ? "익명" : principal.getName());
            chatMessage.setSenderId(null);
        }

        log.debug("[{}] {} : {}", roomId, chatMessage.getSender(), chatMessage.getContent()); // 대화 내용은 운영 로그에 남기지 않음

        // CHAT 타입만 비동기로 DB 저장 (WebSocket 응답 지연 없음)
        chatService.saveMessageAsync(chatMessage);

        // 브로드캐스트에는 실제 ID(senderId)를 싣지 않음 (익명 보호)
        return ChatMessage.builder()
                .type(chatMessage.getType())
                .roomType(chatMessage.getRoomType())
                .roomId(roomId)
                .content(chatMessage.getContent())
                .sender(chatMessage.getSender())
                .timestamp(chatMessage.getTimestamp())
                .isAnonymous(anonymous)
                .build();
    }

    /**
     * 사용자 입장 (WebSocket)
     * 클라이언트 → /app/chat.addUser/{roomId}
     * 서버 브로드캐스트 → /topic/{roomId}
     */
    @MessageMapping("/chat.addUser/{roomId}")
    @SendTo("/topic/{roomId}")
    public ChatMessage addUser(@DestinationVariable String roomId,
            @Payload ChatMessage chatMessage,
            SimpMessageHeaderAccessor headerAccessor,
            Principal principal) {

        // 이름은 클라이언트 값 대신 인증된 사용자로 (비로그인 연결은 입장 처리 안 함)
        if (principal == null || chatService.getRoom(roomId) == null) return null;
        String username = principal.getName();
        String sessionId = headerAccessor.getSessionId();

        // 세션에 사용자 정보 저장
        headerAccessor.getSessionAttributes().put("username", username);
        headerAccessor.getSessionAttributes().put("roomId", roomId);

        // 채팅방에 사용자 추가
        chatService.addUser(roomId, username, sessionId);

        // 입장 메시지 생성 (저장 안 함)
        ChatMessage joinMessage = ChatMessage.createJoin(username, roomId);

        log.info("[{}] 사용자 입장: {}", roomId, username);

        return joinMessage;
    }

    /**
     * 귓속말 전송 (WebSocket) — DB 저장 안 함 (프라이버시)
     * 클라이언트 → /app/chat.whisper
     * 서버 → /user/{receiver}/queue/whisper
     */
    @MessageMapping("/chat.whisper")
    public void sendWhisper(@Payload ChatMessage chatMessage, Principal principal) {

        // 귓속말은 로그인된 WebSocket 연결에서만 허용, 발신자는 서버가 지정
        if (principal == null) {
            return;
        }
        chatMessage.setSender(principal.getName());
        chatMessage.setSenderId(null);
        String content = cleanContent(chatMessage.getContent());
        if (content == null || chatMessage.getReceiver() == null || !allowed(principal)) return;
        chatMessage.setContent(content);

        String receiver = chatMessage.getReceiver();

        // 수신자 오프라인 처리
        if (!chatService.isUserOnline(receiver)) {
            ChatMessage errorMessage = ChatMessage.builder()
                    .type(ChatMessage.MessageType.CHAT)
                    .content("❌ " + receiver + "님은 현재 오프라인입니다.")
                    .sender("시스템")
                    .timestamp(LocalDateTime.now())
                    .build();

            messagingTemplate.convertAndSendToUser(
                    chatMessage.getSender(),
                    "/queue/whisper",
                    errorMessage);
            return;
        }

        chatMessage.setTimestamp(LocalDateTime.now());

        // 수신자에게 귓속말 전송
        messagingTemplate.convertAndSendToUser(
                receiver,
                "/queue/whisper",
                chatMessage);

        // 발신자에게도 전송 (본인 확인용)
        messagingTemplate.convertAndSendToUser(
                chatMessage.getSender(),
                "/queue/whisper",
                chatMessage);

        log.info("[귓속말] {} -> {} : {}",
                chatMessage.getSender(), receiver, chatMessage.getContent());
    }

    // ──────────────────────────────────────────────
    // REST API
    // ──────────────────────────────────────────────

    /**
     * 채팅 히스토리 조회
     * GET /api/chat/history/{roomId}
     *
     * - 최근 100건, 시간 오름차순
     * - 익명 채팅: senderId 미포함, sender = "익명"
     * - isOwner: 서버에서 senderId 비교 후 boolean만 응답 (익명 보호)
     *
     * ⚠️ JWTFilter에서 principal을 String(username)으로 설정하므로
     *    @AuthenticationPrincipal UserDetails는 null이 됨 → Principal 사용
     */
    @GetMapping("/api/chat/history/{roomId}")
    @ResponseBody
    public List<ChatHistoryResponseDTO> getChatHistory(
            @PathVariable String roomId,
            Principal principal) {

        // JWTFilter에서 설정한 principal.getName() = username
        String requesterId = principal != null ? principal.getName() : null;
        log.debug("[히스토리 조회] roomId={}, requesterId={}", roomId, requesterId);
        return chatService.getChatHistory(roomId, requesterId);
    }

    /**
     * 채팅방 목록 조회
     * GET /api/chat/rooms
     */
    @GetMapping("/api/chat/rooms")
    @ResponseBody
    public List<ChatRoom> getRooms() {
        return chatService.getAllRooms();
    }

    /**
     * 온라인 사용자 목록 조회
     * GET /api/chat/users
     */
    @GetMapping("/api/chat/users")
    @ResponseBody
    public Set<String> getOnlineUsers() {
        return chatService.getOnlineUsers();
    }
}
