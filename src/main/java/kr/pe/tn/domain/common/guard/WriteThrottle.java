package kr.pe.tn.domain.common.guard;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 계정별 글쓰기 속도 제한 (메모리). nginx 의 IP 단위 제한과 별개로, 한 계정이 스크립트로 글·댓글을 쏟아내는 것을 막는다.
 * 서버를 다시 띄우면 초기화되며, 그래도 되는 정도의 방어다.
 */
@Component
public class WriteThrottle {

    public enum Kind {
        POST(30, 20, "글"),
        COMMENT(5, 120, "댓글"),
        CHAT(1, 600, "채팅"),
        UPLOAD(3, 60, "파일 올리기");

        final int minGapSec;
        final int perHour;
        final String label;

        Kind(int minGapSec, int perHour, String label) {
            this.minGapSec = minGapSec;
            this.perHour = perHour;
            this.label = label;
        }
    }

    static final int MAX_KEYS = 20000;
    private static final long HOUR_MS = 3_600_000L;

    private final Clock clock;
    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

    public WriteThrottle() {
        this(Clock.systemUTC());
    }

    WriteThrottle(Clock clock) {
        this.clock = clock;
    }

    /** 허용되면 기록하고 넘어가고, 너무 빠르면 TooManyWritesException */
    public void check(String username, Kind kind) {
        if (username == null) return;
        long now = clock.millis();
        if (hits.size() > MAX_KEYS) hits.entrySet().removeIf(e -> e.getValue().isEmpty() || now - e.getValue().peekLast() > HOUR_MS);
        Deque<Long> q = hits.computeIfAbsent(kind.name() + ":" + username.trim().toLowerCase(), k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && now - q.peekFirst() >= HOUR_MS) q.pollFirst();
            if (!q.isEmpty()) {
                long gap = (now - q.peekLast()) / 1000;
                if (gap < kind.minGapSec) {
                    throw new TooManyWritesException(kind.minGapSec - gap, kind.label + topic(kind.label) + kind.minGapSec + "초에 한 번 할 수 있어요.");
                }
            }
            if (q.size() >= kind.perHour) {
                long wait = Math.max(1, (HOUR_MS - (now - q.peekFirst())) / 1000);
                throw new TooManyWritesException(wait, kind.label + topic(kind.label) + "한 시간에 " + kind.perHour + "번까지 할 수 있어요. " + ((wait + 59) / 60) + "분 뒤에 다시 해 주세요.");
            }
            q.addLast(now);
        }
    }

    /** 마지막 글자 받침에 맞는 조사 (글은, 파일 올리기는) */
    static String topic(String word) {
        char c = word.charAt(word.length() - 1);
        if (c < 0xAC00 || c > 0xD7A3) return "은 ";
        return (c - 0xAC00) % 28 == 0 ? "는 " : "은 ";
    }

    public static class TooManyWritesException extends RuntimeException {
        private final long retryAfterSeconds;

        public TooManyWritesException(long retryAfterSeconds, String message) {
            super(message);
            this.retryAfterSeconds = Math.max(1, retryAfterSeconds);
        }

        public long getRetryAfterSeconds() {
            return retryAfterSeconds;
        }
    }
}
