package kr.pe.tn.domain.lyricquiz.room;

import kr.pe.tn.domain.lyricquiz.service.LyricQuizService;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.concurrent.ConcurrentHashMap;

/** 노래 가사 맞히기 여럿이 하기: 방 목록, 시간 처리, 방송 (/topic/lyrics/room/{id}) */
@Service
public class LyricRoomService {

    private static final long IDLE_TIMEOUT_MS = 30 * 60 * 1000L;
    private static final int MAX_ROOMS = 50;

    private final Map<String, LyricRoom> rooms = new ConcurrentHashMap<>();
    private final SimpMessagingTemplate messaging;
    private final LyricQuizService quizService;

    public LyricRoomService(SimpMessagingTemplate messaging, LyricQuizService quizService) {
        this.messaging = messaging;
        this.quizService = quizService;
    }

    public List<LyricRoom.Summary> list() {
        return rooms.values().stream()
                .sorted(Comparator.comparingLong(LyricRoom::getLastActivity).reversed())
                .map(LyricRoom::toSummary).toList();
    }

    public LyricRoom get(String roomId) {
        LyricRoom room = rooms.get(roomId);
        if (room == null) throw new NoSuchElementException("room_not_found");
        return room;
    }

    public LyricRoom create(String hostNick, String title, Integer count, String type) {
        // 한 사람이 대기방을 여러 개 만들지 않도록
        rooms.values().removeIf(r -> r.getHost().equals(hostNick) && r.getStatus() != LyricRoom.Status.PLAYING);
        if (rooms.size() >= MAX_ROOMS) throw new IllegalStateException("too_many_rooms");
        String t = title == null ? "" : title.strip();
        t = t.isEmpty() ? hostNick + "의 방" : t.substring(0, Math.min(t.length(), 40));
        int n = count == null ? 10 : Math.max(5, Math.min(count, LyricQuizService.MAX_ROUNDS));
        LyricRoom room = new LyricRoom(t, hostNick, n, type);
        rooms.put(room.getRoomId(), room);
        return room;
    }

    public void start(LyricRoom room, String nick) {
        LyricQuizService.Type type = LyricQuizService.Type.of(room.getType());
        room.start(nick, n -> quizService.draw(n, type));
    }

    /** 나가기: 방이 비면 지운다 */
    public void leave(LyricRoom room, String nick) {
        if (room.leave(nick)) {
            rooms.remove(room.getRoomId());
        } else {
            broadcast(room);
        }
    }

    public void broadcast(LyricRoom room) {
        messaging.convertAndSend("/topic/lyrics/room/" + room.getRoomId(), Map.of("type", "STATE", "state", room.toState()));
    }

    public void chat(LyricRoom room, String nick, String text) {
        messaging.convertAndSend("/topic/lyrics/room/" + room.getRoomId(), Map.of("type", "CHAT", "sender", nick, "text", text));
    }

    public void error(String nick, String code) {
        messaging.convertAndSendToUser(nick, "/queue/lyrics", Map.of("type", "ERROR", "text", code));
    }

    @Scheduled(fixedDelay = 250L)
    public void tick() {
        long now = System.currentTimeMillis();
        for (LyricRoom room : rooms.values()) {
            if (room.tick(now)) broadcast(room);
        }
    }

    @Scheduled(fixedDelay = 5 * 60 * 1000L)
    public void cleanup() {
        long now = System.currentTimeMillis();
        rooms.values().removeIf(r -> r.isEmpty() || now - r.getLastActivity() > IDLE_TIMEOUT_MS);
    }
}
