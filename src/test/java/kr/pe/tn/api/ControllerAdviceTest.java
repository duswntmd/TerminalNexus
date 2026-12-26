package kr.pe.tn.api;

import kr.pe.tn.domain.common.guard.WriteThrottle;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 예외 → 응답 코드: 권한 403, 글쓰기 제한 429, 직접 정한 상태 유지, 그 외 500 은 내부 메시지를 숨김 */
class ControllerAdviceTest {

    @RestController
    static class Boom {
        @GetMapping("/t/denied") void denied() { throw new org.springframework.security.access.AccessDeniedException("본인만"); }
        @GetMapping("/t/throttle") void throttle() { throw new WriteThrottle.TooManyWritesException(12, "글은 30초에 한 번"); }
        @GetMapping("/t/status") void st() { throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "토큰"); }
        @GetMapping("/t/bad") void bad() { throw new IllegalArgumentException("잘못된 값"); }
        record In(@jakarta.validation.constraints.Max(value = 10, message = "10 이하") int n) {}
        @org.springframework.web.bind.annotation.PostMapping("/t/valid") void valid(@jakarta.validation.Valid @org.springframework.web.bind.annotation.RequestBody In in) {}
        @GetMapping("/t/crash") void crash() { throw new RuntimeException("SQL syntax error near 'users' table secret"); }
    }

    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new Boom()).setControllerAdvice(new CustomControllerAdvice()).build();

    @Test
    void mapsExceptions() throws Exception {
        mvc.perform(get("/t/denied")).andExpect(status().isForbidden());
        mvc.perform(get("/t/throttle")).andExpect(status().isTooManyRequests()).andExpect(header().string("Retry-After", "12"))
                .andExpect(content().string(containsString("30초")));
        mvc.perform(get("/t/status")).andExpect(status().isUnauthorized());
        mvc.perform(get("/t/bad")).andExpect(status().isBadRequest()).andExpect(content().string(containsString("잘못된 값")));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/t/valid").contentType("application/json").content("{\"n\":99}"))
                .andExpect(status().isBadRequest()).andExpect(content().string(containsString("10 이하")));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/t/valid").contentType("application/json").content("{oops"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/t/crash")).andExpect(status().isInternalServerError())
                .andExpect(content().string(not(containsString("SQL"))));
    }
}
