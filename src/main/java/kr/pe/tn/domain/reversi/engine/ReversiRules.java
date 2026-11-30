package kr.pe.tn.domain.reversi.engine;

import java.util.ArrayList;
import java.util.List;

/**
 * 리버시 규칙 (서버 판정용). 화면 엔진 frontend/src/pages/play/reversi/engine.js 와 같은 규칙이다.
 * 규칙 문서: frontend/src/pages/play/reversi/RULES.md
 * 판: 64칸, idx = y * 8 + x, 0 빈칸 / 1 흑 / 2 백. 수순의 -1 은 패스.
 */
public final class ReversiRules {

    public static final int SIZE = 8;
    public static final int CELLS = 64;
    public static final int EMPTY = 0;
    public static final int BLACK = 1;
    public static final int WHITE = 2;
    public static final int PASS = -1;

    private static final int[][] DIRS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}, {1, 1}, {1, -1}, {-1, 1}, {-1, -1}};

    private ReversiRules() {
    }

    public static int[] initialBoard() {
        int[] b = new int[CELLS];
        b[27] = WHITE; // d4
        b[28] = BLACK; // e4
        b[35] = BLACK; // d5
        b[36] = WHITE; // e5
        return b;
    }

    /** color 가 idx 에 두면 뒤집히는 칸 (둘 수 없으면 빈 목록) */
    public static List<Integer> flips(int[] board, int idx, int color) {
        List<Integer> out = new ArrayList<>();
        if (idx < 0 || idx >= CELLS || board[idx] != EMPTY) return out;
        int op = 3 - color;
        int x0 = idx % SIZE;
        int y0 = idx / SIZE;
        for (int[] d : DIRS) {
            int x = x0 + d[0];
            int y = y0 + d[1];
            List<Integer> line = new ArrayList<>();
            while (x >= 0 && y >= 0 && x < SIZE && y < SIZE && board[y * SIZE + x] == op) {
                line.add(y * SIZE + x);
                x += d[0];
                y += d[1];
            }
            if (!line.isEmpty() && x >= 0 && y >= 0 && x < SIZE && y < SIZE && board[y * SIZE + x] == color) out.addAll(line);
        }
        return out;
    }

    public static boolean hasMove(int[] board, int color) {
        for (int i = 0; i < CELLS; i++) {
            if (board[i] == EMPTY && !flips(board, i, color).isEmpty()) return true;
        }
        return false;
    }

    public static int count(int[] board, int color) {
        int n = 0;
        for (int v : board) if (v == color) n++;
        return n;
    }

    /** 수를 놓고 뒤집는다 (판을 직접 바꿈). 둘 수 없으면 false */
    public static boolean apply(int[] board, int idx, int color) {
        List<Integer> f = flips(board, idx, color);
        if (f.isEmpty()) return false;
        board[idx] = color;
        for (int c : f) board[c] = color;
        return true;
    }

    /** 수순(패스 포함)을 처음부터 다시 놓은 판. 둘 수 없는 수가 있으면 예외 */
    public static int[] replay(List<Integer> moves) {
        int[] b = initialBoard();
        int turn = BLACK;
        for (int m : moves) {
            if (m != PASS && !apply(b, m, turn)) throw new IllegalArgumentException("bad_move");
            turn = 3 - turn;
        }
        return b;
    }

    /** 수순 k 번째(0부터)를 둔 쪽. 패스도 차례 하나를 쓴다 */
    public static int moverAt(int k) {
        return k % 2 == 0 ? BLACK : WHITE;
    }
}
