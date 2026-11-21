package kr.pe.tn.domain.reversi.entity;

import kr.pe.tn.domain.reversi.dto.ReversiDTO;
import kr.pe.tn.domain.reversi.engine.ReversiRules;
import lombok.Getter;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static kr.pe.tn.domain.reversi.engine.ReversiRules.BLACK;
import static kr.pe.tn.domain.reversi.engine.ReversiRules.PASS;
import static kr.pe.tn.domain.reversi.engine.ReversiRules.WHITE;

/**
 * 실시간 리버시 대국 방 (메모리 보관, 판 상태의 기준은 서버). 오목 방(OmokRoom)과 같은 구조.
 * 상태를 바꾸는 메서드는 모두 synchronized. 예외 메시지는 화면에서 번역하는 오류 코드다.
 * 둘 곳이 없는 쪽은 서버가 자동으로 패스(-1)를 넣는다.
 */
@Getter
public class ReversiRoom {

    public enum Status { WAITING, PLAYING, FINISHED }

    private final String roomId = UUID.randomUUID().toString().substring(0, 8);
    private final String title;
    private final String host;
    private final int turnSeconds;
    private String black;
    private String white;

    private Status status = Status.WAITING;
    private int[] board = ReversiRules.initialBoard();
    private final List<Integer> moves = new ArrayList<>();
    private int turn = BLACK;
    private String winner;
    private String reason;
    private Integer undoRequest;
    private boolean rematchBlack;
    private boolean rematchWhite;
    private int gameNo;
    private long turnEndsAt;
    private volatile long lastActivity = System.currentTimeMillis();

    public ReversiRoom(String title, String host, String side, Integer turnSeconds) {
        this.title = title;
        this.host = host;
        int sec = turnSeconds == null ? 30 : turnSeconds;
        this.turnSeconds = sec == 15 || sec == 60 ? sec : 30;
        boolean asWhite = "WHITE".equals(side) || ("RANDOM".equals(side) && ThreadLocalRandom.current().nextBoolean());
        if (asWhite) white = host;
        else black = host;
    }

    private static String colorName(int color) {
        return color == BLACK ? "BLACK" : "WHITE";
    }

    public Integer sideOf(String nick) {
        if (nick == null) return null;
        if (nick.equals(black)) return BLACK;
        if (nick.equals(white)) return WHITE;
        return null;
    }

    public int playerCount() {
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
        board = ReversiRules.initialBoard();
        moves.clear();
        turn = BLACK;
        winner = null;
        reason = null;
        undoRequest = null;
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

    /** 착수: 끼울 수 없는 자리면 거부. 다음 사람이 둘 곳이 없으면 패스, 둘 다 없으면 끝 */
    public synchronized void move(String nick, Integer cell) {
        requireTurn(nick);
        if (cell == null || !ReversiRules.apply(board, cell, turn)) throw new IllegalArgumentException("illegal_move");
        int mover = turn;
        moves.add(cell);
        undoRequest = null;
        touch();
        int next = 3 - mover;
        if (ReversiRules.hasMove(board, next)) {
            turn = next;
        } else if (ReversiRules.hasMove(board, mover)) {
            moves.add(PASS);
            turn = mover;
        } else {
            int b = ReversiRules.count(board, BLACK);
            int w = ReversiRules.count(board, WHITE);
            turn = next;
            finish(b == w ? null : colorName(b > w ? BLACK : WHITE), "count");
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

    /** side 가 둔 (패스가 아닌) 마지막 수의 위치, 없으면 -1 */
    private int lastRealMoveOf(int side) {
        for (int k = moves.size() - 1; k >= 0; k--) {
            if (moves.get(k) != PASS && ReversiRules.moverAt(k) == side) return k;
        }
        return -1;
    }

    public synchronized void requestUndo(String nick) {
        Integer side = sideOf(nick);
        if (side == null || status != Status.PLAYING) throw new IllegalStateException("not_playing");
        if (undoRequest != null) throw new IllegalStateException("undo_pending");
        if (lastRealMoveOf(side) < 0) throw new IllegalStateException("nothing_to_undo");
        undoRequest = side;
        touch();
    }

    /** 무르기 응답: 수락하면 요청한 쪽의 마지막 수 직전으로 되돌리고 그쪽 차례가 된다 */
    public synchronized void answerUndo(String nick, boolean accept) {
        Integer side = sideOf(nick);
        if (side == null || status != Status.PLAYING) throw new IllegalStateException("not_playing");
        if (undoRequest == null || undoRequest == side.intValue()) throw new IllegalStateException("no_undo_request");
        int requester = undoRequest;
        undoRequest = null;
        touch();
        if (!accept) return;
        int k = lastRealMoveOf(requester);
        if (k < 0) return;
        while (moves.size() > k) moves.remove(moves.size() - 1);
        board = ReversiRules.replay(moves);
        turn = requester;
        resetClock();
    }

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

    private void requireTurn(String nick) {
        if (status != Status.PLAYING) throw new IllegalStateException("not_playing");
        Integer side = sideOf(nick);
        if (side == null) throw new IllegalStateException("not_player");
        if (side != turn) throw new IllegalStateException("not_your_turn");
    }

    private void finish(String winner, String reason) {
        this.status = Status.FINISHED;
        this.winner = winner;
        this.reason = reason;
        this.undoRequest = null;
        touch();
    }

    public synchronized ReversiDTO.RoomState toState() {
        List<String> votes = new ArrayList<>();
        if (rematchBlack) votes.add("BLACK");
        if (rematchWhite) votes.add("WHITE");
        return ReversiDTO.RoomState.builder()
                .roomId(roomId).title(title).host(host).black(black).white(white)
                .status(status.name()).turnSeconds(turnSeconds).gameNo(gameNo)
                .moves(new ArrayList<>(moves))
                .turn(colorName(turn))
                .winner(winner).reason(reason)
                .undoRequest(undoRequest != null ? colorName(undoRequest) : null)
                .rematch(votes)
                .turnEndsAt(status == Status.PLAYING ? turnEndsAt : null)
                .serverTime(System.currentTimeMillis())
                .build();
    }

    public synchronized ReversiDTO.RoomSummary toSummary() {
        return ReversiDTO.RoomSummary.builder()
                .roomId(roomId).title(title).host(host).black(black).white(white)
                .status(status.name()).turnSeconds(turnSeconds).playerCount(playerCount())
                .build();
    }
}
