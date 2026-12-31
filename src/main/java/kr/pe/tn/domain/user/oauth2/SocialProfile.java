package kr.pe.tn.domain.user.oauth2;

import kr.pe.tn.domain.user.entity.SocialProviderType;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;

import java.util.Map;

/**
 * 구글·네이버가 준 값에서 가입에 쓰는 것만 꺼낸다.
 * 네이버는 이용자가 이메일·별명 제공을 끌 수 있고 구글 이름은 실명인 경우가 많아, 없는 값은 null 로 두고
 * 구글 이름은 아예 쓰지 않는다 (닉네임은 게시판에 공개된다).
 */
public record SocialProfile(SocialProviderType provider, String username, String email, String nickname) {

    public static SocialProfile from(String registrationId, Map<String, Object> attributes) {
        if ("naver".equalsIgnoreCase(registrationId)) {
            if (!(attributes.get("response") instanceof Map<?, ?> r)) throw fail("네이버 응답에 회원 정보가 없습니다.");
            return new SocialProfile(SocialProviderType.NAVER, "NAVER_" + id(r.get("id")), text(r.get("email")), text(r.get("nickname")));
        }
        if ("google".equalsIgnoreCase(registrationId)) {
            return new SocialProfile(SocialProviderType.GOOGLE, "GOOGLE_" + id(attributes.get("sub")), text(attributes.get("email")), null);
        }
        throw fail("지원하지 않는 소셜 로그인입니다.");
    }

    private static String id(Object v) {
        String s = text(v);
        if (s == null) throw fail("소셜 회원 번호가 없습니다.");
        return s;
    }

    private static String text(Object v) {
        return v == null || v.toString().isBlank() ? null : v.toString().strip();
    }

    private static OAuth2AuthenticationException fail(String message) {
        return new OAuth2AuthenticationException(new org.springframework.security.oauth2.core.OAuth2Error("social_profile"), message);
    }
}
