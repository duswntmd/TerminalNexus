package kr.pe.tn.domain.user.service;

import kr.pe.tn.domain.learn.LearnProgressRepository;
import kr.pe.tn.domain.jwt.service.JwtService;
import kr.pe.tn.domain.user.entity.SocialProviderType;
import kr.pe.tn.domain.user.entity.UserEntity;
import kr.pe.tn.domain.user.entity.UserRoleType;
import kr.pe.tn.domain.user.oauth2.SocialProfile;
import kr.pe.tn.domain.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SocialJoinTest {

    private final UserRepository repo = mock(UserRepository.class);
    private final UserService service = new UserService(mock(PasswordEncoder.class), repo, mock(JwtService.class), mock(LearnProgressRepository.class));

    @BeforeEach
    void setUp() {
        when(repo.findByUsernameAndIsSocial(any(), any())).thenReturn(Optional.empty());
        when(repo.save(any())).thenAnswer(i -> i.getArgument(0));
    }

    private static SocialProfile naver(String nickname) {
        return new SocialProfile(SocialProviderType.NAVER, "NAVER_1", null, nickname);
    }

    @Test
    void 처음이면_일반_회원으로_가입() {
        UserEntity u = service.joinOrFindSocial(naver("길동이"));
        assertThat(u.getNickname()).isEqualTo("길동이");
        assertThat(u.getIsSocial()).isTrue();
        assertThat(u.getRoleType()).isEqualTo(UserRoleType.USER);
    }

    @Test
    void 별명이_없거나_운영자를_흉내내면_회원_번호_닉네임() {
        assertThat(service.joinOrFindSocial(naver(null)).getNickname()).matches("회원\\d{7}");
        assertThat(service.joinOrFindSocial(naver("관리자")).getNickname()).matches("회원\\d{7}");
        assertThat(service.joinOrFindSocial(naver("<b>x</b>")).getNickname()).matches("회원\\d{7}");
    }

    @Test
    void 겹치는_별명에는_숫자를_붙인다() {
        when(repo.existsByNickname("길동이")).thenReturn(true);
        assertThat(service.joinOrFindSocial(naver("길동이")).getNickname()).matches("길동이_\\d{7}");
    }

    @Test
    void 다시_로그인해도_바꾼_닉네임을_덮어쓰지_않는다() {
        UserEntity saved = UserEntity.builder().username("NAVER_1").nickname("새이름").isLock(false).isSocial(true).roleType(UserRoleType.USER).build();
        when(repo.findByUsernameAndIsSocial("NAVER_1", true)).thenReturn(Optional.of(saved));
        assertThat(service.joinOrFindSocial(naver("옛이름")).getNickname()).isEqualTo("새이름");
        verify(repo, never()).save(any());
    }

    @Test
    void 잠긴_계정은_소셜로도_못_들어온다() {
        UserEntity locked = UserEntity.builder().username("NAVER_1").nickname("x").isLock(true).isSocial(true).roleType(UserRoleType.USER).build();
        when(repo.findByUsernameAndIsSocial("NAVER_1", true)).thenReturn(Optional.of(locked));
        assertThatThrownBy(() -> service.joinOrFindSocial(naver("x"))).isInstanceOf(OAuth2AuthenticationException.class);
    }
}
