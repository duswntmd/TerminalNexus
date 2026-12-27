package kr.pe.tn.domain.visit.service;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 방문 기록 부풀리기 막기: 1분 조회 수, 주소별 하루 새 방문자 수, 하루 새 경로 수 */
class VisitGuardTest {

    private static final LocalDate DAY = LocalDate.of(2026, 12, 27);

    @Test
    void limitsViewsPerMinutePerAddress() {
        VisitGuard g = new VisitGuard();
        for (int i = 0; i < VisitGuard.VIEWS_PER_MIN; i++) assertTrue(g.allowView("a", 100, DAY));
        assertFalse(g.allowView("a", 100, DAY), "한 주소에서 1분에 너무 많이 보내면 안 셈");
        assertTrue(g.allowView("b", 100, DAY), "다른 주소는 따로 셈");
        assertTrue(g.allowView("a", 101, DAY), "다음 분에는 다시 셈");
    }

    @Test
    void limitsNewVisitorsPerAddressPerDay() {
        VisitGuard g = new VisitGuard();
        for (int i = 0; i < VisitGuard.VISITORS_PER_IP_DAY; i++) assertTrue(g.allowVisitor("a", "ua" + i, DAY));
        assertFalse(g.allowVisitor("a", "ua-new", DAY), "브라우저 정보만 바꿔 방문자를 늘릴 수 없음");
        assertTrue(g.allowVisitor("a", "ua0", DAY), "이미 센 사람은 계속 통과 (DB 쪽에서 중복은 안 셈)");
        assertTrue(g.allowVisitor("b", "other", DAY), "다른 주소는 따로 셈");
        assertTrue(g.allowVisitor("a", "ua-new", DAY.plusDays(1)), "날짜가 바뀌면 다시 셈");
    }

    @Test
    void capsDistinctPathsPerDay() {
        VisitGuard g = new VisitGuard();
        for (int i = 0; i < VisitGuard.PATHS_PER_DAY; i++) assertEquals("/p" + i, g.pathFor("/p" + i, DAY));
        assertEquals(VisitGuard.OTHER, g.pathFor("/new-random", DAY), "넘치면 한 줄에 모음");
        assertEquals("/p0", g.pathFor("/p0", DAY), "이미 있는 경로는 그대로");
        assertEquals("/new-random", g.pathFor("/new-random", DAY.plusDays(1)), "다음 날에는 다시 기록");
        assertEquals(VisitGuard.OTHER, VisitService.normalizePath(VisitGuard.OTHER), "모음 경로도 기록 가능한 모양");
    }
}
