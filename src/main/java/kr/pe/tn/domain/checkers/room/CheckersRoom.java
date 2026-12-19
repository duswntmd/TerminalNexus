package kr.pe.tn.domain.checkers.room;

import kr.pe.tn.domain.checkers.engine.CheckersRules;
import kr.pe.tn.domain.checkers.engine.CheckersRules.Move;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static kr.pe.tn.domain.checkers.engine.CheckersRules.BLACK;
import static kr.pe.tn.domain.checkers.engine.CheckersRules.WHITE;

/**
 * 실시간 체커 대국 방 (메모리 보관, 판의 기준은 서버). 리버시 방(ReversiRoom)과 같은 흐름.
 * 상태를 바꾸는 메서드는 모두 synchronized. 예외 메시지는 화면에서 번역하는 오류 코드.
 * 화면은 수순(moves)을 받아 engine.js 로 판을 다시 만든다.
 */
public class CheckersRoom {

    public enum Status { WAITING, PLAYING, FINISHED }

    private final String roomId = UUID.randomUUID().toString().substring(0, 8);
    private final String title;
    private final String host;
    private final int turnSeconds;
    private String black;
    private String white;

    private Status status = Status.WAITING;
    private int[] board = CheckersRules.initialBoard();
    private final List<Move> moves = new ArrayList<>();
    private int turn = BLACK;
    private int quiet;
    private String winner;
    private String reason;
    private boolean rematchBlack;
    private boolean rematchWhite;
    private int gameNo;
    private long turnEndsAt;
    private volatile long lastActivity = System.currentTimeMillis();

    public CheckersRoom(String title, String host, String side, Integer turnSeconds) {
        this.title = title;
        this.host = host;
        int sec = turnSeconds == null ? 30 : turnSeconds;
        this.turnSeconds = sec == 15 || sec == 60 ? sec : 30;
        boolean asWhite = "WHITE".equals(side) || ("RANDOM".equals(side) && ThreadLocalRandom.current().nextBoolean());
        if (asWhite) white = host;
        else black = host;
    }

    public String getRoomId() { return roomId; }
    public String getHost() { return host; }
    public synchronized Status getStatus() { return status; }
    public long getLastActivity() { return lastActivity; }

    private static String colorName(int c) {
        return c == BLACK ? "BLACK" : "WHITE";
    }

    public synchronized Integer sideOf(String nick) {
        if (nick == null) return null;
        if (nick.equals(black)) return BLACK;
        if (nick.equals(white)) return WHITE;
        return null;
    }

    private int playerCount() {
        return (black != null ? 1 : 0) + (white != null ? 1 : 0);
    }

    private void touch() {
        lastActivity = System.currentTimeMillis();
    }

    private void resetClock() {
        turnEndsAt = System.currentTimeMillis() + turnSeconds * 1000L;
    }

    public synchronized void join(String nick) {
        touch();
        if (sideOf(nick) != null || status != Status.WAITING) return;
        if (black == null) black = nick;
        else if (white == null) white = nick;
    }

    public synchronized void start(String nick) {
        if (!host.equals(nick)) throw new IllegalStateException("host_only");
        if (status != Status.WAITING) throw new IllegalStateException("not_waiting");
        if (playerCount() < 2) throw new IllegalStateException("need_opponent");
        begin();
    }

    private void clearGame() {
        board = CheckersRules.initialBoard();
        moves.clear();
        turn = BLACK;
        quiet = 0;
        winner = null;
        reason = null;
        rematchBlack = false;
        rematchWhite = false;
    }

    private void begin() {
        clearGame();
        gameNo++;
        status = Status.PLAYING;
        resetClock();
        touch();
    }

    /** 수 두기: 규칙에 없는 수면 거부. 상대가 둘 수 없으면 끝 */
    public synchronized void move(String nick, Integer from, List<Integer> path) {
        if (status != Status.PLAYING) throw new IllegalStateException("not_playing");
        Integer side = sideOf(nick);
        if (side == null) throw new IllegalStateException("not_player");
        if (side != turn) throw new IllegalStateException("not_your_turn");
        Move m = CheckersRules.find(board, turn, from, path);
        if (m == null) throw new IllegalArgumentException("illegal_move");
        int piece = board[m.from()];
        CheckersRules.apply(board, m);
        moves.add(m);
        quiet = !m.captured().isEmpty() || !CheckersRules.isKing(piece) ? 0 : quiet + 1;
        touch();
        int next = 3 - turn;
        if (CheckersRules.legalMoves(board, next).isEmpty()) {
            finish(colorName(turn), CheckersRules.count(board, next) > 0 ? "blocked" : "captured");
            turn = next;
            return;
        }
        turn = next;
        if (quiet >= CheckersRules.DRAW_PLIES) {
            finish(null, "quiet");
            return;
        }
        resetClock();
    }

    public synchronized boolean expireTurn(long now) {
        if (status != Status.PLAYING || now < turnEndsAt) return false;
        finish(colorName(3 - turn), "timeout");
        return true;
    }

    public synchronized void resign(String nick) {
        Integer side = sideOf(nick);
        if (side == null || status != Status.PLAYING) return;
        finish(colorName(3 - side), "resign");
    }

    /** 나가기. 방장이 나가면 true (방 닫기) */
    public synchronized boolean leave(String nick) {
        Integer side = sideOf(nick);
        if (side == null) return false;
        if (status == Status.PLAYING) finish(colorName(3 - side), "leave");
        if (host.equals(nick)) return true;
        if (side == BLACK) black = null;
        else white = null;
        if (status == Status.FINISHED) {
            status = Status.WAITING;
            clearGame();
        }
        touch();
        return false;
    }

    /** 둘 다 누르면 색을 바꿔 다시 둔다 */
    public synchronized void rematch(String nick) {
        Integer side = sideOf(nick);
        if (side == null) throw new IllegalStateException("not_player");
        if (status != Status.FINISHED) throw new IllegalStateException("not_finished");
        if (side == BLACK) rematchBlack = true;
        else rematchWhite = true;
        touch();
        if (rematchBlack && rematchWhite) {
            String tmp = black;
            black = white;
            white = tmp;
            begin();
        }
    }

    private void finish(String winner, String reason) {
        this.status = Status.FINISHED;
        this.winner = winner;
        this.reason = reason;
        touch();
    }

    // ---------- 화면에 보내는 모양 ----------

    public record MoveView(int from, List<Integer> path) {
    }

    public record State(String roomId, String title, String host, String black, String white, String status,
                        int turnSeconds, int gameNo, List<MoveView> moves, String turn, String winner, String reason,
                        List<String> rematch, Long turnEndsAt, long serverTime) {
    }

    public record Summary(String roomId, String title, String host, String black, String white, String status,
                          int turnSeconds, int playerCount) {
    }

    public synchronized State toState() {
        List<String> votes = new ArrayList<>();
        if (rematchBlack) votes.add("BLACK");
        if (rematchWhite) votes.add("WHITE");
        return new State(roomId, title, host, black, white, status.name(), turnSeconds, gameNo,
                moves.stream().map(m -> new MoveView(m.from(), m.path())).toList(),
                colorName(turn), winner, reason, votes,
                status == Status.PLAYING ? turnEndsAt : null, System.currentTimeMillis());
    }

    public synchronized Summary toSummary() {
        return new Summary(roomId, title, host, black, white, status.name(), turnSeconds, playerCount());
    }
}
