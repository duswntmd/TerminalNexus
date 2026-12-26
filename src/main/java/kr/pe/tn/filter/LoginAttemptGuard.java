package kr.pe.tn.filter;

import java.time.Clock;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 계정별 로그인 실패 제한 (메모리). nginx 는 IP 마다 막지만, 여러 IP 로 한 계정을 두드리는 것은 여기서 막는다.
 * 창(WINDOW) 안에서 MAX_FAILS 번 틀리면 LOCK 동안 그 아이디의 로그인을 받지 않는다. 성공하면 기록을 지운다.
 * 서버를 다시 켜면 기록이 사라지는 것은 일부러 둔 것이다 (DB·자동 작업 없이 가볍게).
 */
public class LoginAttemptGuard {

    static final int MAX_FAILS = 10;
    static final long WINDOW_MS = 15 * 60_000L;
    static final long LOCK_MS = 15 * 60_000L;
    private static final int MAX_KEYS = 50_000; // 아무 아이디나 넣어 메모리를 채우는 것 방지

    private record Entry(int fails, long firstAt, long lockedUntil) { }

    private final ConcurrentHashMap<String, Entry> map = new ConcurrentHashMap<>();
    private final Clock clock;

    public LoginAttemptGuard() { this(Clock.systemUTC()); }

    LoginAttemptGuard(Clock clock) { this.clock = clock; }

    private static String key(String username) {
        return username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
    }

    /** 잠겨 있으면 남은 초, 아니면 0 */
    public long lockedSeconds(String username) {
        Entry e = map.get(key(username));
        if (e == null) return 0;
        long left = e.lockedUntil() - clock.millis();
        return left > 0 ? (left + 999) / 1000 : 0;
    }

    public void fail(String username) {
        String k = key(username);
        if (k.isEmpty()) return;
        long now = clock.millis();
        if (map.size() >= MAX_KEYS && !map.containsKey(k)) prune(now);
        map.compute(k, (kk, e) -> {
            if (e == null || now - e.firstAt() > WINDOW_MS && e.lockedUntil() <= now) return new Entry(1, now, 0);
            int fails = e.fails() + 1;
            long until = fails >= MAX_FAILS ? now + LOCK_MS : e.lockedUntil();
            return new Entry(fails >= MAX_FAILS ? 0 : fails, fails >= MAX_FAILS ? now : e.firstAt(), until);
        });
    }

    public void success(String username) {
        map.remove(key(username));
    }

    private void prune(long now) {
        map.entrySet().removeIf((x) -> x.getValue().lockedUntil() <= now && now - x.getValue().firstAt() > WINDOW_MS);
        if (map.size() >= MAX_KEYS) map.clear();
    }
}
