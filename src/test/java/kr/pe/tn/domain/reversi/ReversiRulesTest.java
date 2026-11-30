package kr.pe.tn.domain.reversi;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import kr.pe.tn.domain.reversi.engine.ReversiRules;
import kr.pe.tn.domain.reversi.entity.ReversiRoom;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

import static kr.pe.tn.domain.reversi.engine.ReversiRules.BLACK;
import static kr.pe.tn.domain.reversi.engine.ReversiRules.CELLS;
import static kr.pe.tn.domain.reversi.engine.ReversiRules.EMPTY;
import static kr.pe.tn.domain.reversi.engine.ReversiRules.PASS;
import static kr.pe.tn.domain.reversi.engine.ReversiRules.WHITE;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 서버 리버시 규칙·방 검증 (스프링 없이 실행). 규칙 문서: frontend/src/pages/play/reversi/RULES.md
 * 좌표 이름: a1 = 왼쪽 위(0), h8 = 오른쪽 아래(63)
 */
class ReversiRulesTest {

    private static int at(String s) {
        return (s.charAt(0) - 'a') + (s.charAt(1) - '1') * 8;
    }

    private static ReversiRoom playingRoom() {
        ReversiRoom room = new ReversiRoom("t", "A", "BLACK", 30);
        room.join("B");
        room.start("A");
        return room;
    }

    private static List<Integer> legal(int[] board, int color) {
        List<Integer> out = new ArrayList<>();
        for (int i = 0; i < CELLS; i++) if (board[i] == EMPTY && !ReversiRules.flips(board, i, color).isEmpty()) out.add(i);
        return out;
    }

    @Test
    void openingMoves() {
        int[] b = ReversiRules.initialBoard();
        assertEquals(List.of(at("d3"), at("c4"), at("f5"), at("e6")), legal(b, BLACK));
        assertEquals(List.of(at("d4")), ReversiRules.flips(b, at("d3"), BLACK));
        assertTrue(ReversiRules.flips(b, at("a1"), BLACK).isEmpty());
    }

    @Test
    void roomRejectsBadMoves() {
        ReversiRoom room = playingRoom();
        assertEquals("not_your_turn", assertThrows(IllegalStateException.class, () -> room.move("B", at("d3"))).getMessage());
        assertEquals("illegal_move", assertThrows(IllegalArgumentException.class, () -> room.move("A", at("a1"))).getMessage());
        assertEquals("illegal_move", assertThrows(IllegalArgumentException.class, () -> room.move("A", PASS)).getMessage());
        assertEquals("illegal_move", assertThrows(IllegalArgumentException.class, () -> room.move("A", 99)).getMessage());
        assertEquals("not_player", assertThrows(IllegalStateException.class, () -> room.move("C", at("d3"))).getMessage());
        room.move("A", at("d3"));
        assertEquals(4, ReversiRules.count(room.getBoard(), BLACK));
        assertEquals("WHITE", room.toState().getTurn());
    }

    @Test
    void undoRestoresPosition() {
        ReversiRoom room = playingRoom();
        room.move("A", at("d3"));
        room.move("B", at("c3"));
        int[] before = room.getBoard().clone();
        room.move("A", at("c4"));
        room.requestUndo("B");
        room.answerUndo("A", true);
        // 백이 요청 → 백의 c3 직전으로, 백 차례
        assertEquals(List.of(at("d3")), room.getMoves());
        assertEquals("WHITE", room.toState().getTurn());
        room.move("B", at("c3"));
        room.requestUndo("A");
        room.answerUndo("B", false);
        assertEquals(2, room.getMoves().size());
        assertTrue(java.util.Arrays.equals(before, room.getBoard()));
    }

    /** 프론트 엔진이 무작위로 둔 대국을 방 로직으로 따라 두며, 둘 수 있는 자리·패스·결과가 같은지 */
    @Test
    void replaysFrontendGames() throws IOException {
        JsonNode games;
        try (InputStream in = getClass().getResourceAsStream("/reversi/games.json")) {
            games = new ObjectMapper().readTree(in);
        }
        assertEquals(60, games.size());
        int passes = 0;
        int g = 0;
        for (JsonNode game : games) {
            String label = "판 " + g++;
            ReversiRoom room = playingRoom();
            JsonNode moves = game.get("moves");
            int real = 0;
            for (int k = 0; k < moves.size(); k++) {
                int m = moves.get(k).asInt();
                if (m == PASS) { passes++; continue; } // 패스는 방이 스스로 넣었는지 아래에서 확인
                int color = ReversiRules.moverAt(k);
                List<Integer> want = new ArrayList<>();
                game.get("legal").get(real).forEach(x -> want.add(x.asInt()));
                assertEquals(want, legal(room.getBoard(), color), label + " " + k + "수 둘 수 있는 자리");
                assertEquals(color == BLACK ? "BLACK" : "WHITE", room.toState().getTurn(), label + " " + k + "수 차례");
                room.move(color == BLACK ? "A" : "B", m);
                real++;
            }
            List<Integer> want = new ArrayList<>();
            moves.forEach(x -> want.add(x.asInt()));
            assertEquals(want, room.getMoves(), label + " 수순(패스 포함)");
            assertEquals(ReversiRoom.Status.FINISHED, room.getStatus(), label);
            assertEquals("count", room.getReason(), label);
            assertEquals(game.get("black").asInt(), ReversiRules.count(room.getBoard(), BLACK), label);
            assertEquals(game.get("white").asInt(), ReversiRules.count(room.getBoard(), WHITE), label);
            assertEquals(game.get("winner").isNull() ? null : game.get("winner").asText(), room.getWinner(), label);
            assertTrue(java.util.Arrays.equals(ReversiRules.replay(room.getMoves()), room.getBoard()), label + " 다시 두기");
        }
        assertTrue(passes > 0, "패스가 나온 판이 있어야 함");
    }
}
