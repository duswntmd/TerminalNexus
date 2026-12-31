package kr.pe.tn.handler;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import kr.pe.tn.domain.jwt.service.JwtService;
import kr.pe.tn.util.JWTUtil;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;

@Component
@Qualifier("SocialSuccessHandler")
public class SocialSuccessHandler implements AuthenticationSuccessHandler {

    private final JwtService jwtService;
    private final String redirectUrl;

    // 성공 뒤 보낼 화면 (application.properties app.social.redirect, 기본 같은 사이트 /cookie)
    public SocialSuccessHandler(JwtService jwtService, @Value("${app.social.redirect:/cookie}") String redirectUrl) {
        this.jwtService = jwtService;
        this.redirectUrl = redirectUrl;
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response, Authentication authentication) throws IOException, ServletException {

        // username, role
        String username =  authentication.getName();
        String role = authentication.getAuthorities().iterator().next().getAuthority();

        // JWT(Refresh) 발급
        String refreshToken = JWTUtil.createJWT(username, "ROLE_" + role, false);

        // 발급한 Refresh DB 테이블 저장 (Refresh whitelist)
        jwtService.addRefresh(username, refreshToken);

        // 응답
        Cookie refreshCookie = new Cookie("refreshToken", refreshToken);
        refreshCookie.setHttpOnly(true);
        refreshCookie.setSecure(request.isSecure());
        refreshCookie.setPath("/");
        refreshCookie.setMaxAge(10); // 10초 (프론트에서 발급 후 바로 헤더 전환 로직 진행 예정)

        // 이후 인증은 JWT 로만 한다. 로그인 과정에 쓴 세션을 남기면 로그아웃해도 세션으로 로그인된 상태가 이어진다
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();

        response.addCookie(refreshCookie);
        response.sendRedirect(redirectUrl);
    }

}