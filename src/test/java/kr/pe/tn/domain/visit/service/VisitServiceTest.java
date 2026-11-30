package kr.pe.tn.domain.visit.service;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 방문 통계: 경로 다듬기·로봇 거르기·실제 DB 집계 (DB 변경은 시험 뒤 되돌림) */
@SpringBootTest
@Transactional
class VisitServiceTest {

    private static final String CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
    private static final String PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";

    @Autowired
    VisitService visitService;

    @Test
    void normalizesPaths() {
        assertEquals("/play/omok", VisitService.normalizePath("/play/omok?mode=online#x"));
        assertEquals("/rules", VisitService.normalizePath("/rules/"));
        assertEquals("/", VisitService.normalizePath("/"));
        assertNull(VisitService.normalizePath("/admin"));
        assertNull(VisitService.normalizePath("/admin/users"));
        assertNull(VisitService.normalizePath("http://evil.example/x"));
        assertNull(VisitService.normalizePath("/<script>"));
        assertNull(VisitService.normalizePath("/" + "a".repeat(200)));
        assertNull(VisitService.normalizePath(null));
    }

    @Test
    void filtersBots() {
        assertTrue(VisitService.isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"));
        assertTrue(VisitService.isBot("Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd) NaverBot"));
        assertTrue(VisitService.isBot("curl/8.4.0"));
        assertTrue(VisitService.isBot(""));
        assertTrue(VisitService.isBot(null));
        assertFalse(VisitService.isBot(CHROME));
        assertFalse(VisitService.isBot(PHONE));
    }

    @Test
    void hashChangesByDayAndPerson() {
        LocalDate d = LocalDate.of(2026, 11, 30);
        String a = visitService.visitorHash(d, "1.2.3.4", CHROME);
        assertEquals(a, visitService.visitorHash(d, "1.2.3.4", CHROME));
        assertNotEquals(a, visitService.visitorHash(d.plusDays(1), "1.2.3.4", CHROME));
        assertNotEquals(a, visitService.visitorHash(d, "1.2.3.5", CHROME));
        assertFalse(a.contains("1.2.3.4"));
    }

    @Test
    void countsVisitorsAndViews() {
        VisitService.Stats before = visitService.stats();
        visitService.record("/play/omok", "10.0.0.1", CHROME);
        visitService.record("/play/omok?mode=ai", "10.0.0.1", CHROME); // 같은 사람, 같은 페이지
        visitService.record("/rules", "10.0.0.1", CHROME);
        visitService.record("/play/omok", "10.0.0.2", PHONE); // 다른 사람
        visitService.record("/play/omok", "10.0.0.3", "Googlebot/2.1"); // 로봇: 안 셈
        visitService.record("/admin", "10.0.0.4", CHROME); // 관리자 화면: 안 셈
        VisitService.Stats after = visitService.stats();

        assertEquals(before.today() + 2, after.today(), "오늘 방문자 2명 늘어남");
        assertEquals(before.todayViews() + 4, after.todayViews(), "오늘 조회 4번 늘어남");
        assertEquals(30, after.daily().size());
        assertEquals(LocalDate.now(VisitService.KST).toString(), after.daily().get(29).day());
        long omokBefore = before.topToday().stream().filter(p -> p.path().equals("/play/omok")).mapToLong(VisitService.Page::views).sum();
        long omokAfter = after.topToday().stream().filter(p -> p.path().equals("/play/omok")).mapToLong(VisitService.Page::views).sum();
        assertEquals(omokBefore + 3, omokAfter);
    }
}
