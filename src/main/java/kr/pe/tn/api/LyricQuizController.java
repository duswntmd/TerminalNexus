package kr.pe.tn.api;

import kr.pe.tn.domain.lyricquiz.service.LyricQuizService;
import kr.pe.tn.domain.lyricquiz.service.YoutubeInfoService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 노래 가사 맞히기
 * - GET  /api/lyric-quiz/play?count=10&type=lyric|title   문제 받기 (누구나). title = 곡 제목 맞히기
 * - POST /api/lyric-quiz/{id}/check  {choice, type}      보기 고르고 정답 확인 (누구나)
 * - /api/admin/lyric-quiz/**              문제 관리 (관리자만, SecurityConfig)
 * - GET /api/admin/lyric-quiz/video?url=  영상 채널·퍼가기 가능 여부 확인 (YouTube oEmbed, 무료)
 * 여럿이 하기 방은 LyricRoomController
 */
@RestController
public class LyricQuizController {

    private final LyricQuizService service;
    private final YoutubeInfoService youtubeInfo;

    public LyricQuizController(LyricQuizService service, YoutubeInfoService youtubeInfo) {
        this.service = service;
        this.youtubeInfo = youtubeInfo;
    }

    @GetMapping("/api/admin/lyric-quiz/video")
    public YoutubeInfoService.VideoInfo video(@RequestParam String url) {
        String id = LyricQuizService.youtubeIdOf(url);
        if (id == null) throw new IllegalArgumentException("유튜브 주소나 영상 ID(11자)를 확인해 주세요.");
        return youtubeInfo.lookup(id);
    }

    @GetMapping("/api/lyric-quiz/play")
    public ResponseEntity<List<LyricQuizService.Round>> play(@RequestParam(defaultValue = "10") int count,
                                                             @RequestParam(defaultValue = "lyric") String type) {
        return ResponseEntity.ok().header("Cache-Control", "no-store").body(service.play(count, LyricQuizService.Type.of(type)));
    }

    @GetMapping("/api/lyric-quiz/stats")
    public LyricQuizService.Stats stats() {
        return service.stats();
    }

    @PostMapping("/api/lyric-quiz/{id}/check")
    public LyricQuizService.CheckResult check(@PathVariable Long id, @RequestBody Map<String, String> body) {
        if (body == null) return service.check(id, null);
        return service.check(id, body.get("choice"), LyricQuizService.Type.of(body.get("type")));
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
