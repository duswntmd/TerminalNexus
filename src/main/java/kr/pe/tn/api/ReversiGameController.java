package kr.pe.tn.api;

import kr.pe.tn.domain.reversi.dto.ReversiDTO;
import kr.pe.tn.domain.reversi.entity.ReversiRoom;
import kr.pe.tn.domain.reversi.service.ReversiRoomService;
import kr.pe.tn.domain.user.entity.UserEntity;
import kr.pe.tn.domain.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

/**
 * 실시간 온라인 리버시 (REST: 로비/입장, STOMP: 대국 진행). 오목(OmokGameController)과 같은 방식.
 *
 * 대국자 확인은 로그인 정보로만 한다.
 * - REST: principal = username → 닉네임 조회
 * - STOMP: principal = 닉네임 (WebSocketConfig 의 CONNECT 인증)
 * 착수는 서버 규칙(ReversiRules)으로 검증하고, 끼울 수 없는 자리면 거부한다.
 */
@RestController
@RequiredArgsConstructor
public class ReversiGameController {

    private final ReversiRoomService roomService;
    private final SimpMessagingTemplate messagingTemplate;
    private final UserRepository userRepository;

    private String nicknameOf(Principal principal) {
        return userRepository.findByUsernameAndIsLock(principal.getName(), false)
                .map(UserEntity::getNickname)
                .orElseThrow(() -> new IllegalStateException("user_not_found"));
    }

    @GetMapping("/api/reversi/rooms")
    public List<ReversiDTO.RoomSummary> getRooms() {
        return roomService.getAllRooms();
    }

    @GetMapping("/api/reversi/room/{roomId}")
    public ReversiDTO.RoomState getRoom(@PathVariable("roomId") String roomId) {
        return roomService.getRoom(roomId).toState();
    }

    @PostMapping("/api/reversi/room")
    public ReversiDTO.RoomState createRoom(@RequestBody ReversiDTO.CreateRoomRequest req, Principal principal) {
        return roomService.createRoom(nicknameOf(principal), req).toState();
    }

    /** 입장: 빈 자리가 있으면 대국자로 착석, 없으면 관전 */
    @PostMapping("/api/reversi/room/{roomId}/join")
    public ReversiDTO.RoomState joinRoom(@PathVariable("roomId") String roomId, Principal principal) {
        ReversiRoom room = roomService.getRoom(roomId);
        room.join(nicknameOf(principal));
        roomService.broadcast(room);
        return room.toState();
    }

    /** 방 삭제 (방장 전용) */
    @DeleteMapping("/api/reversi/room/{roomId}")
    public ResponseEntity<Void> deleteRoom(@PathVariable("roomId") String roomId, Principal principal) {
        ReversiRoom room = roomService.getRoom(roomId);
        if (!room.getHost().equals(nicknameOf(principal))) {
            return ResponseEntity.status(403).build();
        }
        roomService.removeRoom(roomId);
        roomService.closed(roomId, "host_closed");
        return ResponseEntity.ok().build();
    }

    @ExceptionHandler(NoSuchElementException.class)
    public ResponseEntity<Map<String, String>> notFound(NoSuchElementException e) {
        return ResponseEntity.status(404).body(Map.of("message", e.getMessage()));
    }

    /**
     * 대국 진행: /app/reversi/room/{roomId}/action
     * 처리 후 방 전체 상태를 /topic/reversi/room/{roomId} 로 방송, 오류 코드는 보낸 사람에게만 전달
     */
    @MessageMapping("/reversi/room/{roomId}/action")
    public void action(@DestinationVariable("roomId") String roomId,
                       @Payload ReversiDTO.Action action,
                       Principal principal) {
        if (principal == null || action.getType() == null) return;
        String nick = principal.getName();
        try {
            ReversiRoom room = roomService.getRoom(roomId);
            switch (action.getType()) {
                case START -> room.start(nick);
                case MOVE -> room.move(nick, action.getCell());
                case RESIGN -> room.resign(nick);
                case UNDO_REQUEST -> room.requestUndo(nick);
                case UNDO_ACCEPT -> room.answerUndo(nick, true);
                case UNDO_DECLINE -> room.answerUndo(nick, false);
                case REMATCH -> room.rematch(nick);
                case LEAVE -> {
                    if (room.leave(nick)) {
                        roomService.removeRoom(roomId);
                        roomService.closed(roomId, "host_left");
                        return;
                    }
                }
                case CHAT -> {
                    String text = action.getText() == null ? "" : action.getText().strip();
                    if (text.isEmpty()) return;
                    messagingTemplate.convertAndSend("/topic/reversi/room/" + roomId,
                            ReversiDTO.Event.builder().type(ReversiDTO.Event.Type.CHAT)
                                    .sender(nick).text(text.substring(0, Math.min(text.length(), 200))).build());
                    return;
                }
            }
            roomService.broadcast(room);
        } catch (RuntimeException e) {
            messagingTemplate.convertAndSendToUser(nick, "/queue/reversi",
                    ReversiDTO.Event.builder().type(ReversiDTO.Event.Type.ERROR).text(e.getMessage()).build());
        }
    }
}
