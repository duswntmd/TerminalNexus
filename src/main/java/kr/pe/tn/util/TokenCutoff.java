package kr.pe.tn.util;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 회원별 토큰 무효 시각 (메모리). 액세스 토큰은 1시간 동안 DB 를 보지 않고 통하므로,
 * 잠금·탈퇴·비밀번호 변경·권한 변경 뒤에도 옛 토큰이 쓰이지 않게 그 전에 만든 토큰을 거절한다.
 * 서버를 다시 켜면 기록이 사라지지만 리프레시 토큰은 DB 에서 지우므로 남는 틈은 길어야 1시간이다.
 */
final class TokenCutoff {

    private static final long KEEP_MS = 7L * 24 * 3600 * 1000 + 60_000; // 리프레시 토큰 수명보다 조금 길게
    private static final Map<String, Long> CUT = new ConcurrentHashMap<>();

    private TokenCutoff() {}

    static void mark(String username) {
        long now = System.currentTimeMillis();
        CUT.values().removeIf((t) -> now - t > KEEP_MS);
        CUT.put(username, now);
    }

    /** issuedAt 은 초 단위로 잘려 있다. 같은 초에 새로 로그인한 토큰을 막지 않도록 초끼리 비교한다 */
    static boolean rejects(String username, long issuedAtMs) {
        Long cut = username == null ? null : CUT.get(username);
        return cut != null && issuedAtMs / 1000 < cut / 1000;
    }
}
