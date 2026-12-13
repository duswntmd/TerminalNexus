package kr.pe.tn.api;

import kr.pe.tn.domain.lyricquiz.room.LyricRoom;
import kr.pe.tn.domain.lyricquiz.room.LyricRoomService;
import kr.pe.tn.domain.user.entity.UserEntity;
import kr.pe.tn.domain.user.repository.UserRepository;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

/**
 * 노래 가사 맞히기 여럿이 하기 (로그인 필요).
 * REST: 방 목록·만들기·들어가기 / STOMP: /app/lyrics/room/{id}/action 으로 START, ANSWER, LEAVE, CHAT
 * 오류: 방 없음 404, 그 밖의 잘못된 요청 400 (CustomControllerAdvice)
 * REST의 principal은 username(닉네임으로 바꿔 씀), STOMP의 principal은 닉네임 (WebSocketConfig).
 */
@RestController
public class LyricRoomController {

    private final LyricRoomService rooms;
    private final UserRepository userRepository;

    public LyricRoomController(LyricRoomService rooms, UserRepository userRepository) {
        this.rooms = rooms;
        this.userRepository = userRepository;
    }

    private String nicknameOf(Principal principal) {
        return userRepository.findByUsernameAndIsLock(principal.getName(), false)
                .map(UserEntity::getNickname)
                .orElseThrow(() -> new IllegalStateException("user_not_found"));
    }

    public record CreateRequest(String title, Integer count, String type) {
    }

    public record Action(String type, String choice, String text) {
    }

    @GetMapping("/api/lyric-quiz/rooms")
    public List<LyricRoom.Summary> list() {
        return rooms.list();
    }

    @GetMapping("/api/lyric-quiz/room/{roomId}")
    public LyricRoom.State get(@PathVariable String roomId) {
        return rooms.get(roomId).toState();
    }

    @PostMapping("/api/lyric-quiz/room")
    public LyricRoom.State create(@RequestBody(required = false) CreateRequest req, Principal principal) {
        CreateRequest r = req == null ? new CreateRequest(null, null, null) : req;
        return rooms.create(nicknameOf(principal), r.title(), r.count(), r.type()).toState();
    }

    @PostMapping("/api/lyric-quiz/room/{roomId}/join")
    public LyricRoom.State join(@PathVariable String roomId, Principal principal) {
        LyricRoom room = rooms.get(roomId);
        room.join(nicknameOf(principal));
        rooms.broadcast(room);
        return room.toState();
    }

    @MessageMapping("/lyrics/room/{roomId}/action")
    public void action(@DestinationVariable("roomId") String roomId, @Payload Action action, Principal principal) {
        if (principal == null || action == null || action.type() == null) return;
        String nick = principal.getName();
        try {
            LyricRoom room = rooms.get(roomId);
            switch (action.type()) {
                case "START" -> rooms.start(room, nick);
                case "ANSWER" -> room.answer(nick, action.choice());
                case "LEAVE" -> { rooms.leave(room, nick); return; }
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
