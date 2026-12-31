package kr.pe.tn.domain.user.service;

import kr.pe.tn.domain.jwt.service.JwtService;
import kr.pe.tn.domain.user.dto.CustomOAuth2User;
import kr.pe.tn.domain.user.dto.UserRequestDTO;
import kr.pe.tn.domain.user.dto.UserResponseDTO;
import kr.pe.tn.domain.user.entity.UserEntity;
import kr.pe.tn.domain.user.entity.UserRoleType;
import kr.pe.tn.domain.user.oauth2.SocialProfile;
import kr.pe.tn.domain.user.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.client.userinfo.DefaultOAuth2UserService;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class UserService extends DefaultOAuth2UserService implements UserDetailsService {

    private final PasswordEncoder passwordEncoder;
    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final MemberDataCleaner memberDataCleaner;

    public UserService(PasswordEncoder passwordEncoder, UserRepository userRepository, JwtService jwtService,
                       MemberDataCleaner memberDataCleaner) {
        this.passwordEncoder = passwordEncoder;
        this.userRepository = userRepository;
        this.jwtService = jwtService;
        this.memberDataCleaner = memberDataCleaner;
    }

    // 닉네임 존재 여부
    @Transactional(readOnly = true)
    public Boolean existNickname(String nickname) {
        return userRepository.existsByNickname(nickname);
    }

    // 자체 로그인 회원 가입 (존재 여부)
    @Transactional(readOnly = true)
    public Boolean existUser(UserRequestDTO dto) {
        return userRepository.existsByUsername(dto.getUsername());
    }

    // 자체 로그인 회원 가입
    @Transactional
    public Long addUser(UserRequestDTO dto) {

        AccountRules.checkUsername(dto.getUsername());
        AccountRules.checkPassword(dto.getPassword());
        AccountRules.checkEmail(dto.getEmail());
        dto.setNickname(AccountRules.cleanNickname(dto.getNickname()));

        if (userRepository.existsByUsername(dto.getUsername())) {
            throw new IllegalArgumentException("이미 유저가 존재합니다.");
        }

        if (userRepository.existsByNickname(dto.getNickname())) {
            throw new IllegalArgumentException("이미 존재하는 닉네임입니다.");
        }

        UserEntity entity = UserEntity.builder()
                .username(dto.getUsername())
                .password(passwordEncoder.encode(dto.getPassword()))
                .isLock(false)
                .isSocial(false)
                .roleType(UserRoleType.USER) // 우선 일반 유저로 가입
                .nickname(dto.getNickname())
                .email(dto.getEmail())
                .build();

        return userRepository.save(entity).getId();
    }

    // 자체 로그인
    @Transactional(readOnly = true)
    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {

        UserEntity entity = userRepository.findByUsernameAndIsLockAndIsSocial(username, false, false)
                .orElseThrow(() -> new UsernameNotFoundException(username));

        return User.builder()
                .username(entity.getUsername())
                .password(entity.getPassword())
                .roles(entity.getRoleType().name())
                .accountLocked(entity.getIsLock())
                .build();
    }

    // 자체 로그인 회원 정보 수정
    @Transactional
    public Long updateUser(UserRequestDTO dto) throws AccessDeniedException {

        // 본인만 수정 가능 검증
        String sessionUsername = SecurityContextHolder.getContext().getAuthentication().getName();
        if (!sessionUsername.equals(dto.getUsername())) {
            throw new AccessDeniedException("본인 계정만 수정 가능");
        }

        // 조회
        UserEntity entity = userRepository.findByUsernameAndIsLock(dto.getUsername(), false)
                .orElseThrow(() -> new UsernameNotFoundException(dto.getUsername()));
        // 소셜 계정은 닉네임·이메일만 바꾼다 (비밀번호가 없다)
        if (Boolean.TRUE.equals(entity.getIsSocial())) dto.setPassword(null);

        // 닉네임을 바꿀 때만 규칙 확인 (예전 규칙으로 만든 닉네임은 그대로 둠)
        boolean renamed = !java.util.Objects.equals(entity.getNickname(), dto.getNickname());
        if (renamed) dto.setNickname(AccountRules.cleanNickname(dto.getNickname()));
        AccountRules.checkEmail(dto.getEmail());

        // 닉네임 중복 확인 (기존 닉네임과 다를 경우에만)
        if (!java.util.Objects.equals(entity.getNickname(), dto.getNickname()) && userRepository.existsByNickname(dto.getNickname())) {
            throw new IllegalArgumentException("이미 존재하는 닉네임입니다.");
        }

        // 비밀번호 변경 로직 (입력된 경우)
        if (dto.getPassword() != null && !dto.getPassword().isBlank()) {
            AccountRules.checkPassword(dto.getPassword());

            // 현재 비밀번호 검증 (소셜 로그인이 아닐 경우)
            if (!entity.getIsSocial()) {
                if (dto.getCurrentPassword() == null || dto.getCurrentPassword().isBlank()) {
                    throw new IllegalArgumentException("현재 비밀번호를 입력해주세요.");
                }
                if (!passwordEncoder.matches(dto.getCurrentPassword(), entity.getPassword())) {
                    throw new IllegalArgumentException("현재 비밀번호가 일치하지 않습니다.");
                }
            }

            dto.setPassword(passwordEncoder.encode(dto.getPassword()));
            // 비밀번호를 바꾸면 다른 기기의 로그인(refresh 토큰)을 모두 끊는다
            jwtService.removeRefreshUser(entity.getUsername());
        }

        // 회원 정보 수정
        entity.updateUser(dto);

        return userRepository.save(entity).getId();
    }

    // 자체/소셜 로그인 회원 탈퇴
    @Transactional
    public void deleteUser(UserRequestDTO dto) throws AccessDeniedException {

        // 본인 및 어드민만 삭제 가능 검증
        SecurityContext context = SecurityContextHolder.getContext();
        String sessionUsername = context.getAuthentication().getName();
        String sessionRole = context.getAuthentication().getAuthorities().iterator().next().getAuthority();

        boolean isOwner = sessionUsername.equals(dto.getUsername());
        boolean isAdmin = sessionRole.equals("ROLE_" + UserRoleType.ADMIN.name());

        if (!isOwner && !isAdmin) {
            throw new AccessDeniedException("본인 혹은 관리자만 삭제할 수 있습니다.");
        }

        // 유저 조회 (cascade 삭제를 위해)
        UserEntity user = userRepository.findByUsernameAndIsLock(dto.getUsername(), false)
                .orElseThrow(() -> new IllegalArgumentException("사용자를 찾을 수 없습니다."));

        // 본인 탈퇴는 비밀번호를 한 번 더 확인 (토큰만 빼앗긴 경우 계정이 지워지지 않게). 소셜 계정은 비밀번호가 없다
        if (isOwner && !Boolean.TRUE.equals(user.getIsSocial())) {
            if (dto.getCurrentPassword() == null || dto.getCurrentPassword().isBlank()) {
                throw new IllegalArgumentException("탈퇴하려면 현재 비밀번호를 입력해 주세요.");
            }
            if (!passwordEncoder.matches(dto.getCurrentPassword(), user.getPassword())) {
                throw new IllegalArgumentException("현재 비밀번호가 맞지 않습니다.");
            }
        }

        // 게임·주식·로또·자격증·학습 기록 등
        memberDataCleaner.clean(user);

        // 유저 제거 (cascade로 연관 데이터 모두 삭제)
        userRepository.delete(user);

        // Refresh 토큰 제거
        jwtService.removeRefreshUser(dto.getUsername());
    }

    // 소셜 로그인 (매 로그인시 : 신규 = 가입, 기존 = 업데이트)
    @Override
    public OAuth2User loadUser(OAuth2UserRequest userRequest) throws OAuth2AuthenticationException {

        OAuth2User oAuth2User = super.loadUser(userRequest);
        SocialProfile profile = SocialProfile.from(userRequest.getClientRegistration().getRegistrationId(), oAuth2User.getAttributes());
        UserEntity user = joinOrFindSocial(profile);

        return new CustomOAuth2User(oAuth2User.getAttributes(),
                List.of(new SimpleGrantedAuthority(user.getRoleType().name())), user.getUsername());
    }

    /** 처음이면 가입, 아니면 기존 계정. 다시 로그인해도 사이트에서 바꾼 닉네임·이메일은 덮어쓰지 않는다 */
    UserEntity joinOrFindSocial(SocialProfile profile) {
        Optional<UserEntity> found = userRepository.findByUsernameAndIsSocial(profile.username(), true);
        if (found.isPresent()) {
            if (Boolean.TRUE.equals(found.get().getIsLock())) {
                throw new OAuth2AuthenticationException(new OAuth2Error("locked"), "잠긴 계정입니다.");
            }
            return found.get();
        }
        return userRepository.save(UserEntity.builder()
                .username(profile.username())
                .password("")
                .isLock(false)
                .isSocial(true)
                .socialProviderType(profile.provider())
                .roleType(UserRoleType.USER)
                .nickname(freeNickname(profile.nickname()))
                .email(profile.email())
                .build());
    }

    /** 소셜 별명도 가입 규칙(운영자 사칭·특수문자 금지)을 지킨다. 못 쓰는 이름이면 "회원1234567" */
    private String freeNickname(String wanted) {
        String base;
        try {
            base = AccountRules.cleanNickname(wanted);
        } catch (IllegalArgumentException e) {
            base = null;
        }
        String nickname = base;
        while (nickname == null || userRepository.existsByNickname(nickname)) {
            int n = ThreadLocalRandom.current().nextInt(1_000_000, 10_000_000);
            nickname = base == null || base.length() > 12 ? "회원" + n : base + "_" + n;
        }
        return nickname;
    }

    // 자체/소셜 유저 정보 조회
    @Transactional(readOnly = true)
    public UserResponseDTO readUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();

        UserEntity entity = userRepository.findByUsernameAndIsLock(username, false)
                .orElseThrow(() -> new UsernameNotFoundException("해당 유저를 찾을 수 없습니다: " + username));

        return new UserResponseDTO(username, entity.getIsSocial(), entity.getNickname(), entity.getEmail(),
                entity.getRoleType());
    }

    // ==================== 관리자 전용 기능 ====================

    /**
     * 관리자 권한 확인 헬퍼 메서드
     */
    private void checkAdminRole() {
        SecurityContext context = SecurityContextHolder.getContext();
        String sessionRole = context.getAuthentication().getAuthorities().iterator().next().getAuthority();

        if (!sessionRole.equals("ROLE_" + UserRoleType.ADMIN.name())) {
            throw new AccessDeniedException("관리자만 접근할 수 있습니다.");
        }
    }

    /**
     * 관리자 전용: 전체 회원 목록 조회
     */
    @Transactional(readOnly = true)
    public List<kr.pe.tn.domain.user.dto.AdminUserDTO> getAllUsers() {
        checkAdminRole();

        return userRepository.findAll().stream()
                .map(kr.pe.tn.domain.user.dto.AdminUserDTO::new)
                .toList();
    }

    /**
     * 관리자 전용: 특정 회원 정보 조회
     */
    @Transactional(readOnly = true)
    public kr.pe.tn.domain.user.dto.AdminUserDTO getUserById(Long id) {
        checkAdminRole();

        UserEntity entity = userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("해당 회원을 찾을 수 없습니다. ID: " + id));

        return new kr.pe.tn.domain.user.dto.AdminUserDTO(entity);
    }

    /**
     * 관리자 전용: 회원 정보 수정
     */
    @Transactional
    public Long updateUserByAdmin(kr.pe.tn.domain.user.dto.AdminUserUpdateDTO dto) {
        checkAdminRole();

        UserEntity entity = userRepository.findById(dto.getId())
                .orElseThrow(() -> new IllegalArgumentException("해당 회원을 찾을 수 없습니다. ID: " + dto.getId()));

        // 닉네임 중복 확인 (기존 닉네임과 다를 경우에만)
        if (dto.getNickname() != null && !dto.getNickname().equals(entity.getNickname())) {
            if (userRepository.existsByNickname(dto.getNickname())) {
                throw new IllegalArgumentException("이미 존재하는 닉네임입니다: " + dto.getNickname());
            }
        }

        // 회원 정보 업데이트
        if (dto.getNickname() != null) {
            UserRequestDTO updateDto = new UserRequestDTO();
            updateDto.setNickname(dto.getNickname());
            updateDto.setEmail(dto.getEmail());
            entity.updateUser(updateDto);
        }

        // 자기 자신을 잠그거나 관리자에서 내리면 되돌릴 사람이 없을 수 있다
        boolean self = entity.getUsername().equals(SecurityContextHolder.getContext().getAuthentication().getName());
        if (self && (Boolean.TRUE.equals(dto.getIsLock()) || dto.getRoleType() != null && dto.getRoleType() != entity.getRoleType())) {
            throw new IllegalArgumentException("자기 자신을 잠그거나 권한을 바꿀 수 없습니다.");
        }
        boolean newPassword = dto.getPassword() != null && !dto.getPassword().isBlank();
        if (newPassword) AccountRules.checkPassword(dto.getPassword());
        // 잠금·권한·비밀번호가 바뀌면 지금 로그인된 기기를 모두 끊는다
        if (newPassword || Boolean.TRUE.equals(dto.getIsLock()) && !Boolean.TRUE.equals(entity.getIsLock())
                || dto.getRoleType() != null && dto.getRoleType() != entity.getRoleType()) {
            jwtService.removeRefreshUser(entity.getUsername());
        }

        // 비밀번호 재설정 (입력된 경우)
        if (dto.getPassword() != null && !dto.getPassword().isBlank()) {
            // 관리자는 현재 비밀번호 확인 없이 재설정 가능
            UserRequestDTO updateDto = new UserRequestDTO();
            updateDto.setPassword(passwordEncoder.encode(dto.getPassword()));
            updateDto.setNickname(entity.getNickname());
            updateDto.setEmail(entity.getEmail());
            entity.updateUser(updateDto);
        }

        // 잠금 상태 변경
        if (dto.getIsLock() != null) {
            entity.updateLockStatus(dto.getIsLock());
        }

        // 권한 변경
        if (dto.getRoleType() != null) {
            entity.updateRoleType(dto.getRoleType());
        }

        return userRepository.save(entity).getId();
    }

    /**
     * 관리자 전용: 회원 삭제
     */
    @Transactional
    public void deleteUserByAdmin(Long id) {
        checkAdminRole();

        UserEntity entity = userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("해당 회원을 찾을 수 없습니다. ID: " + id));

        // 자기 자신은 삭제 불가
        String currentUsername = SecurityContextHolder.getContext().getAuthentication().getName();
        if (entity.getUsername().equals(currentUsername)) {
            throw new IllegalArgumentException("자기 자신은 삭제할 수 없습니다.");
        }

        // Refresh 토큰 제거
        jwtService.removeRefreshUser(entity.getUsername());

        memberDataCleaner.clean(entity);

        // 회원 삭제 (cascade로 연관 데이터 모두 삭제)
        userRepository.delete(entity);
    }

}
