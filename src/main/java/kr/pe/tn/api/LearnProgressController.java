package kr.pe.tn.api;

import kr.pe.tn.domain.learn.LearnProgressEntity;
import kr.pe.tn.domain.learn.LearnProgressService;
import kr.pe.tn.domain.user.entity.UserEntity;
import kr.pe.tn.domain.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.Map;

/**
 * 내 학습 기록 동기화 (로그인 필요, SecurityConfig 의 anyRequest().authenticated())
 * GET 저장된 기록, 없으면 204 / PUT {data: "JSON 문자열"} 통째로 바꾼다 — 합치기는 브라우저가 한다
 */
@RestController
@RequestMapping("/api/learn/progress")
@RequiredArgsConstructor
public class LearnProgressController {

    private final LearnProgressService service;
    private final UserRepository userRepository;

    private Long userId(Principal principal) {
        if (principal == null) throw new IllegalStateException("로그인이 필요합니다.");
        return userRepository.findByUsername(principal.getName()).map(UserEntity::getId)
                .orElseThrow(() -> new IllegalStateException("로그인이 필요합니다."));
    }

    private static Map<String, Object> view(LearnProgressEntity row) {
        return Map.of("data", row.getData(), "updatedAt", row.getUpdatedAt().toString());
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> get(Principal principal) {
        return service.find(userId(principal)).map(r -> ResponseEntity.ok(view(r))).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PutMapping
    public Map<String, Object> put(@RequestBody Map<String, String> body, Principal principal) {
        return view(service.save(userId(principal), body.get("data")));
    }
}
