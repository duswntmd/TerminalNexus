package kr.pe.tn.api;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import kr.pe.tn.domain.jwt.dto.JWTResponseDTO;
import kr.pe.tn.domain.jwt.dto.RefreshRequestDTO;
import kr.pe.tn.domain.jwt.service.JwtService;
import org.springframework.http.MediaType;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class JwtController {

    private final JwtService jwtService;

    public JwtController(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    // nginx 는 /api/ 만 백엔드로 넘기고 화면도 /api/jwt/... 로 부른다. /jwt/... 는 예전 주소
    // 소셜 로그인 쿠키 방식의 Refresh 토큰 헤더 방식으로 교환
    @PostMapping(value = {"/api/jwt/exchange", "/jwt/exchange"}, consumes = MediaType.APPLICATION_JSON_VALUE)
    public JWTResponseDTO jwtExchangeApi(
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        return jwtService.cookie2Header(request, response);
    }

    // Refresh 토큰으로 Access 토큰 재발급 (Rotate 포함)
    @PostMapping(value = {"/api/jwt/refresh", "/jwt/refresh"}, consumes = MediaType.APPLICATION_JSON_VALUE)
    public JWTResponseDTO jwtRefreshApi(
            @Validated @RequestBody RefreshRequestDTO dto
    ) {
        return jwtService.refreshRotate(dto);
    }

}
