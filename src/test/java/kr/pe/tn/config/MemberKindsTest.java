package kr.pe.tn.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import kr.pe.tn.domain.user.entity.SocialProviderType;
import kr.pe.tn.domain.user.entity.UserEntity;
import kr.pe.tn.domain.user.entity.UserRoleType;
import kr.pe.tn.domain.user.repository.UserRepository;
import kr.pe.tn.util.JWTUtil;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

/** 아이디·구글·네이버 회원이 로그인 뒤 기능을 똑같이 쓸 수 있는지. 만든 데이터는 시험이 끝나면 되돌린다 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class MemberKindsTest {

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired EntityManager em;
    @Autowired ObjectMapper json;

    private String token;

    /** 구글은 이메일만, 네이버는 이메일 제공을 끈 경우로 가장 정보가 적은 회원을 만든다 */
    private UserEntity join(String kind) {
        String id = switch (kind) {
            case "GOOGLE" -> "GOOGLE_999999999999999999999";
            case "NAVER" -> "NAVER_test-abcdefghijklmnopqrstuvwxyz_0123456789ABCDEFG";
            default -> "membertest1";
        };
        boolean social = !kind.equals("LOCAL");
        UserEntity u = users.saveAndFlush(UserEntity.builder().username(id).password(social ? "" : encoder.encode("Test-pass-1"))
                .isLock(false).isSocial(social).socialProviderType(social ? SocialProviderType.valueOf(kind) : null)
                .roleType(UserRoleType.USER).nickname("시험" + kind).email(kind.equals("NAVER") ? null : "a@example.com").build());
        token = JWTUtil.createJWT(id, "ROLE_USER", true);
        return u;
    }

    /** 예전 구조의 로컬 DB 에는 typeracer_record.username 필수 칸이 남아 있어 저장이 안 된다. 그 DB 에서만 타자 기록을 뺀다 */
    private boolean typeRacerUsable() {
        return ((Number) em.createNativeQuery("select count(*) from information_schema.columns where table_schema = database()"
                + " and table_name = 'typeracer_record' and column_name = 'username'").getSingleResult()).intValue() == 0;
    }

    private MockHttpServletResponse call(HttpMethod m, String url, String body) throws Exception {
        var r = request(m, url).header("Authorization", "Bearer " + token);
        if (body != null) r.contentType(MediaType.APPLICATION_JSON).content(body);
        return mvc.perform(r).andReturn().getResponse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"LOCAL", "GOOGLE", "NAVER"})
    void 로그인_뒤_기능을_똑같이_쓴다(String kind) throws Exception {
        join(kind);
        List<String> bad = new ArrayList<>();
        String post = "{\"title\":\"시험 글\",\"content\":\"본문\"}";
        MockHttpServletResponse made = call(HttpMethod.POST, "/api/freeboard", post);
        assertThat(made.getStatus()).as("글쓰기 " + made.getContentAsString()).isBetween(200, 299);
        String board = "/api/freeboard/" + json.readTree(made.getContentAsString()).elements().next().asLong();
        em.flush();

        String[][] steps = {
                {"PUT", board, post}, {"POST", board + "/comments", "{\"comment\":\"댓글\"}"}, {"POST", board + "/like", null},
                {"GET", "/api/user", null},
                {"PUT", "/api/learn/progress", "{\"data\":\"{\\\"tn.read\\\":\\\"[]\\\"}\"}"}, {"GET", "/api/learn/progress", null},
                {"POST", "/api/lotto/my/tickets", "{\"numbers\":[1,2,3,4,5,6],\"label\":\"시험\"}"}, {"GET", "/api/lotto/my", null},
                {"GET", "/api/stock/wallet", null}, {"GET", "/api/stock/holdings", null}, {"GET", "/api/stock/trades", null},
                {"POST", "/api/typeracer/score", "{\"wpm\":100,\"accuracy\":99.0}"}, {"GET", "/api/typeracer/my-best", null},
                {"POST", "/api/forge/record", "{\"maxLevel\":1,\"weaponName\":\"검\",\"grade\":\"일반\",\"totalTries\":1,\"totalSuccess\":1}"}, {"GET", "/api/forge/record/me", null},
                {"POST", "/api/cert/mock/start", null}, {"GET", "/api/cert/me", null}, {"GET", "/api/donation/my", null},
                {"GET", "/api/chat/rooms", null}, {"GET", "/api/chat/users", null},
                {"POST", "/api/omok/room", "{}"}, {"POST", "/api/janggi/room", "{}"}, {"POST", "/api/chess/room", "{}"},
                {"POST", "/api/reversi/room", "{}"}, {"POST", "/api/checkers/room", "{}"}, {"POST", "/api/gostop/room", "{}"},
                {"POST", "/api/seotda/room", "{}"}, {"POST", "/api/lyric-quiz/room", "{}"},
        };
        boolean typeRacer = typeRacerUsable();
        for (String[] s : steps) {
            if (!typeRacer && s[1].equals("/api/typeracer/score")) continue;
            MockHttpServletResponse r = call(HttpMethod.valueOf(s[0]), s[1], s[2]);
            if (r.getStatus() >= 300) bad.add(s[0] + " " + s[1] + " → " + r.getStatus() + " " + r.getContentAsString());
        }
        em.flush();
        assertThat(bad).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"LOCAL", "GOOGLE", "NAVER"})
    void 닉네임을_바꾸고_탈퇴할_수_있다(String kind) throws Exception {
        UserEntity u = join(kind);
        // 화면이 보내는 모양 그대로 (비밀번호 칸은 빈 글자)
        assertThat(call(HttpMethod.PUT, "/api/user", "{\"username\":\"" + u.getUsername() + "\",\"nickname\":\"바꾼이름" + kind + "\",\"email\":\"\",\"password\":\"\",\"currentPassword\":\"\"}").getStatus()).isEqualTo(200);
        em.flush();
        assertThat(users.findById(u.getId()).orElseThrow().getNickname()).isEqualTo("바꾼이름" + kind);

        call(HttpMethod.POST, "/api/lotto/my/tickets", "{\"numbers\":[1,2,3,4,5,6],\"label\":\"시험\"}");
        call(HttpMethod.PUT, "/api/lotto/my/email", "{\"on\":false}");
        call(HttpMethod.PUT, "/api/learn/progress", "{\"data\":\"{}\"}");
        call(HttpMethod.GET, "/api/stock/wallet", null);
        if (typeRacerUsable()) call(HttpMethod.POST, "/api/typeracer/score", "{\"wpm\":100,\"accuracy\":99.0}");
        call(HttpMethod.POST, "/api/cert/mock/start", null);
        call(HttpMethod.POST, "/api/forge/record", "{\"maxLevel\":1,\"weaponName\":\"검\",\"grade\":\"일반\",\"totalTries\":1,\"totalSuccess\":1}");
        em.flush();
        em.clear();

        String pw = kind.equals("LOCAL") ? "Test-pass-1" : "";
        MockHttpServletResponse r = call(HttpMethod.DELETE, "/api/user", "{\"username\":\"" + u.getUsername() + "\",\"currentPassword\":\"" + pw + "\"}");
        assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
        em.flush();
        assertThat(users.findById(u.getId())).isEmpty();
    }
}
