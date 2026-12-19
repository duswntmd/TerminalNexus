package kr.pe.tn.domain.checkers.engine;

import java.util.ArrayList;
import java.util.List;

/**
 * 체커 규칙 (화면 frontend/src/pages/play/checkers/engine.js 와 같은 규칙, RULES.md).
 * 판 64칸 idx = y * 8 + x. 0 빈칸 / 1 흑 말 / 2 흑 왕 / 3 백 말 / 4 백 왕.
 * 흑은 아래(y 5~7)에서 위로, 백은 위(y 0~2)에서 아래로. 흑 먼저.
 * 잡기 의무, 연속 잡기, 끝줄에 닿아 왕이 되면 그 자리에서 멈춤.
 */
public final class CheckersRules {

    public static final int N = 8;
    public static final int CELLS = 64;
    public static final int EMPTY = 0, B_MAN = 1, B_KING = 2, W_MAN = 3, W_KING = 4;
    public static final int BLACK = 1, WHITE = 2;
    /** 잡지 않고 말(왕 아닌 것)도 움직이지 않은 수가 양쪽 합쳐 이만큼이면 무승부 */
    public static final int DRAW_PLIES = 80;

    private static final int[][] ALL = {{1, 1}, {-1, 1}, {1, -1}, {-1, -1}};
    private static final int[][] BLACK_MAN = {{1, -1}, {-1, -1}};
    private static final int[][] WHITE_MAN = {{1, 1}, {-1, 1}};

    private CheckersRules() {
    }

    /** 수: 출발 칸, 내려앉는 칸들, 잡힌 칸들 */
    public record Move(int from, List<Integer> path, List<Integer> captured) {
        public int to() { return path.get(path.size() - 1); }
    }

    public static int colorOf(int p) {
        return p == B_MAN || p == B_KING ? BLACK : p == W_MAN || p == W_KING ? WHITE : 0;
    }

    public static boolean isKing(int p) {
        return p == B_KING || p == W_KING;
    }

    private static boolean isDark(int i) {
        return ((i % N) + (i / N)) % 2 == 1;
    }

    private static boolean crownRow(int p, int i) {
        return (p == B_MAN && i / N == 0) || (p == W_MAN && i / N == N - 1);
    }

    private static int crowned(int p) {
        return p == B_MAN ? B_KING : p == W_MAN ? W_KING : p;
    }

    private static int[][] dirsOf(int p) {
        if (isKing(p)) return ALL;
        return p == B_MAN ? BLACK_MAN : WHITE_MAN;
    }

    private static int step(int i, int dx, int dy, int k) {
        int x = i % N + dx * k;
        int y = i / N + dy * k;
        return x >= 0 && y >= 0 && x < N && y < N ? y * N + x : -1;
    }

    public static int[] initialBoard() {
        int[] b = new int[CELLS];
        for (int i = 0; i < CELLS; i++) {
            if (!isDark(i)) continue;
            if (i / N <= 2) b[i] = W_MAN;
            else if (i / N >= 5) b[i] = B_MAN;
        }
        return b;
    }

    private static void jumpsFrom(int[] board, int from, int piece, List<Move> out) {
        walk(board, from, piece, from, new ArrayList<>(), new ArrayList<>(), out);
    }

    private static void walk(int[] board, int from, int piece, int at, List<Integer> path, List<Integer> captured, List<Move> out) {
        int me = colorOf(piece);
        boolean extended = false;
        for (int[] d : dirsOf(piece)) {
            int mid = step(at, d[0], d[1], 1);
            int to = step(at, d[0], d[1], 2);
            if (mid < 0 || to < 0) continue;
            int midColor = colorOf(board[mid]);
            if (midColor == 0 || midColor == me || captured.contains(mid)) continue;
            if (board[to] != EMPTY && to != from) continue;
            extended = true;
            List<Integer> np = new ArrayList<>(path);
            np.add(to);
            List<Integer> nc = new ArrayList<>(captured);
            nc.add(mid);
            if (crownRow(piece, to)) out.add(new Move(from, List.copyOf(np), List.copyOf(nc)));
            else walk(board, from, piece, to, np, nc, out);
        }
        if (!extended && !path.isEmpty()) out.add(new Move(from, List.copyOf(path), List.copyOf(captured)));
    }

    /** color 가 둘 수 있는 모든 수. 잡을 수 있으면 잡는 수만 */
    public static List<Move> legalMoves(int[] board, int color) {
        List<Move> jumps = new ArrayList<>();
        for (int i = 0; i < CELLS; i++) {
            if (colorOf(board[i]) == color) jumpsFrom(board, i, board[i], jumps);
        }
        if (!jumps.isEmpty()) return jumps;
        List<Move> out = new ArrayList<>();
        for (int i = 0; i < CELLS; i++) {
            int p = board[i];
            if (colorOf(p) != color) continue;
            for (int[] d : dirsOf(p)) {
                int to = step(i, d[0], d[1], 1);
                if (to >= 0 && board[to] == EMPTY) out.add(new Move(i, List.of(to), List.of()));
            }
        }
        return out;
    }

    /** 화면이 보낸 수(출발 칸 + 경로)를 규칙상 수로 찾는다. 없으면 null */
    public static Move find(int[] board, int color, Integer from, List<Integer> path) {
        if (from == null || path == null || path.isEmpty()) return null;
        for (Move m : legalMoves(board, color)) {
            if (m.from() == from && m.path().equals(path)) return m;
        }
        return null;
    }

    /** 판에 수를 둔다 (board 를 바꿈) */
    public static void apply(int[] board, Move m) {
        int p = board[m.from()];
        board[m.from()] = EMPTY;
        for (int c : m.captured()) board[c] = EMPTY;
        board[m.to()] = crownRow(p, m.to()) ? crowned(p) : p;
    }

    public static int count(int[] board, int color) {
        int n = 0;
        for (int p : board) if (colorOf(p) == color) n++;
        return n;
    }
}
