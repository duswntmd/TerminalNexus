package kr.pe.tn.api;

import kr.pe.tn.domain.lyricquiz.service.LyricQuizService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 노래 가사 맞히기
 * - GET  /api/lyric-quiz/play?count=10   문제 받기 (누구나)
 * - POST /api/lyric-quiz/{id}/check      보기 고르고 정답 확인 (누구나)
 * - /api/admin/lyric-quiz/**              문제 관리 (관리자만, SecurityConfig)
 */
@RestController
public class LyricQuizController {

    private final LyricQuizService service;

    public LyricQuizController(LyricQuizService service) {
        this.service = service;
    }

    @GetMapping("/api/lyric-quiz/play")
    public ResponseEntity<List<LyricQuizService.Round>> play(@RequestParam(defaultValue = "10") int count) {
        return ResponseEntity.ok().header("Cache-Control", "no-store").body(service.play(count));
    }

    @PostMapping("/api/lyric-quiz/{id}/check")
    public LyricQuizService.CheckResult check(@PathVariable Long id, @RequestBody Map<String, String> body) {
        return service.check(id, body == null ? null : body.get("choice"));
    }

    @GetMapping("/api/admin/lyric-quiz")
    public List<LyricQuizService.AdminItem> list() {
        return service.list();
    }

    @PostMapping("/api/admin/lyric-quiz")
    public LyricQuizService.AdminItem create(@RequestBody LyricQuizService.Form form) {
        return service.create(form);
    }

    @PutMapping("/api/admin/lyric-quiz/{id}")
    public LyricQuizService.AdminItem update(@PathVariable Long id, @RequestBody LyricQuizService.Form form) {
        return service.update(id, form);
    }

    @DeleteMapping("/api/admin/lyric-quiz/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
