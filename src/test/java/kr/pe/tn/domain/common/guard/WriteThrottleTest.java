package kr.pe.tn.domain.common.guard;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 계정별 글쓰기 속도 제한 */
class WriteThrottleTest {

    static class MovableClock extends Clock {
        long ms = 1_000_000_000L;
        @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return Instant.ofEpochMilli(ms); }
        @Override public long millis() { return ms; }
    }

    @Test
    void minimumGapBetweenPosts() {
        MovableClock c = new MovableClock();
        WriteThrottle w = new WriteThrottle(c);
        w.check("alice", WriteThrottle.Kind.POST);
        WriteThrottle.TooManyWritesException e = assertThrows(WriteThrottle.TooManyWritesException.class, () -> w.check("alice", WriteThrottle.Kind.POST));
        assertTrue(e.getRetryAfterSeconds() > 0 && e.getRetryAfterSeconds() <= 30);
        assertDoesNotThrow(() -> w.check("bob", WriteThrottle.Kind.POST), "다른 계정은 따로 셈");
        assertDoesNotThrow(() -> w.check("alice", WriteThrottle.Kind.COMMENT), "글과 댓글은 따로 셈");
        c.ms += 30_000;
        assertDoesNotThrow(() -> w.check("ALICE ", WriteThrottle.Kind.POST), "30초 뒤에는 됨 (대소문자·공백 무시)");
    }

    @Test
    void hourlyCap() {
        MovableClock c = new MovableClock();
        WriteThrottle w = new WriteThrottle(c);
        for (int i = 0; i < 120; i++) { w.check("bot", WriteThrottle.Kind.COMMENT); c.ms += 5_000; }
        WriteThrottle.TooManyWritesException e = assertThrows(WriteThrottle.TooManyWritesException.class, () -> w.check("bot", WriteThrottle.Kind.COMMENT));
        assertTrue(e.getMessage().contains("댓글은 한 시간에 120번"), e.getMessage());
        c.ms += 3_600_000;
        assertDoesNotThrow(() -> w.check("bot", WriteThrottle.Kind.COMMENT), "한 시간 지나면 다시 됨");
    }

    @Test
    void uploadMessageUsesRightParticle() {
        MovableClock c = new MovableClock();
        WriteThrottle w = new WriteThrottle(c);
        w.check("alice", WriteThrottle.Kind.UPLOAD);
        WriteThrottle.TooManyWritesException e = assertThrows(WriteThrottle.TooManyWritesException.class, () -> w.check("alice", WriteThrottle.Kind.UPLOAD));
        assertTrue(e.getMessage().startsWith("파일 올리기는 3초에"), e.getMessage());
        assertTrue(WriteThrottle.topic("글").equals("은 ") && WriteThrottle.topic("채팅").equals("은 ") && WriteThrottle.topic("올리기").equals("는 "));
    }

    @Test
    void nullUserIsIgnored() {
        assertDoesNotThrow(() -> new WriteThrottle().check(null, WriteThrottle.Kind.POST));
    }
}
