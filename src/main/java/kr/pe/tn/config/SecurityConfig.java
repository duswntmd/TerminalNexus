package kr.pe.tn.config;

import jakarta.servlet.http.HttpServletResponse;
import kr.pe.tn.domain.jwt.service.JwtService;
import kr.pe.tn.domain.user.service.UserService;
import kr.pe.tn.domain.user.entity.UserRoleType;
import kr.pe.tn.filter.JWTFilter;
import kr.pe.tn.filter.LoginFilter;
import kr.pe.tn.handler.RefreshTokenLogoutHandler;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.access.hierarchicalroles.RoleHierarchyImpl;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;

import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.authentication.logout.LogoutFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

        private final AuthenticationConfiguration authenticationConfiguration;
        private final AuthenticationSuccessHandler loginSuccessHandler;
        private final AuthenticationSuccessHandler socialSuccessHandler;
        private final JwtService jwtService;
        private final UserService userService;

        public SecurityConfig(
                        AuthenticationConfiguration authenticationConfiguration,
                        @Qualifier("LoginSuccessHandler") AuthenticationSuccessHandler loginSuccessHandler,
                        @Qualifier("SocialSuccessHandler") AuthenticationSuccessHandler socialSuccessHandler,
                        JwtService jwtService,
                        UserService userService) {
                this.authenticationConfiguration = authenticationConfiguration;
                this.loginSuccessHandler = loginSuccessHandler;
                this.socialSuccessHandler = socialSuccessHandler;
                this.jwtService = jwtService;
                this.userService = userService;
        }

        // 커스텀 자체 로그인 필터를 위한 AuthenticationManager Bean 수동 등록
        @Bean
        public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
                return configuration.getAuthenticationManager();
        }

        // 권한 계층
        @Bean
        public RoleHierarchy roleHierarchy() {
                return RoleHierarchyImpl.withRolePrefix("ROLE_")
                                .role(UserRoleType.ADMIN.name()).implies(UserRoleType.USER.name())
                                .build();
        }

        // CORS Bean
        @Bean
        public CorsConfigurationSource corsConfigurationSource() {
                CorsConfiguration configuration = new CorsConfiguration();
                // 로컬 개발 환경과 배포 환경 모두 허용
                configuration.setAllowedOrigins(
                                List.of("http://localhost:5173", "https://tnhub.kr", "https://www.tnhub.kr"));
                configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
                configuration.setAllowedHeaders(List.of("*"));
                configuration.setAllowCredentials(true);
                configuration.setExposedHeaders(List.of("Authorization", "Set-Cookie"));
                configuration.setMaxAge(3600L);

                UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
                source.registerCorsConfiguration("/**", configuration);
                return source;
        }

        @Bean
        public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {

                // CSRF 보안 필터 disable
                http
                                .csrf(AbstractHttpConfigurer::disable);

                // CORS 설정
                http
                                .cors(cors -> cors.configurationSource(corsConfigurationSource()));

                // 기본 로그아웃 필터 + 커스텀 Refresh 토큰 삭제 핸들러 추가
                http
                                .logout(logout -> logout
                                                .addLogoutHandler(new RefreshTokenLogoutHandler(jwtService))
                                                // 화면이 fetch 로 부르므로 다른 주소로 보내지 않고 200 만 준다
                                                .logoutSuccessHandler(new org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler()));

                // 커스텀 필터 추가
                http
                                .addFilterBefore(new JWTFilter(), LogoutFilter.class);

                http
                                .addFilterBefore(
                                                new LoginFilter(authenticationManager(authenticationConfiguration),
                                                                loginSuccessHandler),
                                                UsernamePasswordAuthenticationFilter.class);

                // 세션 필터 설정 (IF_REQUIRED: 필요할 때만 세션 생성)
                // JWT 인증은 유지하면서 조회수 카운팅 등에 세션 사용
                http
                                .sessionManagement(session -> session
                                                .sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED));

                // oauth2 로그인 방식. 구글·네이버 설정은 application.properties 와 환경 변수에서만 읽는다 (비밀값을 코드에 두지 않기)
                http
                                .oauth2Login((oauth2) -> oauth2
                                                .loginPage("/user/loginForm")
                                                .userInfoEndpoint((userInfoEndpointConfig) -> userInfoEndpointConfig
                                                                .userService(userService))
                                                .successHandler(socialSuccessHandler)
                                                // 동의 취소·잠긴 계정 등은 로그인 화면으로 돌려보내 안내
                                                .failureHandler((request, response, e) -> {
                                                        org.slf4j.LoggerFactory.getLogger(SecurityConfig.class).warn("소셜 로그인 실패: {}", e.getMessage());
                                                        response.sendRedirect("/login?error=social");
                                                }));

                // 경로별 인증 및 인가 설정
                http
                                .authorizeHttpRequests((auth) -> auth
                                                .requestMatchers("/", "/css/**", "/js/**", "/images/**", "/fonts/**",
                                                                "/user/**", "/join/**", "/login/**", "/guide/**",
                                                                "/freeboard/**", "/cookie/**",
                                                                "/api/message", "/oauth2/**", "/logout",
                                                                "/jwt/**", "/api/jwt/**", "/api/user/exist/**",
                                                                "/api/display", "/api/download", // 파일 표시/다운로드 (업로드는 로그인 필요)
                                                                "/ws-chat", "/ws-chat/**",
                                                                "/error") // 오류 응답이 401로 가려지지 않도록 허용
                                                .permitAll()
                                                .requestMatchers(HttpMethod.POST, "/api/user").permitAll()
                                                .requestMatchers(HttpMethod.POST, "/api/visit").permitAll() // 방문 통계 기록
                                                .requestMatchers(HttpMethod.GET, "/api/notice").permitAll() // 사이트 공지
                                                .requestMatchers(HttpMethod.GET, "/api/health").permitAll() // 외부 감시용 상태 확인
                                                .requestMatchers(HttpMethod.GET, "/api/freeboard/**").permitAll() // 게시판 읽기는 누구나
                                                .requestMatchers("/api/freeboard/**").authenticated() // 글·댓글 쓰기, 좋아요는 로그인
                                                .requestMatchers(HttpMethod.GET, "/api/donation/public").permitAll()
                                                .requestMatchers(HttpMethod.POST, "/api/donation/webhook").permitAll() // PortOne 웹훅 (상태는 서버가 PortOne 에 다시 확인)
                                                .requestMatchers("/api/donation/**").authenticated()
                                                .requestMatchers(HttpMethod.POST, "/api/fruits").hasRole("ADMIN") // 과일 정보 추가는 관리자만 (AI 답변 재료라 아무나 넣으면 오염됨)
                                                .requestMatchers("/api/fruits/**").authenticated()
                                                .requestMatchers(HttpMethod.GET, "/api/forge/leaderboard").permitAll()
                                                .requestMatchers("/api/forge/**").authenticated()
                                                .requestMatchers(HttpMethod.GET, "/api/typeracer/leaderboard").permitAll()
                                                .requestMatchers("/api/typeracer/**").authenticated()
                                                .requestMatchers("/api/janggi/**").authenticated() // 실시간 온라인 장기 API (로그인 필수!)
                                                .requestMatchers("/api/chess/**").authenticated() // 실시간 온라인 체스 API (장기와 같이 로그인 필수)
                                                .requestMatchers("/api/gostop/**").authenticated() // 온라인 맞고 API (로그인 필수)
                                                .requestMatchers("/api/seotda/**").authenticated() // 실시간 온라인 섯다 API (로그인 필수)
                                                .requestMatchers("/api/omok/**").authenticated() // 실시간 온라인 오목 API (로그인 필수)
                                                .requestMatchers("/api/reversi/**").authenticated() // 실시간 온라인 리버시 API (로그인 필수)
                                                .requestMatchers("/api/checkers/**").authenticated() // 실시간 온라인 체커 API (로그인 필수)
                                                .requestMatchers(HttpMethod.GET, "/api/stock/prices", "/api/stock/market", "/api/stock/ticks/**", "/api/stock/leaderboard", "/api/stock/news", "/api/stock/orderbook/**", "/api/stock/candles/**", "/api/stock/detail/**").permitAll()
                                                .requestMatchers("/api/stock/**").authenticated()
                                                .requestMatchers("/api/lotto/my", "/api/lotto/my/**").authenticated() // 내 번호·알림
                                                .requestMatchers(HttpMethod.GET, "/api/lotto/**").permitAll()
                                                .requestMatchers(HttpMethod.GET, "/api/arc/**").permitAll() // ARC Raiders 실시간 정보 (MetaForge 중계)
                                                .requestMatchers(HttpMethod.GET, "/api/lol/**").permitAll() // LoL 전적 검색 (Riot API 중계)
                                                .requestMatchers(HttpMethod.GET, "/api/cert/exam", "/api/cert/practice").permitAll()
                                                .requestMatchers(HttpMethod.POST, "/api/cert/check", "/api/cert/order/webhook").permitAll()
                                                .requestMatchers("/api/cert/**").authenticated()
                                                .requestMatchers("/api/chat/**").authenticated()
                                                .requestMatchers(HttpMethod.GET, "/api/lyric-quiz/play", "/api/lyric-quiz/stats").permitAll() // 노래 가사 맞히기 문제
                                                .requestMatchers(HttpMethod.POST, "/api/lyric-quiz/*/check").permitAll()
                                                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                                                .anyRequest().authenticated());

                // 미인증 요청은 로그인 페이지 리다이렉트 대신 401 응답 (프론트에서 토큰 재발급/로그인 이동 처리)
                http
                                .exceptionHandling(ex -> ex
                                                .authenticationEntryPoint((request, response, authException) -> {
                                                        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                                                        response.setContentType("application/json;charset=UTF-8");
                                                        response.getWriter().write("{\"error\":\"로그인이 필요합니다.\"}");
                                                }));

                return http.build();
        }
}
