package kr.pe.tn.domain.checkers.room;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.concurrent.ConcurrentHashMap;

/** 실시간 체커 방 관리, 시간 초과 처리, 방송 (/topic/checkers/room/{id}) */
@Service
public class CheckersRoomService {

    private static final long IDLE_TIMEOUT_MS = 30 * 60 * 1000L;
    private static final int MAX_ROOMS = 50;

    private final Map<String, CheckersRoom> rooms = new ConcurrentHashMap<>();
    private final SimpMessagingTemplate messaging;

    public CheckersRoomService(SimpMessagingTemplate messaging) {
        this.messaging = messaging;
    }

    public List<CheckersRoom.Summary> list() {
        return rooms.values().stream()
                .sorted(Comparator.comparingLong(CheckersRoom::getLastActivity).reversed())
                .map(CheckersRoom::toSummary).toList();
    }

    public CheckersRoom get(String roomId) {
        CheckersRoom room = rooms.get(roomId);
        if (room == null) throw new NoSuchElementException("room_not_found");
        return room;
    }

    public CheckersRoom create(String hostNick, String title, String side, Integer turnSeconds) {
        // 한 사람이 대기방을 여러 개 만들지 않도록
        rooms.values().removeIf(r -> r.getHost().equals(hostNick) && r.getStatus() == CheckersRoom.Status.WAITING);
        if (rooms.size() >= MAX_ROOMS) throw new IllegalStateException("too_many_rooms");
        String t = title == null ? "" : title.strip();
        t = t.isEmpty() ? hostNick : t.substring(0, Math.min(t.length(), 40));
        CheckersRoom room = new CheckersRoom(t, hostNick, side, turnSeconds);
        rooms.put(room.getRoomId(), room);
        return room;
    }

    public void remove(String roomId) {
        rooms.remove(roomId);
    }

    private void send(String roomId, Map<String, Object> body) {
        messaging.convertAndSend("/topic/checkers/room/" + roomId, body);
    }

    public void broadcast(CheckersRoom room) {
        send(room.getRoomId(), Map.of("type", "STATE", "state", room.toState()));
    }

    public void closed(String roomId, String code) {
        send(roomId, Map.of("type", "CLOSED", "text", code));
    }

    public void chat(CheckersRoom room, String nick, String text) {
        Map<String, Object> m = new HashMap<>();
        m.put("type", "CHAT");
        m.put("sender", nick);
        m.put("text", text);
        send(room.getRoomId(), m);
    }

    public void error(String nick, String code) {
        messaging.convertAndSendToUser(nick, "/queue/checkers", Map.of("type", "ERROR", "text", code));
    }

    @Scheduled(fixedDelay = 1000L)
    public void expireTurns() {
        long now = System.currentTimeMillis();
        for (CheckersRoom room : rooms.values()) {
            if (room.expireTurn(now)) broadcast(room);
        }
    }

    @Scheduled(fixedDelay = 5 * 60 * 1000L)
    public void cleanup() {
        long now = System.currentTimeMillis();
        rooms.values().removeIf(r -> now - r.getLastActivity() > IDLE_TIMEOUT_MS);
    }
}
