package kr.pe.tn.filter;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class LoginAttemptGuardTest {

    static class MovableClock extends Clock {
        Instant now = Instant.parse("2026-12-26T00:00:00Z");
        @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
        void plus(Duration d) { now = now.plus(d); }
    }

    @Test
    void locksAfterTenFailuresAndUnlocksLater() {
        MovableClock clock = new MovableClock();
        LoginAttemptGuard g = new LoginAttemptGuard(clock);
        for (int i = 0; i < 9; i++) g.fail("Alice");
        assertEquals(0, g.lockedSeconds("alice"), "9번까지는 잠기지 않는다");
        g.fail("alice ");
        assertTrue(g.lockedSeconds("ALICE") > 800, "10번째에 잠기고 대소문자·공백 무시");
        assertEquals(0, g.lockedSeconds("bob"), "다른 아이디는 영향 없음");
        clock.plus(Duration.ofMinutes(16));
        assertEquals(0, g.lockedSeconds("alice"), "15분 뒤 풀림");
        g.fail("alice");
        assertEquals(0, g.lockedSeconds("alice"), "풀린 뒤 한 번 틀린 것으로 다시 잠기지 않음");
    }

    @Test
    void oldFailuresExpireAndSuccessClears() {
        MovableClock clock = new MovableClock();
        LoginAttemptGuard g = new LoginAttemptGuard(clock);
        for (int i = 0; i < 9; i++) g.fail("carol");
        clock.plus(Duration.ofMinutes(20));
        g.fail("carol");
        assertEquals(0, g.lockedSeconds("carol"), "창이 지난 실패는 다시 센다");
        for (int i = 0; i < 8; i++) g.fail("carol");
        g.success("carol");
        g.fail("carol");
        assertEquals(0, g.lockedSeconds("carol"), "성공하면 기록이 지워진다");
    }
}
