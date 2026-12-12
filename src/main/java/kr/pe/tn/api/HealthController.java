package kr.pe.tn.api;

import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 상태 확인 (외부 감시 서비스용, 로그인 불필요)
 * - 서버와 DB가 살아 있으면 200 {"status":"UP"}, DB가 안 되면 503 {"status":"DB_DOWN"}
 * - 공개 주소라서 버전·메모리 같은 내부 정보는 넣지 않는다
 */
@RestController
@RequiredArgsConstructor
public class HealthController {

    private final JdbcTemplate jdbc;

    @GetMapping("/api/health")
    public ResponseEntity<Map<String, String>> health() {
        boolean dbUp;
        try {
            Integer one = jdbc.queryForObject("SELECT 1", Integer.class);
            dbUp = one != null && one == 1;
        } catch (Exception e) {
            dbUp = false;
        }
        return ResponseEntity.status(dbUp ? 200 : 503)
                .cacheControl(CacheControl.noStore())
                .body(Map.of("status", dbUp ? "UP" : "DB_DOWN"));
    }
}
