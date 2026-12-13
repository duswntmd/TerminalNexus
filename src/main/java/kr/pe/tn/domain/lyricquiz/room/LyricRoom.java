package kr.pe.tn.domain.lyricquiz.room;

import kr.pe.tn.domain.lyricquiz.service.LyricQuizService.Question;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.IntFunction;

/**
 * 노래 가사 맞히기 여럿이 하기 방 (메모리에만 둠).
 * 방장이 시작하면 모두에게 같은 문제를 같은 시각에 내고, 다 고르거나 시간이 끝나면 정답과 점수를 함께 공개한다.
 * 점수: 맞히면 100점 + 빨리 고를수록 최대 50점. 문제가 나가는 동안에는 다른 사람이 무엇을 골랐는지 보내지 않는다.
 * 모든 메서드는 synchronized (STOMP 스레드와 시간 처리 스레드가 함께 건드림).
 */
public class LyricRoom {

    public enum Status { WAITING, PLAYING, FINISHED }
    public enum Phase { QUESTION, REVEAL }

    public static final int MAX_PLAYERS = 8;
    public static final long LEAD_MS = 2000;     // 문제를 보내고 노래가 나오기까지 (영상 불러올 시간)
    public static final long ANSWER_MS = 20000;  // 노래가 나온 뒤 고를 수 있는 시간
    public static final long REVEAL_MS = 7000;   // 정답 공개 화면

    private static final class Player {
        int score;
        int correctCount;
        String pick;        // 이번 문제에서 고른 것 (null = 아직)
        long pickedAt;
        int gained;
    }

    private final String roomId = UUID.randomUUID().toString().substring(0, 8);
    private final String title;
    private final int count;
    private final String type;   // lyric | title
    private String host;
    private final Map<String, Player> players = new LinkedHashMap<>();
    private Status status = Status.WAITING;
    private Phase phase;
    private List<Question> questions = List.of();
    private int index = -1;
    private long playAt;       // 노래가 나오는 시각
    private long phaseEndsAt;
    private int gameNo;
    private long lastActivity = System.currentTimeMillis();

    public LyricRoom(String title, String host, int count) {
        this(title, host, count, "lyric");
    }

    public LyricRoom(String title, String host, int count, String type) {
        this.type = "title".equals(type) ? "title" : "lyric";
        this.title = title;
        this.host = host;
        this.count = count;
        players.put(host, new Player());
    }

    public String getRoomId() { return roomId; }
    public String getType() { return type; }
    public synchronized String getHost() { return host; }
    public synchronized Status getStatus() { return status; }
    public synchronized long getLastActivity() { return lastActivity; }
    public synchronized boolean isEmpty() { return players.isEmpty(); }

    public synchronized void join(String nick) {
        lastActivity = System.currentTimeMillis();
        if (players.containsKey(nick)) return;
        if (players.size() >= MAX_PLAYERS) throw new IllegalStateException("room_full");
        players.put(nick, new Player());
    }

    /** 나가기. 방장이 나가면 다음 사람이 방장이 된다. 아무도 없으면 true(방 지우기) */
    public synchronized boolean leave(String nick) {
        lastActivity = System.currentTimeMillis();
        players.remove(nick);
        if (players.isEmpty()) return true;
        if (nick.equals(host)) host = players.keySet().iterator().next();
        maybeRevealEarly(System.currentTimeMillis());
        return false;
    }

    /** 시작 / 다시 하기 (방장만). draw는 문제 뽑기 */
    public synchronized void start(String nick, IntFunction<List<Question>> draw) {
        if (!nick.equals(host)) throw new IllegalStateException("not_host");
        if (status == Status.PLAYING) throw new IllegalStateException("already_playing");
        List<Question> qs = draw.apply(count);
        if (qs.isEmpty()) throw new IllegalStateException("no_questions");
        questions = qs;
        for (Player p : players.values()) { p.score = 0; p.correctCount = 0; p.pick = null; p.gained = 0; }
        status = Status.PLAYING;
        gameNo++;
        index = -1;
        nextQuestion(System.currentTimeMillis());
    }

