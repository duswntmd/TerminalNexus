package kr.pe.tn.config;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** 운영에서 소셜 로그인이 localhost 로 돌아가던 고장이 다시 생기지 않게 한다 */
@SpringBootTest
@AutoConfigureMockMvc
class SocialLoginFlowTest {

    @Autowired
    MockMvc mvc;

    private String start(String provider) throws Exception {
        // 운영 nginx 가 넘기는 것과 같게: http 로 받지만 Host 와 X-Forwarded-Proto 가 있다
        return mvc.perform(get("http://tnhub.kr/oauth2/authorization/" + provider).header("Host", "tnhub.kr").header("X-Forwarded-Proto", "https"))
                .andReturn().getResponse().getRedirectedUrl();
    }

    @Test
    void 복귀_주소는_접속한_사이트이고_필요한_정보만_요청() throws Exception {
        String google = start("google");
        assertThat(google).startsWith("https://accounts.google.com/").contains("redirect_uri=https://tnhub.kr/login/oauth2/code/google").contains("scope=email&");
        String naver = start("naver");
        assertThat(naver).startsWith("https://nid.naver.com/").contains("redirect_uri=https://tnhub.kr/login/oauth2/code/naver").contains("scope=nickname%20email&");
    }

    @Test
    void 동의를_취소하면_로그인_화면으로() throws Exception {
        assertThat(mvc.perform(get("/login/oauth2/code/naver").param("error", "access_denied").param("state", "x"))
                .andReturn().getResponse().getRedirectedUrl()).isEqualTo("/login?error=social");
    }

    @Test
    void 화면이_부르는_토큰_주소가_있다() throws Exception {
        // 가려진 401("로그인이 필요합니다") 이 아니라 컨트롤러까지 닿는지: 본문이 비면 400
        assertThat(mvc.perform(post("/api/jwt/refresh").contentType(MediaType.APPLICATION_JSON).content("{}")).andReturn().getResponse().getStatus()).isEqualTo(400);
        assertThat(mvc.perform(post("/api/jwt/exchange").contentType(MediaType.APPLICATION_JSON)).andReturn().getResponse().getContentAsString()).doesNotContain("로그인이 필요합니다");
    }
}
