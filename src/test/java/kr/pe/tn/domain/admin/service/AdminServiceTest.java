package kr.pe.tn.domain.admin.service;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 관리자 대시보드 (실제 DB, 시험 뒤 되돌림) */
@SpringBootTest
@Transactional
class AdminServiceTest {

    @Autowired AdminService adminService;

    @Test
    void systemStatus() {
        Map<String, Object> s = adminService.system();
        assertEquals(Boolean.TRUE, s.get("dbOk"));
        assertTrue((Long) s.get("heapMax") > 0);
        assertTrue((Long) s.get("diskTotal") > 0);
        assertEquals(6, ((List<?>) s.get("rooms")).size());
    }

    @Test
    void noticeSaveAndValidate() {
        AdminService.Notice n = adminService.saveNotice("  오늘 밤 12시 점검  ", "warn", true);
        assertEquals("오늘 밤 12시 점검", n.message());
        assertEquals("warn", n.level());
        assertTrue(n.active());
        assertEquals("info", adminService.saveNotice("안내", "anything", true).level());
        assertFalse(adminService.saveNotice("", "info", false).active());
        assertThrows(IllegalArgumentException.class, () -> adminService.saveNotice(" ", "info", true));
        assertThrows(IllegalArgumentException.class, () -> adminService.saveNotice("가".repeat(301), "info", true));
    }

    @Test
    void recentCommentsLoads() {
        List<AdminService.RecentComment> list = adminService.recentComments(5);
        assertTrue(list.size() <= 5);
    }
}
