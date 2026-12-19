package kr.pe.tn.api;

import kr.pe.tn.domain.checkers.room.CheckersRoom;
import kr.pe.tn.domain.checkers.room.CheckersRoomService;
import kr.pe.tn.domain.user.entity.UserEntity;
import kr.pe.tn.domain.user.repository.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

/**
 * 실시간 온라인 체커 (로그인 필요). 리버시 온라인(ReversiGameController)과 같은 방식.
 * REST: 방 목록·만들기·들어가기·지우기 / STOMP: /app/checkers/room/{id}/action 으로 START, MOVE, RESIGN, REMATCH, CHAT, LEAVE
 * 수는 서버 규칙(CheckersRules)으로 검사하고, 규칙에 없는 수는 거부한다.
 * 오류: 방 없음 404, 그 밖의 잘못된 요청 400 (CustomControllerAdvice)
 */
@RestController
public class CheckersGameController {

    private final CheckersRoomService rooms;
    private final UserRepository userRepository;

    public CheckersGameController(CheckersRoomService rooms, UserRepository userRepository) {
        this.rooms = rooms;
        this.userRepository = userRepository;
    }

    private String nicknameOf(Principal principal) {
        return userRepository.findByUsernameAndIsLock(principal.getName(), false)
                .map(UserEntity::getNickname)
                .orElseThrow(() -> new IllegalStateException("user_not_found"));
    }

    public record CreateRequest(String title, String side, Integer turnSeconds) {
    }

    public record Action(String type, Integer from, List<Integer> path, String text) {
    }

    @GetMapping("/api/checkers/rooms")
    public List<CheckersRoom.Summary> list() {
        return rooms.list();
    }

    @GetMapping("/api/checkers/room/{roomId}")
    public CheckersRoom.State get(@PathVariable String roomId) {
        return rooms.get(roomId).toState();
    }

    @PostMapping("/api/checkers/room")
    public CheckersRoom.State create(@RequestBody(required = false) CreateRequest req, Principal principal) {
        CreateRequest r = req == null ? new CreateRequest(null, null, null) : req;
        return rooms.create(nicknameOf(principal), r.title(), r.side(), r.turnSeconds()).toState();
    }

    /** 입장: 빈 자리가 있으면 대국자로, 없으면 관전 */
    @PostMapping("/api/checkers/room/{roomId}/join")
    public CheckersRoom.State join(@PathVariable String roomId, Principal principal) {
        CheckersRoom room = rooms.get(roomId);
        room.join(nicknameOf(principal));
        rooms.broadcast(room);
        return room.toState();
    }

    /** 방 지우기 (방장만) */
    @DeleteMapping("/api/checkers/room/{roomId}")
    public ResponseEntity<Void> delete(@PathVariable String roomId, Principal principal) {
        CheckersRoom room = rooms.get(roomId);
        if (!room.getHost().equals(nicknameOf(principal))) return ResponseEntity.status(403).build();
        rooms.remove(roomId);
        rooms.closed(roomId, "host_closed");
        return ResponseEntity.ok().build();
    }

    @MessageMapping("/checkers/room/{roomId}/action")
    public void action(@DestinationVariable("roomId") String roomId, @Payload Action action, Principal principal) {
        if (principal == null || action == null || action.type() == null) return;
        String nick = principal.getName();
        try {
            CheckersRoom room = rooms.get(roomId);
            switch (action.type()) {
                case "START" -> room.start(nick);
                case "MOVE" -> room.move(nick, action.from(), action.path());
                case "RESIGN" -> room.resign(nick);
                case "REMATCH" -> room.rematch(nick);
                case "LEAVE" -> {
                    if (room.leave(nick)) {
                        rooms.remove(roomId);
                        rooms.closed(roomId, "host_left");
                        return;
                    }
                }
                case "CHAT" -> {
                    String t = action.text() == null ? "" : action.text().strip();
                    if (!t.isEmpty()) rooms.chat(room, nick, t.substring(0, Math.min(t.length(), 200)));
                    return;
                }
                default -> { return; }
            }
            rooms.broadcast(room);
        } catch (RuntimeException e) {
            rooms.error(nick, e.getMessage() == null ? "error" : e.getMessage());
        }
    }
}
