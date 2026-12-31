package kr.pe.tn.domain.user.oauth2;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SocialProfileTest {

    @Test
    void 네이버는_번호_별명_이메일을_꺼낸다() {
        SocialProfile p = SocialProfile.from("naver", Map.of("response", Map.of("id", "abc", "nickname", "길동", "email", "a@example.com")));
        assertThat(p.username()).isEqualTo("NAVER_abc");
        assertThat(p.nickname()).isEqualTo("길동");
        assertThat(p.email()).isEqualTo("a@example.com");
    }

    @Test
    void 이메일과_별명_제공을_꺼도_가입된다() {
        SocialProfile p = SocialProfile.from("naver", Map.of("response", Map.of("id", "abc")));
        assertThat(p.nickname()).isNull();
        assertThat(p.email()).isNull();
    }

    @Test
    void 구글_이름은_실명일_수_있어_쓰지_않는다() {
        SocialProfile p = SocialProfile.from("google", Map.of("sub", "123", "name", "홍길동", "email", "a@example.com"));
        assertThat(p.username()).isEqualTo("GOOGLE_123");
        assertThat(p.nickname()).isNull();
    }

    @Test
    void 회원_번호가_없거나_모르는_곳이면_거절() {
        assertThatThrownBy(() -> SocialProfile.from("naver", Map.of("response", Map.of()))).isInstanceOf(OAuth2AuthenticationException.class);
        assertThatThrownBy(() -> SocialProfile.from("naver", Map.of())).isInstanceOf(OAuth2AuthenticationException.class);
        assertThatThrownBy(() -> SocialProfile.from("google", Map.of("email", "a@example.com"))).isInstanceOf(OAuth2AuthenticationException.class);
        assertThatThrownBy(() -> SocialProfile.from("kakao", Map.of("id", "1"))).isInstanceOf(OAuth2AuthenticationException.class);
    }
}
