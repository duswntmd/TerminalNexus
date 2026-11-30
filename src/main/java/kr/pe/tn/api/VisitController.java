package kr.pe.tn.api;

import jakarta.servlet.http.HttpServletRequest;
import kr.pe.tn.domain.freeboard.repository.FreeBoardCommentRepository;
import kr.pe.tn.domain.freeboard.repository.FreeBoardRepository;
import kr.pe.tn.domain.user.repository.UserRepository;
import kr.pe.tn.domain.visit.service.VisitService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * 방문 통계
 * - POST /api/visit : 화면이 페이지를 열 때마다 보냄 (로그인 불필요)
 * - GET /api/admin/stats : 관리자 대시보드 숫자 (관리자만, SecurityConfig 의 /api/admin/**)
 */
@RestController
@RequiredArgsConstructor
public class VisitController {

    private final VisitService visitService;
    private final UserRepository userRepository;
    private final FreeBoardRepository freeBoardRepository;
    private final FreeBoardCommentRepository commentRepository;

    /** nginx 가 X-Real-IP 에 실제 접속 주소를 넣어 준다 (사용자가 보낸 값은 nginx 가 덮어씀) */
    private static String clientIp(HttpServletRequest req) {
        String ip = req.getHeader("X-Real-IP");
        return ip != null && !ip.isBlank() ? ip.strip() : req.getRemoteAddr();
    }

    @PostMapping("/api/visit")
    public ResponseEntity<Void> visit(@RequestBody(required = false) Map<String, String> body, HttpServletRequest req) {
        String path = body == null ? null : body.get("path");
        visitService.record(path, clientIp(req), req.getHeader("User-Agent"));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/admin/stats")
    public Map<String, Object> stats() {
        return Map.of(
                "visits", visitService.stats(),
                "totals", Map.of("users", userRepository.count(), "posts", freeBoardRepository.count(), "comments", commentRepository.count()));
    }
}
