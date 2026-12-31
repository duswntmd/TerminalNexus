package kr.pe.tn.config;

import jakarta.persistence.EntityManager;
import kr.pe.tn.domain.user.entity.UserEntity;
import kr.pe.tn.domain.user.entity.UserRoleType;
import kr.pe.tn.domain.user.repository.UserRepository;
import kr.pe.tn.util.JWTUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.util.ArrayList;
import java.util.List;
import java.util.TreeSet;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 모든 API 에 빈 값·엉뚱한 값을 넣어도 서버 오류(500)가 나지 않는지, 로그인·관리자 전용이 열려 있지 않은지.
 * 요청마다 따로 되돌리므로 DB 에 남지 않는다. 밖으로 나가는 주소(롤·아크·AI 답변)는 뺀다.
 */
@SpringBootTest
@AutoConfigureMockMvc
class EndpointFuzzTest {

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired EntityManager em;
    @Autowired PlatformTransactionManager tm;
    @Autowired RequestMappingHandlerMapping requestMappingHandlerMapping;

    private record Api(HttpMethod method, String path) { }

    private List<Api> apis() {
        List<Api> out = new ArrayList<>();
        requestMappingHandlerMapping.getHandlerMethods().forEach((info, h) -> {
            if (!h.getBeanType().getName().startsWith("kr.pe.tn")) return;
            for (String p : info.getPatternValues()) {
                if (p.matches("/api/(lol|arc|fruits).*")) continue;
                for (RequestMethod m : info.getMethodsCondition().getMethods()) out.add(new Api(m.asHttpMethod(), p));
            }
        });
        return out;
    }

    private String send(Api a, String var, String body, String role) {
        return new TransactionTemplate(tm).execute((st) -> {
            st.setRollbackOnly();
            try {
                var r = MockMvcRequestBuilders.request(a.method(), a.path().replaceAll("\\{[^}]+}", var));
                if (body != null) r.contentType(MediaType.APPLICATION_JSON).content(body);
                if (role != null) {
                    UserEntity u = users.saveAndFlush(UserEntity.builder().username("fuzz_" + role).password("x").isLock(false).isSocial(false)
                            .roleType(UserRoleType.valueOf(role)).nickname("퍼즈" + role).build());
                    r.header("Authorization", "Bearer " + JWTUtil.createJWT(u.getUsername(), "ROLE_" + role, true));
                }
                var res = mvc.perform(r).andReturn().getResponse();
                em.flush();
                return String.valueOf(res.getStatus());
            } catch (Throwable e) {
                Throwable c = e;
                while (c.getCause() != null) c = c.getCause();
                return "예외 " + c.getClass().getSimpleName() + ": " + String.valueOf(c.getMessage()).split("\n")[0];
            }
        });
    }

    @Test
    void 엉뚱한_값을_넣어도_서버_오류가_나지_않는다() {
        TreeSet<String> bad = new TreeSet<>();
        List<Api> apis = apis();
        assertThat(apis.size()).isGreaterThan(80);
        String[] bodies = {null, "{}", "null", "[]", "{", "{\"id\":\"가\",\"amount\":-1,\"username\":null,\"nickname\":null,\"numbers\":[null],\"type\":\"없음\"}"};
        for (Api a : apis) {
            String[] vars = a.path().contains("{") ? new String[]{"0", "-1", "가나다", "99999999999999999999"} : new String[]{""};
            if (a.method() == HttpMethod.GET) {
                for (String q : new String[]{"?page=-1&size=-5&count=-1&fileName=../../x&subject=x&interval=zz&days=-1&limit=-1", "?page=99999999&size=99999999&type=zz&keyword=%25%27&fileName=%00&count=99999999"}) {
                    for (String role : new String[]{null, "ADMIN"}) {
                        String s = send(new Api(a.method(), a.path() + q), "1", null, role);
                        if (s.startsWith("5") || s.startsWith("예외")) bad.add("GET " + a.path() + q + " (" + role + ") → " + s);
                    }
                }
            }
            for (String v : vars) {
                for (String b : a.method() == HttpMethod.GET ? new String[]{null} : bodies) {
                    for (String role : new String[]{null, "USER", "ADMIN"}) {
                        String s = send(a, v, b, role);
                        if (s.startsWith("5") || s.startsWith("예외")) bad.add(a.method() + " " + a.path() + " [" + v + "] " + b + " (" + role + ") → " + s);
                    }
                }
            }
        }
        assertThat(bad).isEmpty();
    }

    /** 로그인 없이 열어 둔 주소. 여기 없는 주소가 401·403 이 아니면 실패한다 (새로 열 때는 일부러 더한다) */
    private static final String OPEN = "/api/(jwt|user/exist|visit|notice|health|display|download|message|arc|lol).*|/jwt/.*|/api/user"
            + "|/api/freeboard.*|/api/donation/(public|webhook)|/api/(forge|typeracer)/leaderboard"
            + "|/api/stock/(prices|market|ticks|leaderboard|news|orderbook|candles|detail).*|/api/lotto/(latest|draw).*"
            + "|/api/cert/(exam|practice|check|order/webhook)|/api/lyric-quiz/(play|stats|\\{[a-zA-Z]+}/check)";

    @Test
    void 로그인과_관리자_전용이_막혀_있다() {
        TreeSet<String> bad = new TreeSet<>();
        for (Api a : apis()) {
            String none = send(a, "1", "{}", null);
            boolean open = a.path().matches(OPEN) && (a.method() == HttpMethod.GET || !a.path().startsWith("/api/freeboard"));
            if (a.path().equals("/api/user")) open = a.method() == HttpMethod.POST;
            if (!open && !none.equals("401") && !none.equals("403")) bad.add("비로그인 " + a.method() + " " + a.path() + " → " + none);
            if (a.path().startsWith("/api/admin")) {
                String user = send(a, "1", "{}", "USER");
                if (!user.equals("403")) bad.add("일반 회원 " + a.method() + " " + a.path() + " → " + user);
            }
        }
        assertThat(bad).isEmpty();
    }
}
