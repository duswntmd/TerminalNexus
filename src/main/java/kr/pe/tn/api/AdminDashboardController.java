package kr.pe.tn.api;

import kr.pe.tn.domain.admin.service.AdminService;
import kr.pe.tn.domain.learn.LearnProgressRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * 관리자 대시보드 (/api/admin/** 는 SecurityConfig 에서 관리자만)
 * 공지 조회(/api/notice)만 누구나 읽을 수 있다.
 */
@RestController
@RequiredArgsConstructor
public class AdminDashboardController {

    private final AdminService adminService;
    private final LearnProgressRepository learnProgressRepository;

    /** 학습 기록을 계정에 저장한 회원 수, 7일 안에 저장한 회원 수 */
    @GetMapping("/api/admin/learn-stats")
    public Map<String, Long> learnStats() {
        return Map.of("users", learnProgressRepository.count(),
                "activeWeek", learnProgressRepository.countByUpdatedAtAfter(LocalDateTime.now().minusDays(7)));
    }

    @GetMapping("/api/admin/system")
    public Map<String, Object> system() {
        return adminService.system();
    }

    @GetMapping("/api/admin/comments/recent")
    public List<AdminService.RecentComment> recentComments(@RequestParam(defaultValue = "30") int size) {
        return adminService.recentComments(Math.max(1, Math.min(size, 100)));
    }

    @GetMapping("/api/admin/notice")
    public AdminService.Notice adminNotice() {
        return adminService.notice();
    }

    @PutMapping("/api/admin/notice")
    public AdminService.Notice saveNotice(@RequestBody Map<String, Object> body) {
        return adminService.saveNotice((String) body.get("message"), (String) body.get("level"), Boolean.TRUE.equals(body.get("active")));
    }

    /** 사이트 공지 (켜져 있을 때만 내용, 없으면 204) */
    @GetMapping("/api/notice")
    public ResponseEntity<AdminService.Notice> notice() {
        AdminService.Notice n = adminService.notice();
        return n.active() ? ResponseEntity.ok(n) : ResponseEntity.noContent().build();
    }
}
