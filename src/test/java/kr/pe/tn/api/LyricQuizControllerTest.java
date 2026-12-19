package kr.pe.tn.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import kr.pe.tn.domain.lyricquiz.repository.LyricQuizRepository;
import kr.pe.tn.domain.lyricquiz.service.LyricQuizService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 노래 가사 맞히기: 문제에 정답이 새지 않는지, 정답 확인, 관리자 입력 검사, 관리 API 권한
 *  시험은 로컬 개발 DB에서 돌므로 @Transactional로 끝나면 모두 되돌린다 (기존 문제를 지우지 않음) */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class LyricQuizControllerTest {

    @Autowired MockMvc mvc;
    @Autowired LyricQuizService service;
    @Autowired LyricQuizRepository repository;
    private final ObjectMapper om = new ObjectMapper();

    private static LyricQuizService.Form form(String youtube, String lyric, List<String> wrong) {
        return new LyricQuizService.Form(youtube, 30, 45, "시험 곡", "시험 가수", lyric, wrong, true, "공식 채널");
    }

    @BeforeEach
    void clean() {
        repository.deleteAll(); // 이 시험 안에서만 비우고, 끝나면 롤백
    }

    @Test
    void playHidesAnswerAndCheckRevealsIt() throws Exception {
        LyricQuizService.AdminItem item = service.create(form("https://www.youtube.com/watch?v=abcdefghijk&t=10",
                "창문을 열면 [아침] 햇살이", List.of("아친", "아짐", "어침", "아칠")));
        assertThat(item.youtubeId()).isEqualTo("abcdefghijk");

        String body = mvc.perform(get("/api/lyric-quiz/play?count=5")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode round = om.readTree(body).get(0);
        assertThat(round.get("before").asText()).isEqualTo("창문을 열면 ");
        assertThat(round.get("after").asText()).isEqualTo(" 햇살이");
        assertThat(round.get("choices")).hasSize(5);
        assertThat(body).doesNotContain("시험 곡").doesNotContain("\"answer\"").doesNotContain("[아침]");

        String ok = mvc.perform(post("/api/lyric-quiz/" + item.id() + "/check").contentType(MediaType.APPLICATION_JSON)
                .content("{\"choice\":\"아침\"}")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode r = om.readTree(ok);
        assertThat(r.get("correct").asBoolean()).isTrue();
        assertThat(r.get("lyric").asText()).isEqualTo("창문을 열면 아침 햇살이");
        assertThat(r.get("title").asText()).isEqualTo("시험 곡");

        String no = mvc.perform(post("/api/lyric-quiz/" + item.id() + "/check").contentType(MediaType.APPLICATION_JSON)
                .content("{\"choice\":\"아친\"}")).andReturn().getResponse().getContentAsString();
        assertThat(om.readTree(no).get("correct").asBoolean()).isFalse();
        assertThat(om.readTree(no).get("answer").asText()).isEqualTo("아침");
    }

    @Test
    void disabledQuestionsAreNotServed() throws Exception {
        LyricQuizService.AdminItem item = service.create(new LyricQuizService.Form("abcdefghijk", 0, 10, "곡", "가수",
                "[가] 나", List.of("다", "라", "마", "바"), false, null));
        mvc.perform(get("/api/lyric-quiz/play")).andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().json("[]"));
        mvc.perform(post("/api/lyric-quiz/" + item.id() + "/check").contentType(MediaType.APPLICATION_JSON)
                .content("{\"choice\":\"가\"}")).andExpect(status().isNotFound());
    }

    @Test
    void titleModeUsesOtherSongsAsChoices() throws Exception {
        // 가사 없이 곡만 4개: 서로 다른 곡이 5개 안 되면 제목 맞히기 문제는 없음
        for (int i = 1; i <= 4; i++) {
            service.create(new LyricQuizService.Form("abcdefghij" + i, 10, 20, "곡" + i, "가수" + i, "", null, true, null));
        }
        assertThat(service.play(10, LyricQuizService.Type.TITLE)).isEmpty();
        LyricQuizService.AdminItem withLyric = service.create(form("abcdefghij5", "오늘도 [너를] 불러", List.of("나를", "그대를", "너도", "너는")));

        // 가사 문제는 가사 있는 1개만, 제목 문제는 5곡 모두
        assertThat(service.play(10, LyricQuizService.Type.LYRIC)).hasSize(1);
        mvc.perform(get("/api/lyric-quiz/stats")).andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.songs").value(5))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.lyricQuestions").value(1));
        JsonNode rounds = om.readTree(mvc.perform(get("/api/lyric-quiz/play").param("count", "10").param("type", "title"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(rounds).hasSize(5);
        for (JsonNode r : rounds) {
            assertThat(r.get("choices")).hasSize(5);
            assertThat(r.get("before").asText()).isEmpty();
        }
        // 제목 정답 확인
        JsonNode res = om.readTree(mvc.perform(post("/api/lyric-quiz/" + withLyric.id() + "/check").contentType(MediaType.APPLICATION_JSON)
                .content("{\"choice\":\"시험 곡\",\"type\":\"title\"}")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(res.get("correct").asBoolean()).isTrue();
        // 같은 문제를 가사로 확인하면 정답은 '너를'
        assertThat(service.check(withLyric.id(), "시험 곡", LyricQuizService.Type.LYRIC).correct()).isFalse();
    }

    @Test
    void invalidFormsAreRejected() {
        List<String> four = List.of("b", "c", "d", "e");
        assertThatThrownBy(() -> service.create(form("https://evil.example/watch?v=abcdefghijk", "[a] x", four)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.create(form("abcdefghijk", "빈칸 없음", four))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.create(form("abcdefghijk", "[a] 그리고 [b]", four))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.create(form("abcdefghijk", "[a] x", List.of("b", "c", "d")))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.create(form("abcdefghijk", "[a] x", List.of("a", "c", "d", "e")))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.create(new LyricQuizService.Form("abcdefghijk", 50, 40, "t", "a", "[a] x", four, true, null)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.create(new LyricQuizService.Form("abcdefghijk", 0, 61, "t", "a", "[a] x", four, true, null)))
                .isInstanceOf(IllegalArgumentException.class);
        // 여러 주소 형식
        assertThat(service.create(form("https://youtu.be/abcdefghijk?si=x", "[a] x", four)).youtubeId()).isEqualTo("abcdefghijk");
        assertThat(service.create(form("https://www.youtube.com/shorts/abcdefghijk", "[a] x", four)).youtubeId()).isEqualTo("abcdefghijk");
    }

    @Test
    void adminApiNeedsAdmin() throws Exception {
        mvc.perform(get("/api/admin/lyric-quiz")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/admin/lyric-quiz/video").param("url", "abcdefghijk")).andExpect(status().isUnauthorized());
        // 여럿이 하기 방도 로그인 필요 (온라인 체커도 같이 확인)
        mvc.perform(get("/api/checkers/rooms")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/lyric-quiz/rooms")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/lyric-quiz/room").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/admin/lyric-quiz").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(result -> assertThat(result.getResponse().getStatus()).isIn(401, 403));
    }
}
