package kr.pe.tn.domain.checkers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import kr.pe.tn.domain.checkers.engine.CheckersRules;
import kr.pe.tn.domain.checkers.room.CheckersRoom;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * 온라인 체커: 서버 규칙이 화면 규칙(engine.js)과 같은지, 방 진행(차례·잘못된 수·끝·재대국·나가기).
 * games.json 은 frontend/scripts/checkers-fixture.mjs 로 만든 무작위 대국 40판(수마다 둘 수 있는 수 목록 포함).
 */
class CheckersRoomTest {

    private static List<Integer> path(JsonNode n) {
        List<Integer> p = new ArrayList<>();
        n.forEach(x -> p.add(x.asInt()));
        return p;
    }

    @Test
    void serverRulesMatchBrowserRules() throws Exception {
        JsonNode games;
        try (InputStream in = getClass().getResourceAsStream("/checkers/games.json")) {
            games = new ObjectMapper().readTree(in);
        }
        assertThat(games.size()).isEqualTo(40);
        int checked = 0;
        for (JsonNode g : games) {
            CheckersRoom room = new CheckersRoom("t", "흑", "BLACK", 60);
            room.join("백");
            room.start("흑");
            int[] board = CheckersRules.initialBoard();
            int color = CheckersRules.BLACK;
            for (JsonNode ply : g.get("plies")) {
                List<String> mine = new ArrayList<>();
                for (CheckersRules.Move m : CheckersRules.legalMoves(board, color)) {
                    mine.add(m.from() + ":" + String.join(",", m.path().stream().map(String::valueOf).toList()));
                }
                List<String> theirs = new ArrayList<>();
                ply.get("legal").forEach(x -> theirs.add(x.asText()));
                assertThat(mine).containsExactlyInAnyOrderElementsOf(theirs);
                JsonNode mv = ply.get("move");
                CheckersRules.Move m = CheckersRules.find(board, color, mv.get("from").asInt(), path(mv.get("path")));
                CheckersRules.apply(board, m);
                // 방도 같은 수를 받아들여야 함
                room.move(color == CheckersRules.BLACK ? "흑" : "백", mv.get("from").asInt(), path(mv.get("path")));
                color = 3 - color;
                checked++;
            }
            CheckersRoom.State st = room.toState();
            String end = g.get("status").asText();
            if ("FINISHED".equals(end)) {
                assertThat(st.status()).isEqualTo("FINISHED");
                assertThat(st.reason()).isEqualTo(g.get("reason").asText());
                String w = g.get("winner").isNull() ? null : (g.get("winner").asInt() == 1 ? "BLACK" : "WHITE");
                assertThat(st.winner()).isEqualTo(w);
            }
        }
        assertThat(checked).isGreaterThan(1000);
    }

    @Test
    void turnsAndIllegalMoves() {
        CheckersRoom room = new CheckersRoom("방", "방장", "BLACK", 30);
        assertThatThrownBy(() -> room.start("방장")).hasMessage("need_opponent");
        room.join("손님");
        assertThatThrownBy(() -> room.start("손님")).hasMessage("host_only");
        room.start("방장");
        // 흑(방장) 먼저. 첫 수 하나를 규칙에서 골라 쓴다
        CheckersRules.Move first = CheckersRules.legalMoves(CheckersRules.initialBoard(), CheckersRules.BLACK).get(0);
        assertThatThrownBy(() -> room.move("손님", first.from(), first.path())).hasMessage("not_your_turn");
        assertThatThrownBy(() -> room.move("방장", first.from(), List.of(0))).hasMessage("illegal_move");
        assertThatThrownBy(() -> room.move("구경꾼", first.from(), first.path())).hasMessage("not_player");
        room.move("방장", first.from(), first.path());
        assertThat(room.toState().turn()).isEqualTo("WHITE");
        assertThat(room.toState().moves()).hasSize(1);
    }

    @Test
    void resignRematchSwapsColorsAndLeave() {
        CheckersRoom room = new CheckersRoom("방", "방장", "BLACK", 30);
        room.join("손님");
        room.start("방장");
        room.resign("손님");
        CheckersRoom.State st = room.toState();
        assertThat(st.winner()).isEqualTo("BLACK");
        assertThat(st.reason()).isEqualTo("resign");
        room.rematch("방장");
        assertThat(room.toState().status()).isEqualTo("FINISHED");
        room.rematch("손님");
        st = room.toState();
        assertThat(st.status()).isEqualTo("PLAYING");
        assertThat(st.black()).isEqualTo("손님");
        assertThat(st.gameNo()).isEqualTo(2);
        // 손님이 게임 중에 나가면 방장 승, 방은 남고 대기로
        assertThat(room.leave("손님")).isFalse();
        assertThat(room.toState().status()).isEqualTo("WAITING");
        assertThat(room.leave("방장")).isTrue();
    }

    @Test
    void timeout() {
        CheckersRoom room = new CheckersRoom("방", "방장", "WHITE", 15);
        room.join("손님");
        room.start("방장");
        assertThat(room.expireTurn(System.currentTimeMillis())).isFalse();
        assertThat(room.expireTurn(System.currentTimeMillis() + 16_000)).isTrue();
        assertThat(room.toState().winner()).isEqualTo("WHITE"); // 흑(손님) 시간패
        assertThat(room.toState().reason()).isEqualTo("timeout");
    }
}