    private void nextQuestion(long now) {
        index++;
        phase = Phase.QUESTION;
        for (Player p : players.values()) { p.pick = null; p.gained = 0; }
        playAt = now + LEAD_MS;
        phaseEndsAt = playAt + ANSWER_MS;
        lastActivity = now;
    }

    public synchronized void answer(String nick, String choice) {
        Player p = players.get(nick);
        if (p == null) throw new IllegalStateException("not_in_room");
        if (status != Status.PLAYING || phase != Phase.QUESTION) throw new IllegalStateException("not_answering");
        if (p.pick != null) return; // 처음 고른 것만
        long now = System.currentTimeMillis();
        if (now < playAt) throw new IllegalStateException("too_early");
        String c = choice == null ? "" : choice.trim();
        if (!questions.get(index).round().choices().contains(c)) throw new IllegalArgumentException("bad_choice");
        p.pick = c;
        p.pickedAt = now;
        lastActivity = now;
        maybeRevealEarly(now);
    }

    /** 모두 골랐으면 바로 정답 공개 */
    private void maybeRevealEarly(long now) {
        if (status == Status.PLAYING && phase == Phase.QUESTION && !players.isEmpty()
                && players.values().stream().allMatch(p -> p.pick != null)) {
            reveal(now);
        }
    }

    private void reveal(long now) {
        String answer = questions.get(index).answer();
        for (Player p : players.values()) {
            if (p.pick != null && p.pick.equals(answer)) {
                long left = Math.max(0, phaseEndsAt - p.pickedAt);
                p.gained = 100 + (int) Math.round(50.0 * left / ANSWER_MS);
                p.score += p.gained;
                p.correctCount++;
            } else {
                p.gained = 0;
            }
        }
        phase = Phase.REVEAL;
        phaseEndsAt = now + REVEAL_MS;
    }

    /** 시간 처리 (1초 안쪽 주기로 불림). 상태가 바뀌면 true */
    public synchronized boolean tick(long now) {
        if (status != Status.PLAYING || now < phaseEndsAt) return false;
        if (phase == Phase.QUESTION) {
            reveal(now);
        } else if (index + 1 < questions.size()) {
            nextQuestion(now);
        } else {
            status = Status.FINISHED;
            phase = null;
        }
        return true;
    }

    // ---------- 화면에 보내는 모양 ----------

    public record PlayerView(String nick, int score, int correct, boolean answered, String pick, Integer gained) {
    }

    public record RoundView(int no, int total, String youtubeId, int startSec, int endSec, String before, String after,
                            List<String> choices, String answer, String title, String artist) {
    }

    public record State(String roomId, String title, String type, String host, int count, int maxPlayers, String status, String phase,
                        int gameNo, List<PlayerView> players, RoundView round, long playAt, long phaseEndsAt, long serverTime) {
    }

    public record Summary(String roomId, String title, String type, String host, int count, int players, int maxPlayers, String status) {
    }

    public synchronized Summary toSummary() {
        return new Summary(roomId, title, type, host, count, players.size(), MAX_PLAYERS, status.name());
    }

    public synchronized State toState() {
        boolean revealed = phase == Phase.REVEAL || status == Status.FINISHED;
        List<PlayerView> list = new ArrayList<>();
        players.forEach((nick, p) -> list.add(new PlayerView(nick, p.score, p.correctCount, p.pick != null,
                revealed ? p.pick : null, revealed ? p.gained : null)));
        list.sort((a, b) -> Integer.compare(b.score(), a.score()));
        RoundView rv = null;
        if (index >= 0 && index < questions.size()) {
            Question q = questions.get(index);
            var r = q.round();
            rv = new RoundView(index + 1, questions.size(), r.youtubeId(), r.startSec(), r.endSec(), r.before(), r.after(), r.choices(),
                    revealed ? q.answer() : null, revealed ? q.title() : null, revealed ? q.artist() : null);
        }
        return new State(roomId, title, type, host, count, MAX_PLAYERS, status.name(), phase == null ? null : phase.name(), gameNo,
                list, rv, playAt, phaseEndsAt, System.currentTimeMillis());
    }
}
