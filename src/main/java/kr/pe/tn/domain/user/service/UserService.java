package kr.pe.tn.domain.user.service;

import kr.pe.tn.domain.jwt.service.JwtService;
import kr.pe.tn.domain.user.dto.CustomOAuth2User;
import kr.pe.tn.domain.user.dto.UserRequestDTO;
import kr.pe.tn.domain.user.dto.UserResponseDTO;
import kr.pe.tn.domain.user.entity.SocialProviderType;
import kr.pe.tn.domain.user.entity.UserEntity;
import kr.pe.tn.domain.user.entity.UserRoleType;
import kr.pe.tn.domain.user.repository.UserRepository;
import kr.pe.tn.domain.learn.LearnProgressRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.GrantedAuthority;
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
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class UserService extends DefaultOAuth2UserService implements UserDetailsService {

    private final PasswordEncoder passwordEncoder;
    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final LearnProgressRepository learnProgressRepository;

    public UserService(PasswordEncoder passwordEncoder, UserRepository userRepository, JwtService jwtService,
                       LearnProgressRepository learnProgressRepository) {
        this.passwordEncoder = passwordEncoder;
        this.userRepository = userRepository;
        this.jwtService = jwtService;
        this.learnProgressRepository = learnProgressRepository;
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
        UserEntity entity = userRepository.findByUsernameAndIsLockAndIsSocial(dto.getUsername(), false, false)
                .orElseThrow(() -> new UsernameNotFoundException(dto.getUsername()));

        // 닉네임을 바꿀 때만 규칙 확인 (예전 규칙으로 만든 닉네임은 그대로 둠)
        if (!entity.getNickname().equals(dto.getNickname())) dto.setNickname(AccountRules.cleanNickname(dto.getNickname()));
        AccountRules.checkEmail(dto.getEmail());

        // 닉네임 중복 확인 (기존 닉네임과 다를 경우에만)
        if (!entity.getNickname().equals(dto.getNickname()) && userRepository.existsByNickname(dto.getNickname())) {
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

        // 학습 기록은 FK 없이 user_id 만 두므로 직접 지운다
        learnProgressRepository.deleteByUserId(user.getId());

        // 유저 제거 (cascade로 연관 데이터 모두 삭제)
        userRepository.delete(user);

        // Refresh 토큰 제거
        jwtService.removeRefreshUser(dto.getUsername());
    }

    // 소셜 로그인 (매 로그인시 : 신규 = 가입, 기존 = 업데이트)
    @Override
    public OAuth2User loadUser(OAuth2UserRequest userRequest) throws OAuth2AuthenticationException {

        // 부모 메소드 호출
        OAuth2User oAuth2User = super.loadUser(userRequest);

        // 데이터
        Map<String, Object> attributes;
        List<GrantedAuthority> authorities;

        String username;
        String role = UserRoleType.USER.name();
        String email;
        String nickname;

        // provider 제공자별 데이터 획득
        String registrationId = userRequest.getClientRegistration().getRegistrationId().toUpperCase();
        if (registrationId.equals(SocialProviderType.NAVER.name())) {

            attributes = (Map<String, Object>) oAuth2User.getAttributes().get("response");
            username = registrationId + "_" + attributes.get("id");
            email = attributes.get("email").toString();
            nickname = attributes.get("nickname").toString();

        } else if (registrationId.equals(SocialProviderType.GOOGLE.name())) {

            attributes = (Map<String, Object>) oAuth2User.getAttributes();
            username = registrationId + "_" + attributes.get("sub");
            email = attributes.get("email").toString();
            nickname = attributes.get("name").toString();

        } else {
            throw new OAuth2AuthenticationException("지원하지 않는 소셜 로그인입니다.");
        }

        // 데이터베이스 조회 -> 존재하면 업데이트, 없으면 신규 가입
        Optional<UserEntity> entity = userRepository.findByUsernameAndIsSocial(username, true);
        if (entity.isPresent()) {
            // role 조회
            role = entity.get().getRoleType().name();

            // 기존 유저 업데이트
            UserRequestDTO dto = new UserRequestDTO();
            dto.setNickname(nickname);
            dto.setEmail(email);
            entity.get().updateUser(dto);

            userRepository.save(entity.get());
        } else {
            // 신규 유저 추가

            // 닉네임 중복 처리
            String newNickname = nickname;
            java.util.Random random = new java.util.Random();
            while (userRepository.existsByNickname(newNickname)) {
                newNickname = nickname + "_" + (1000 + random.nextInt(9000));
            }

            UserEntity newUserEntity = UserEntity.builder()
                    .username(username)
                    .password("")
                    .isLock(false)
                    .isSocial(true)
                    .socialProviderType(SocialProviderType.valueOf(registrationId))
                    .roleType(UserRoleType.USER)
                    .nickname(newNickname)
                    .email(email)
                    .build();

            userRepository.save(newUserEntity);
        }

        authorities = List.of(new SimpleGrantedAuthority(role));

        return new CustomOAuth2User(attributes, authorities, username);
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
        if (dto.getNickname() != null && !entity.getNickname().equals(dto.getNickname())) {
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

        learnProgressRepository.deleteByUserId(entity.getId());

        // 회원 삭제 (cascade로 연관 데이터 모두 삭제)
        userRepository.delete(entity);
    }

}
