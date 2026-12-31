package kr.pe.tn.util;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.Date;

public class JWTUtil {

    private static final SecretKey secretKey;
    private static final Long accessTokenExpiresIn;
    private static final Long refreshTokenExpiresIn;

    static  {
        // 비밀키는 환경변수 JWT_SECRET(32바이트 이상)으로 주입
        // 미설정 시 기동마다 랜덤 키 생성 → 재시작하면 기존 토큰은 모두 무효화됨
        String secretKeyString = System.getenv("JWT_SECRET");
        if (secretKeyString != null && secretKeyString.getBytes(StandardCharsets.UTF_8).length >= 32) {
            secretKey = new SecretKeySpec(secretKeyString.getBytes(StandardCharsets.UTF_8), Jwts.SIG.HS256.key().build().getAlgorithm());
        } else {
            System.err.println("[JWTUtil] JWT_SECRET 환경변수가 없거나 32바이트 미만입니다. 임시 랜덤 키를 사용합니다.");
            secretKey = Jwts.SIG.HS256.key().build();
        }

        accessTokenExpiresIn = 3600L * 1000; // 1시간
        refreshTokenExpiresIn = 604800L * 1000; // 7일
    }

    // JWT 클레임 username 파싱
    public static String getUsername(String token) {
        return Jwts.parser().verifyWith(secretKey).build().parseSignedClaims(token).getPayload().get("sub", String.class);
    }

    // JWT 클레임 role 파싱
    public static String getRole(String token) {
        return Jwts.parser().verifyWith(secretKey).build().parseSignedClaims(token).getPayload().get("role", String.class);
    }

    // JWT 유효 여부 (위조, 시간, Access/Refresh 여부)
    public static Boolean isValid(String token, Boolean isAccess) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(secretKey)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();

            String type = claims.get("type", String.class);
            if (type == null) return false;

            if (isAccess && !type.equals("access")) return false;
            if (!isAccess && !type.equals("refresh")) return false;
            if (TokenCutoff.rejects(claims.getSubject(), claims.getIssuedAt() == null ? 0 : claims.getIssuedAt().getTime())) return false;

            return true;

        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }

    /** 이 회원에게 지금까지 내준 토큰을 모두 못 쓰게 한다 (잠금·탈퇴·비밀번호 변경·권한 변경) */
    public static void revokeAll(String username) {
        TokenCutoff.mark(username);
    }

    // JWT(Access/Refresh) 생성
    public static String createJWT(String username, String role, Boolean isAccess) {

        long now = System.currentTimeMillis();
        long expiry = isAccess ? accessTokenExpiresIn : refreshTokenExpiresIn;
        String type = isAccess ? "access" : "refresh";

        return Jwts.builder()
                .id(java.util.UUID.randomUUID().toString()) // 같은 초에 두 번 로그인해도 토큰이 겹치지 않게
                .claim("sub", username)
                .claim("role", role)
                .claim("type", type)
                .issuedAt(new Date(now))
                .expiration(new Date(now + expiry))
                .signWith(secretKey)
                .compact();
    }

}
