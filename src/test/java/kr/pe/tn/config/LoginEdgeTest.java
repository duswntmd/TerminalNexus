package kr.pe.tn.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.Cookie;
import kr.pe.tn.domain.jwt.service.JwtService;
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
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

/** 로그인 뒤에 생길 수 있는 상황: 잠금, 권한 변경, 비밀번호 변경, 로그아웃, 이상한 토큰, 글이 얽힌 탈퇴 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class LoginEdgeTest {

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired EntityManager em;
    @Autowired ObjectMapper json;
    @Autowired JwtService jwt;

    private UserEntity join(String id, UserRoleType role) {
        return users.saveAndFlush(UserEntity.builder().username(id).password(encoder.encode("Test-pass-1")).isLock(false).isSocial(false)
                .roleType(role).nickname("닉" + id).email("a@example.com").build());
    }

    private static String access(UserEntity u) {
        return JWTUtil.createJWT(u.getUsername(), "ROLE_" + u.getRoleType(), true);
    }

    private MockHttpServletResponse call(HttpMethod m, String url, String auth, String body) throws Exception {
        var r = request(m, url);
        if (auth != null) r.header("Authorization", auth);
        if (body != null) r.contentType(MediaType.APPLICATION_JSON).content(body);
        return mvc.perform(r).andReturn().getResponse();
    }

    private MockHttpServletResponse as(UserEntity u, HttpMethod m, String url, String body) throws Exception {
        return call(m, url, "Bearer " + access(u), body);
    }

    /** 화면과 같은 방법으로 로그인해 [액세스, 리프레시] */
    private String[] login(String id) throws Exception {
        MockHttpServletResponse r = call(HttpMethod.POST, "/login", null, "{\"username\":\"" + id + "\",\"password\":\"Test-pass-1\"}");
        assertThat(r.getStatus()).isEqualTo(200);
        var n = json.readTree(r.getContentAsString());
        return new String[]{n.get("accessToken").asText(), n.get("refreshToken").asText()};
    }

    private MockHttpServletResponse refresh(String token) throws Exception {
        return call(HttpMethod.POST, "/api/jwt/refresh", null, "{\"refreshToken\":\"" + token + "\"}");
    }

    @Test
    void 관리자가_잠그면_이미_로그인한_기기도_끊긴다() throws Exception {
        UserEntity u = join("edgelock1", UserRoleType.USER), admin = join("edgeadmin1", UserRoleType.ADMIN);
        String[] t = login("edgelock1");
        assertThat(call(HttpMethod.GET, "/api/user", "Bearer " + t[0], null).getStatus()).isEqualTo(200);
        Thread.sleep(1100); // 토큰 발급 시각은 초 단위
        assertThat(as(admin, HttpMethod.PUT, "/api/admin/users/" + u.getId(), "{\"id\":" + u.getId() + ",\"isLock\":true}").getStatus()).isEqualTo(200);
        em.flush();
        assertThat(call(HttpMethod.GET, "/api/lotto/my", "Bearer " + t[0], null).getStatus()).isEqualTo(401);
        assertThat(refresh(t[1]).getStatus()).isEqualTo(401);
        assertThat(call(HttpMethod.POST, "/login", null, "{\"username\":\"edgelock1\",\"password\":\"Test-pass-1\"}").getStatus()).isEqualTo(401);
    }

    @Test
    void 권한을_내리면_관리자_토큰이_바로_통하지_않는다() throws Exception {
        UserEntity u = join("edgerole1", UserRoleType.ADMIN), admin = join("edgeadmin2", UserRoleType.ADMIN);
        String[] t = login("edgerole1");
        assertThat(call(HttpMethod.GET, "/api/admin/users", "Bearer " + t[0], null).getStatus()).isEqualTo(200);
        Thread.sleep(1100);
        assertThat(as(admin, HttpMethod.PUT, "/api/admin/users/" + u.getId(), "{\"id\":" + u.getId() + ",\"roleType\":\"USER\"}").getStatus()).isEqualTo(200);
        em.flush();
        assertThat(call(HttpMethod.GET, "/api/admin/users", "Bearer " + t[0], null).getStatus()).isEqualTo(401);
        String[] again = login("edgerole1");
        assertThat(call(HttpMethod.GET, "/api/admin/users", "Bearer " + again[0], null).getStatus()).isEqualTo(403);
    }

    @Test
    void 관리자는_자기_자신을_잠그거나_내릴_수_없다() throws Exception {
        UserEntity a = join("edgeadmin3", UserRoleType.ADMIN);
        assertThat(as(a, HttpMethod.PUT, "/api/admin/users/" + a.getId(), "{\"id\":" + a.getId() + ",\"isLock\":true}").getStatus()).isEqualTo(400);
        assertThat(as(a, HttpMethod.PUT, "/api/admin/users/" + a.getId(), "{\"id\":" + a.getId() + ",\"roleType\":\"USER\"}").getStatus()).isEqualTo(400);
    }

    @Test
    void 비밀번호를_바꾸면_다른_기기가_끊기고_새로_로그인된다() throws Exception {
        join("edgepw1", UserRoleType.USER);
        String[] other = login("edgepw1");
        Thread.sleep(1100);
        String[] mine = login("edgepw1");
        assertThat(call(HttpMethod.PUT, "/api/user", "Bearer " + mine[0], "{\"username\":\"edgepw1\",\"nickname\":\"닉edgepw1\",\"email\":\"\",\"password\":\"New-pass-22\",\"currentPassword\":\"Test-pass-1\"}").getStatus()).isEqualTo(200);
        em.flush();
        assertThat(call(HttpMethod.GET, "/api/lotto/my", "Bearer " + other[0], null).getStatus()).isEqualTo(401);
        assertThat(refresh(other[1]).getStatus()).isEqualTo(401);
        assertThat(refresh(mine[1]).getStatus()).isEqualTo(401);
        assertThat(call(HttpMethod.POST, "/login", null, "{\"username\":\"edgepw1\",\"password\":\"New-pass-22\"}").getStatus()).isEqualTo(200);
    }

    @Test
    void 갱신_토큰은_한_번만_쓰이고_로그아웃하면_못_쓴다() throws Exception {
        join("edgeout1", UserRoleType.USER);
        String[] t = login("edgeout1");
        MockHttpServletResponse r = refresh(t[1]);
        assertThat(r.getStatus()).isEqualTo(200);
        assertThat(refresh(t[1]).getStatus()).isEqualTo(401);
        String next = json.readTree(r.getContentAsString()).get("refreshToken").asText();
        assertThat(call(HttpMethod.POST, "/logout", null, "{\"refreshToken\":\"" + next + "\"}").getStatus()).isEqualTo(200);
        em.flush();
        assertThat(refresh(next).getStatus()).isEqualTo(401);
        assertThat(refresh("이상한값").getStatus()).isEqualTo(401);
    }

    @Test
    void 소셜_쿠키는_한_번만_바꿀_수_있다() throws Exception {
        join("edgecookie1", UserRoleType.USER);
        String rt = JWTUtil.createJWT("edgecookie1", "ROLE_USER", false);
        jwt.addRefresh("edgecookie1", rt);
        em.flush();
        var req = request(HttpMethod.POST, "/api/jwt/exchange").contentType(MediaType.APPLICATION_JSON).cookie(new Cookie("refreshToken", rt));
        assertThat(mvc.perform(req).andReturn().getResponse().getStatus()).isEqualTo(200);
        assertThat(mvc.perform(req).andReturn().getResponse().getStatus()).isEqualTo(401);
    }

    @Test
    void 이상한_인증_헤더는_500이_아니라_401() throws Exception {
        for (String h : new String[]{"Bearer ", "Bearer null", "Basic abc", "Bearer a b", "x"}) {
            assertThat(call(HttpMethod.GET, "/api/user", h, null).getStatus()).as(h).isEqualTo(401);
        }
    }

    @Test
    void 소셜_회원과_겹치는_아이디로는_가입할_수_없다() throws Exception {
        for (String id : new String[]{"GOOGLE_123456", "naver_abcd"}) {
            assertThat(call(HttpMethod.POST, "/api/user", null, "{\"username\":\"" + id + "\",\"password\":\"Test-pass-1\",\"nickname\":\"겹침시험\",\"email\":\"a@example.com\"}").getStatus()).isEqualTo(400);
        }
    }

    @Test
    void 글과_댓글이_서로_얽혀_있어도_탈퇴된다() throws Exception {
        UserEntity a = join("edgemix1", UserRoleType.USER), b = join("edgemix2", UserRoleType.USER);
        long aBoard = post(a), bBoard = post(b);
        // 서로의 글에 댓글과 답글, 좋아요
        long bOnA = comment(b, aBoard, null);
        em.flush();
        MockHttpServletResponse liked = as(a, HttpMethod.POST, "/api/freeboard/" + bBoard + "/like", null);
        assertThat(liked.getStatus()).isEqualTo(200);
        long aOnB = comment(a, bBoard, null);
        long bReply = comment(b, bBoard, aOnB);
        em.flush();
        em.clear();
        assertThat(bOnA).isPositive();
        assertThat(bReply).isPositive();

        MockHttpServletResponse r = as(a, HttpMethod.DELETE, "/api/user", "{\"username\":\"edgemix1\",\"currentPassword\":\"Test-pass-1\"}");
        assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
        em.flush();
        em.clear();
        assertThat(users.findByUsername("edgemix1")).isEmpty();
        MockHttpServletResponse left = call(HttpMethod.GET, "/api/freeboard/" + bBoard, null, null);
        assertThat(left.getStatus()).isEqualTo(200);
        assertThat(json.readTree(left.getContentAsString()).get("likeCount").asInt()).isZero();
        assertThat(left.getContentAsString()).doesNotContain("writerUsername");
        assertThat(call(HttpMethod.GET, "/api/freeboard/" + bBoard + "/comments", null, null).getStatus()).isEqualTo(200);
    }

    @Test
    void 올린_적_없는_첨부는_붙일_수_없다() throws Exception {
        UserEntity a = join("edgefile1", UserRoleType.USER);
        for (String folder : new String[]{"../../etc", "2026/01/01"}) {
            assertThat(as(a, HttpMethod.POST, "/api/freeboard", "{\"title\":\"첨부\",\"content\":\"본문\",\"fileDTOs\":[{\"fileName\":\"a.png\",\"uuid\":\"11111111-1111-1111-1111-111111111111\",\"folderPath\":\"" + folder + "\",\"type\":\"IMAGE\"}]}").getStatus())
                    .as(folder).isEqualTo(400);
            clearThrottle();
        }
    }

    @Autowired kr.pe.tn.domain.common.guard.WriteThrottle throttle;

    /** 글쓰기 간격 제한은 여기서 볼 것이 아니므로 기록을 비운다 */
    private void clearThrottle() {
        ((java.util.Map<?, ?>) org.springframework.test.util.ReflectionTestUtils.getField(throttle, "hits")).clear();
    }

    private long post(UserEntity u) throws Exception {
        MockHttpServletResponse r = as(u, HttpMethod.POST, "/api/freeboard", "{\"title\":\"시험 글\",\"content\":\"본문\"}");
        assertThat(r.getStatus()).as(r.getContentAsString()).isBetween(200, 299);
        return json.readTree(r.getContentAsString()).elements().next().asLong();
    }

    private long comment(UserEntity u, long board, Long parent) throws Exception {
        clearThrottle();
        MockHttpServletResponse r = as(u, HttpMethod.POST, "/api/freeboard/" + board + "/comments", "{\"comment\":\"댓글\"" + (parent == null ? "" : ",\"parentId\":" + parent) + "}");
        assertThat(r.getStatus()).as(r.getContentAsString()).isBetween(200, 299);
        em.flush();
        return em.createQuery("select max(c.id) from FreeBoardComment c", Long.class).getSingleResult();
    }
}
