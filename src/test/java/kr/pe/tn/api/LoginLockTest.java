package kr.pe.tn.api;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 로그인: 잘못된 본문은 500 이 아닌 401, 한 아이디로 10번 틀리면 429 와 Retry-After */
@SpringBootTest
@AutoConfigureMockMvc
class LoginLockTest {

    @Autowired MockMvc mvc;

    @Test
    void badBodyIs401() throws Exception {
        mvc.perform(post("/login").contentType(MediaType.APPLICATION_JSON).content("not json"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void locksAccountAfterRepeatedFailures() throws Exception {
        String body = "{\"username\":\"lock-test-nobody\",\"password\":\"wrong\"}";
        for (int i = 0; i < 10; i++) {
            mvc.perform(post("/login").contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isUnauthorized());
        }
        mvc.perform(post("/login").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(content().string(containsString("message")));
        mvc.perform(post("/login").contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"other-nobody\",\"password\":\"x\"}"))
                .andExpect(status().isUnauthorized());
    }
}
